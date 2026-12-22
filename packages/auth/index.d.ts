import type { RequestHandler } from "express";

export type AuthClaims = {
  sub: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
};
export type AuthConfig = {
  publicKey: string;
  issuer: string;
  audience: string;
};
export function createAccessToken(input: {
  userId: string;
  privateKey: string;
  issuer: string;
  audience: string;
  expiresInSeconds?: number;
}): string;
export function verifyAccessToken(
  token: string,
  config: AuthConfig,
  now?: number,
): AuthClaims;
export function createAuthMiddleware(config: AuthConfig): RequestHandler;
declare global {
  namespace Express {
    interface Request {
      auth?: AuthClaims;
    }
  }
}
