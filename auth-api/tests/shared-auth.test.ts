import { beforeAll, describe, expect, it } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import express from "express";
import request from "supertest";
import {
  createAccessToken,
  createAuthMiddleware,
  verifyAccessToken,
} from "@dip/auth";

describe("shared bearer-token middleware", () => {
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const config = {
    publicKey: keys.publicKey
      .export({ type: "spki", format: "pem" })
      .toString(),
    issuer: "test-issuer",
    audience: "test-api",
  };
  const token = createAccessToken({
    userId: "user-1",
    privateKey: keys.privateKey,
    issuer: config.issuer,
    audience: config.audience,
  });
  let app: express.Express;

  beforeAll(() => {
    app = express();
    app.get("/private", createAuthMiddleware(config), (req, res) =>
      res.json({ subject: req.auth?.sub }),
    );
  });

  it("validates token signature, issuer, audience, expiry, and identity claims", () => {
    expect(verifyAccessToken(token, config)).toMatchObject({ sub: "user-1" });
    expect(() =>
      verifyAccessToken(token, { ...config, audience: "other" }),
    ).toThrow();
    expect(() => verifyAccessToken("broken", config)).toThrow();
  });

  it("rejects anonymous requests and authorizes a valid bearer token", async () => {
    expect((await request(app).get("/private")).status).toBe(401);
    const response = await request(app)
      .get("/private")
      .set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ subject: "user-1" });
  });

  it("rejects expired access tokens", async () => {
    const expiredToken = createAccessToken({
      userId: "user-1",
      privateKey: keys.privateKey,
      issuer: config.issuer,
      audience: config.audience,
      expiresInSeconds: -1,
    });
    expect(
      (
        await request(app)
          .get("/private")
          .set("Authorization", `Bearer ${expiredToken}`)
      ).status,
    ).toBe(401);
  });
});
