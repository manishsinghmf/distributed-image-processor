import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { hashPassword } from "../src/services/auth.service.js";

const db = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("../src/db/pool.js", () => ({ default: db }));

import app from "../src/app.js";
import { createAccessToken, verifyAccessToken } from "@dip/auth";
import { env } from "../src/config/env.js";

const publicUser = { id: "user-1", email: "person@example.com" };

describe("Auth API", () => {
  afterEach(() => vi.clearAllMocks());

  it("registers a normalized email as a regular user without returning a password hash", async () => {
    db.query.mockResolvedValueOnce({
      rows: [{ ...publicUser, email: "person@example.com" }],
    });
    const response = await request(app)
      .post("/auth/register")
      .send({ email: " Person@Example.com ", password: "correct-horse-123" });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      success: true,
      data: { user: publicUser },
    });
    expect(db.query.mock.calls[0][1][2]).toMatch(/^scrypt\$/);
    expect(response.text).not.toContain("passwordHash");
  });

  it("rejects duplicate accounts and weak credentials", async () => {
    db.query.mockRejectedValueOnce(
      Object.assign(new Error("duplicate"), { code: "23505" }),
    );
    expect(
      (
        await request(app)
          .post("/auth/register")
          .send({ email: "person@example.com", password: "correct-horse-123" })
      ).status,
    ).toBe(409);
    expect(
      (
        await request(app)
          .post("/auth/register")
          .send({ email: "bad", password: "short" })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app).post("/auth/register").send({
          email: "person@example.com",
          password: "correct-horse-123",
          role: "admin",
        })
      ).status,
    ).toBe(400);
  });

  it("logs in and returns a signed access token plus a refresh token", async () => {
    const passwordHash = await hashPassword("correct-horse-123");
    db.query.mockResolvedValueOnce({
      rows: [{ ...publicUser, password_hash: passwordHash }],
    });
    db.query.mockResolvedValueOnce({ rows: [] });
    const response = await request(app)
      .post("/auth/login")
      .send({ email: "PERSON@example.com", password: "correct-horse-123" });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      user: { id: publicUser.id, email: publicUser.email },
      expiresIn: 1800,
    });
    expect(response.body.data.accessToken.split(".")).toHaveLength(3);
    const claims = verifyAccessToken(response.body.data.accessToken, {
      publicKey: env.JWT_PUBLIC_KEY,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });
    expect(claims.exp - claims.iat).toBe(env.ACCESS_TOKEN_TTL_SECONDS);
    expect(claims).not.toHaveProperty("role");
    expect(response.body.data.refreshToken).toHaveLength(64);
    expect(db.query.mock.calls[1][1][1]).not.toBe(
      response.body.data.refreshToken,
    );
  });

  it("uses a generic unauthorized response for unknown users and wrong passwords", async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    const missing = await request(app)
      .post("/auth/login")
      .send({ email: "missing@example.com", password: "correct-horse-123" });
    expect(missing.status).toBe(401);
    expect(missing.body.message).toBe("Invalid email or password");
    const passwordHash = await hashPassword("another-password-123");
    db.query.mockResolvedValueOnce({
      rows: [{ ...publicUser, password_hash: passwordHash }],
    });
    expect(
      (
        await request(app)
          .post("/auth/login")
          .send({ email: publicUser.email, password: "wrong-password-123" })
      ).status,
    ).toBe(401);
  });

  it("rotates refresh tokens and rejects reuse", async () => {
    const refreshToken = "a".repeat(64);
    db.query.mockResolvedValueOnce({
      rows: [
        { id: "session-1", user_id: publicUser.id, email: publicUser.email },
      ],
    });
    db.query.mockResolvedValueOnce({ rows: [] });
    const response = await request(app)
      .post("/auth/refresh")
      .send({ refreshToken });
    expect(response.status).toBe(200);
    expect(response.body.data.refreshToken).not.toBe(refreshToken);
    expect(db.query.mock.calls[0][1][0]).not.toBe(refreshToken);
    db.query.mockResolvedValueOnce({ rows: [] });
    expect(
      (await request(app).post("/auth/refresh").send({ refreshToken })).status,
    ).toBe(401);
  });

  it("revokes refresh tokens on logout", async () => {
    db.query.mockResolvedValueOnce({ rowCount: 1, rows: [] });
    expect(
      (
        await request(app)
          .post("/auth/logout")
          .send({ refreshToken: "b".repeat(64) })
      ).status,
    ).toBe(204);
  });

  it("returns the authenticated user's profile and protects it", async () => {
    const token = createAccessToken({
      userId: publicUser.id,
      privateKey: env.JWT_PRIVATE_KEY,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });
    expect((await request(app).get("/auth/me")).status).toBe(401);
    const response = await request(app)
      .get("/auth/me")
      .set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.data.user).toEqual({ id: publicUser.id });
  });

  it("keeps auth health checks public", async () => {
    expect((await request(app).get("/health")).status).toBe(200);
  });

  it("sets configured CORS headers and handles browser preflight", async () => {
    const health = await request(app)
      .get("/health")
      .set("Origin", "http://localhost:4003");
    expect(health.headers["access-control-allow-origin"]).toBe(
      "http://localhost:4003",
    );
    const preflight = await request(app)
      .options("/auth/login")
      .set("Origin", "http://localhost:4003")
      .set("Access-Control-Request-Headers", "authorization,content-type");
    expect(preflight.status).toBe(204);
    expect(preflight.headers["access-control-allow-headers"]).toContain(
      "Authorization",
    );
    const blocked = await request(app)
      .get("/health")
      .set("Origin", "https://untrusted.example");
    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("returns a generic server error when the auth store fails", async () => {
    db.query.mockRejectedValueOnce(new Error("database unavailable"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await request(app)
      .post("/auth/register")
      .send({ email: "person@example.com", password: "correct-horse-123" });
    expect(response.status).toBe(500);
    expect(response.body.message).toBe("Internal server error");
  });

  it("rejects malformed JSON bodies with a client error", async () => {
    const response = await request(app)
      .post("/auth/login")
      .set("Content-Type", "application/json")
      .send("{");
    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Invalid JSON request body");
  });
});
