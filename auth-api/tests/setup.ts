import { generateKeyPairSync } from "node:crypto";

process.env.NODE_ENV = "test";
process.env.PORT = "4002";
process.env.CORS_ORIGINS = "http://localhost:4003";
process.env.DATABASE_URL =
  "postgresql://test:test@localhost:5432/dip_auth_test";
process.env.JWT_ISSUER = "dip-auth-test";
process.env.JWT_AUDIENCE = "dip-api-test";
process.env.ACCESS_TOKEN_TTL_SECONDS = "1800";
const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.JWT_PRIVATE_KEY = keys.privateKey
  .export({ type: "pkcs8", format: "pem" })
  .toString();
process.env.JWT_PUBLIC_KEY = keys.publicKey
  .export({ type: "spki", format: "pem" })
  .toString();
