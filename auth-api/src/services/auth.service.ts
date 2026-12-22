import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
  scrypt as nodeScrypt,
} from "node:crypto";
import { promisify } from "node:util";
import { createAccessToken } from "@dip/auth";
import pool from "../db/pool.js";
import { env } from "../config/env.js";

const scrypt = promisify(nodeScrypt);
const DUMMY_SALT = "dip-login-dummy-salt";

type PublicUser = { id: string; email: string };
type UserRow = PublicUser & { password_hash: string };

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${key.toString("hex")}`;
}

async function verifyPassword(
  password: string,
  encoded: string | undefined,
): Promise<boolean> {
  const [, salt, expectedHex] = encoded?.split("$") ?? [];
  if (!salt || !expectedHex || !/^[a-f0-9]{128}$/i.test(expectedHex)) {
    await scrypt(password, DUMMY_SALT, 64);
    return false;
  }
  const actual = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(expectedHex, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function issueAccessToken(user: PublicUser): string {
  return createAccessToken({
    userId: user.id,
    privateKey: env.JWT_PRIVATE_KEY,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    expiresInSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
  });
}

async function createRefreshSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await pool.query(
    `INSERT INTO auth_refresh_sessions (id, user_id, token_hash, expires_at, created_at)
     VALUES ($1, $2, $3, NOW() + INTERVAL '7 days', NOW())`,
    [randomUUID(), userId, hashRefreshToken(token)],
  );
  return token;
}

function tokenResponse(
  user: PublicUser,
  accessToken: string,
  refreshToken: string,
) {
  return {
    user,
    accessToken,
    refreshToken,
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
  };
}

export async function register(
  email: string,
  password: string,
): Promise<PublicUser> {
  const userId = randomUUID();
  const passwordHash = await hashPassword(password);
  const result = await pool.query<PublicUser>(
    `INSERT INTO auth_users (id, email, password_hash, created_at)
     VALUES ($1, $2, $3, NOW()) RETURNING id, email`,
    [userId, normalizeEmail(email), passwordHash],
  );
  return result.rows[0];
}

export async function login(email: string, password: string) {
  const result = await pool.query<UserRow>(
    "SELECT id, email, password_hash FROM auth_users WHERE email = $1",
    [normalizeEmail(email)],
  );
  const user = result.rows[0];
  if (!(await verifyPassword(password, user?.password_hash))) return null;
  const publicUser: PublicUser = { id: user.id, email: user.email };
  const refreshToken = await createRefreshSession(publicUser.id);
  return tokenResponse(publicUser, issueAccessToken(publicUser), refreshToken);
}

export async function refresh(refreshToken: string) {
  const result = await pool.query<{
    id: string;
    user_id: string;
    email: string;
  }>(
    `UPDATE auth_refresh_sessions AS session SET revoked_at = NOW()
     FROM auth_users AS account
     WHERE session.token_hash = $1 AND session.user_id = account.id
       AND session.revoked_at IS NULL AND session.expires_at > NOW()
     RETURNING session.id, account.id AS user_id, account.email`,
    [hashRefreshToken(refreshToken)],
  );
  const row = result.rows[0];
  if (!row) return null;
  const user = { id: row.user_id, email: row.email };
  const nextRefreshToken = await createRefreshSession(user.id);
  return tokenResponse(user, issueAccessToken(user), nextRefreshToken);
}

export async function logout(refreshToken: string): Promise<void> {
  await pool.query(
    "UPDATE auth_refresh_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL",
    [hashRefreshToken(refreshToken)],
  );
}
