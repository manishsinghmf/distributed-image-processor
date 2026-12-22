import { createSign, createVerify } from "node:crypto";

const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

export function createAccessToken({
  userId,
  privateKey,
  issuer,
  audience,
  expiresInSeconds = 3600,
}) {
  const now = Math.floor(Date.now() / 1000);
  const signingInput = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({ sub: userId, iss: issuer, aud: audience, iat: now, exp: now + expiresInSeconds })}`;
  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  return `${signingInput}.${signer.sign(privateKey, "base64url")}`;
}

export function verifyAccessToken(
  token,
  config,
  now = Math.floor(Date.now() / 1000),
) {
  if (typeof token !== "string") throw new Error("Invalid token");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token");
  let header;
  let claims;
  try {
    header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    throw new Error("Invalid token");
  }
  if (header.alg !== "RS256" || header.typ !== "JWT")
    throw new Error("Invalid token algorithm");
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${parts[0]}.${parts[1]}`);
  verifier.end();
  if (!verifier.verify(config.publicKey, parts[2], "base64url"))
    throw new Error("Invalid token signature");
  if (claims.iss !== config.issuer || claims.aud !== config.audience)
    throw new Error("Invalid token audience");
  if (typeof claims.sub !== "string" || !claims.sub)
    throw new Error("Invalid token claims");
  if (
    !Number.isSafeInteger(claims.exp) ||
    claims.exp <= now ||
    !Number.isSafeInteger(claims.iat) ||
    claims.iat > now + 60
  )
    throw new Error("Expired or invalid token");
  return claims;
}

export function createAuthMiddleware(config) {
  return (req, res, next) => {
    const authorization = req.get("authorization");
    if (!authorization?.startsWith("Bearer ")) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required" });
      return;
    }
    try {
      req.auth = verifyAccessToken(authorization.slice(7), config);
      next();
    } catch {
      res
        .status(401)
        .json({ success: false, message: "Invalid or expired access token" });
    }
  };
}
