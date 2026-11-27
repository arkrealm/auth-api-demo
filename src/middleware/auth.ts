import type { Request, Response, NextFunction } from "express";
import prisma from "../db.js";
import redis from "../redis.js";
import type { SessionData } from "../services/auth.js";

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const sessionId = req.cookies.sessionId;

  if (!sessionId) {
    return res.status(401).json({
      error: "Not authenticated",
    });
  }

  // Look up the active session in Redis first before querying PostgreSQL.
  const rawSession = await redis.get(`session:${sessionId}`);

  if (!rawSession) {
    return res.status(401).json({
      error: "Invalid session",
    });
  }

  const session = JSON.parse(rawSession) as SessionData;

  const user = await prisma.user.findUnique({
    where: {
      id: Number(session.userId),
    },
  });

  if (!user) {
    return res.status(401).json({
      error: "User not found",
    });
  }

  req.user = user;
  req.sessionId = sessionId;

  next();
}
