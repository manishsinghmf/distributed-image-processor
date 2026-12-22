import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import * as authService from "../services/auth.service.js";

const credentialsSchema = z
  .object({
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(128),
  })
  .strict();
const refreshSchema = z
  .object({
    refreshToken: z
      .string()
      .length(64)
      .regex(/^[a-f0-9]+$/i),
  })
  .strict();

function parse<T extends z.ZodType>(schema: T, value: unknown) {
  return schema.safeParse(value);
}

export async function register(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const input = parse(credentialsSchema, req.body);
  if (!input.success)
    return res.status(400).json({
      success: false,
      message: "Valid email and password are required",
    });
  try {
    const user = await authService.register(
      input.data.email,
      input.data.password,
    );
    return res.status(201).json({ success: true, data: { user } });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }
    return next(error);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  const input = parse(credentialsSchema, req.body);
  if (!input.success)
    return res.status(400).json({
      success: false,
      message: "Valid email and password are required",
    });
  try {
    const result = await authService.login(
      input.data.email,
      input.data.password,
    );
    if (!result)
      return res
        .status(401)
        .json({ success: false, message: "Invalid email or password" });
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  const input = parse(refreshSchema, req.body);
  if (!input.success)
    return res
      .status(400)
      .json({ success: false, message: "A valid refresh token is required" });
  try {
    const result = await authService.refresh(input.data.refreshToken);
    if (!result)
      return res
        .status(401)
        .json({ success: false, message: "Invalid or expired refresh token" });
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  const input = parse(refreshSchema, req.body);
  if (!input.success)
    return res
      .status(400)
      .json({ success: false, message: "A valid refresh token is required" });
  try {
    await authService.logout(input.data.refreshToken);
    return res.sendStatus(204);
  } catch (error) {
    return next(error);
  }
}

export function currentUser(req: Request, res: Response) {
  return res
    .status(200)
    .json({ success: true, data: { user: { id: req.auth!.sub } } });
}
