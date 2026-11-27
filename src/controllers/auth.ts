import type { Request, Response, NextFunction } from "express";
import {
  loginSchema,
  registerSchema,
  revokeSessionParamsSchema,
} from "../validators/auth.js";
import {
  listUserSessions,
  loginUser,
  logoutAllUserSessions,
  logoutUser,
  registerUser,
  revokeUserSession,
} from "../services/auth.js";

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export async function register(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const result = registerSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: result.error.issues,
    });
  }

  const { email, password } = result.data;

  try {
    const user = await registerUser(email, password);

    return res.status(201).json(user);
  } catch (error) {
    next(error);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  const result = loginSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: result.error.issues,
    });
  }

  const { email, password } = result.data;

  try {
    const forwardedFor = req.headers["x-forwarded-for"];
    const ip =
      (Array.isArray(forwardedFor)
        ? forwardedFor[0]
        : forwardedFor?.split(",")[0]?.trim()) ||
      req.ip ||
      "Unknown";
    const userAgent = req.get("user-agent") || "Unknown";

    const sessionId = await loginUser(email, password, { ip, userAgent });

    // Issue an HTTP-only cookie so client-side scripts cannot read the session ID.
    res.cookie("sessionId", sessionId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: SESSION_MAX_AGE_MS,
    });

    return res.status(200).json({
      success: "Ok",
    });
  } catch (error) {
    next(error);
  }
}

export async function me(req: Request, res: Response) {
  const user = req.user!;

  return res.json({
    id: user.id,
    email: user.email,
    createdAt: user.createdAt,
  });
}

export async function logout(req: Request, res: Response) {
  const sessionId = req.cookies.sessionId;

  if (sessionId) {
    await logoutUser(sessionId);
  }

  res.clearCookie("sessionId");

  return res.json({
    success: "Logged out",
  });
}

export async function getSessions(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const sessions = await listUserSessions(req.user!.id, req.sessionId!);
    return res.json({ sessions });
  } catch (error) {
    next(error);
  }
}

export async function revokeSession(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const parsed = revokeSessionParamsSchema.safeParse(req.params);

  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues,
    });
  }

  try {
    const deletedSessionId = await revokeUserSession(
      req.user!.id,
      parsed.data.id,
    );

    if (deletedSessionId === req.sessionId) {
      res.clearCookie("sessionId");
    }

    return res.json({
      success: "Session revoked",
    });
  } catch (error) {
    next(error);
  }
}

export async function logoutAll(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const revokedCount = await logoutAllUserSessions(
      req.user!.id,
      req.sessionId!,
    );

    return res.json({
      success: "Logged out from all other devices",
      revokedCount,
    });
  } catch (error) {
    next(error);
  }
}
