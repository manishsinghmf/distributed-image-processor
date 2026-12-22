import { Router } from "express";
import { createAuthMiddleware } from "@dip/auth";
import { env } from "../config/env.js";
import {
  currentUser,
  login,
  logout,
  refresh,
  register,
} from "../controllers/auth.controller.js";

const router = Router();
const requireAuth = createAuthMiddleware({
  publicKey: env.JWT_PUBLIC_KEY,
  issuer: env.JWT_ISSUER,
  audience: env.JWT_AUDIENCE,
});

router.post("/register", register);
router.post("/login", login);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.get("/me", requireAuth, currentUser);

export default router;
