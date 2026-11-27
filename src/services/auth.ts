import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import { Prisma } from "../generated/prisma/client.js";
import prisma from "../db.js";
import redis from "../redis.js";

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface SessionData {
  publicId: string;
  userId: number;
  ip: string;
  userAgent: string;
  createdAt: string;
}

export interface SessionMetadata {
  ip?: string;
  userAgent?: string;
}

export async function registerUser(
  email: string,
  password: string,
) {
  const passwordHash = await bcrypt.hash(password, 10);

  try {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
      },
    });

    return {
      id: user.id,
      email: user.email,
      createdAt: user.createdAt,
    };
  } catch (error) {
    // Map PostgreSQL unique constraint violation (P2002) to a domain error.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new Error("EMAIL_ALREADY_EXISTS");
    }

    throw error;
  }
}

export async function loginUser(
  email: string,
  password: string,
  metadata: SessionMetadata = {},
) {
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw new Error("INVALID_CREDENTIALS");
  }

  const passwordValid = await bcrypt.compare(
    password,
    user.passwordHash,
  );

  if (!passwordValid) {
    throw new Error("INVALID_CREDENTIALS");
  }

  // Generate a 256-bit cryptographically random session identifier and a separate public ID.
  const sessionId = randomBytes(32).toString("hex");
  const publicId = randomBytes(8).toString("hex");

  const sessionData: SessionData = {
    publicId,
    userId: user.id,
    ip: metadata.ip || "Unknown",
    userAgent: metadata.userAgent || "Unknown",
    createdAt: new Date().toISOString(),
  };

  const userSessionsKey = `user_sessions:${user.id}`;

  await redis
    .multi()
    .set(`session:${sessionId}`, JSON.stringify(sessionData), {
      EX: SESSION_TTL_SECONDS,
    })
    .sAdd(userSessionsKey, sessionId)
    .expire(userSessionsKey, SESSION_TTL_SECONDS)
    .exec();

  return sessionId;
}

export async function logoutUser(
  sessionId: string,
) {
  const raw = await redis.get(`session:${sessionId}`);

  if (raw) {
    const session = JSON.parse(raw) as SessionData;
    await redis
      .multi()
      .del(`session:${sessionId}`)
      .sRem(`user_sessions:${session.userId}`, sessionId)
      .exec();
    return;
  }

  await redis.del(`session:${sessionId}`);
}

export async function listUserSessions(
  userId: number,
  currentSessionId: string,
) {
  const userSessionsKey = `user_sessions:${userId}`;
  const sessionIds = await redis.sMembers(userSessionsKey);

  if (sessionIds.length === 0) {
    return [];
  }

  const rawSessions = await redis.mGet(
    sessionIds.map((id) => `session:${id}`),
  );

  const expiredIds: string[] = [];
  const activeSessions: Array<{
    id: string;
    ip: string;
    userAgent: string;
    createdAt: string;
    current: boolean;
  }> = [];

  sessionIds.forEach((id, index) => {
    const raw = rawSessions[index];
    if (!raw) {
      expiredIds.push(id);
      return;
    }

    const data = JSON.parse(raw) as SessionData;
    activeSessions.push({
      id: data.publicId,
      ip: data.ip,
      userAgent: data.userAgent,
      createdAt: data.createdAt,
      current: id === currentSessionId,
    });
  });

  // Lazily prune expired session IDs from the user's index set.
  if (expiredIds.length > 0) {
    await redis.sRem(userSessionsKey, expiredIds);
  }

  return activeSessions.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export async function revokeUserSession(
  userId: number,
  targetPublicId: string,
) {
  const userSessionsKey = `user_sessions:${userId}`;
  const sessionIds = await redis.sMembers(userSessionsKey);

  if (sessionIds.length === 0) {
    throw new Error("SESSION_NOT_FOUND");
  }

  const rawSessions = await redis.mGet(
    sessionIds.map((id) => `session:${id}`),
  );

  let matchedSessionId: string | null = null;

  sessionIds.forEach((id, index) => {
    const raw = rawSessions[index];
    if (!raw) return;

    const data = JSON.parse(raw) as SessionData;
    if (data.publicId === targetPublicId) {
      matchedSessionId = id;
    }
  });

  if (!matchedSessionId) {
    throw new Error("SESSION_NOT_FOUND");
  }

  await redis
    .multi()
    .del(`session:${matchedSessionId}`)
    .sRem(userSessionsKey, matchedSessionId)
    .exec();

  return matchedSessionId;
}

export async function logoutAllUserSessions(
  userId: number,
  exceptSessionId?: string,
) {
  const userSessionsKey = `user_sessions:${userId}`;
  const sessionIds = await redis.sMembers(userSessionsKey);

  const idsToDelete = exceptSessionId
    ? sessionIds.filter((id) => id !== exceptSessionId)
    : sessionIds;

  if (idsToDelete.length === 0) {
    return 0;
  }

  const pipeline = redis.multi();
  for (const id of idsToDelete) {
    pipeline.del(`session:${id}`);
  }

  if (exceptSessionId) {
    pipeline.sRem(userSessionsKey, idsToDelete);
  } else {
    pipeline.del(userSessionsKey);
  }

  await pipeline.exec();

  return idsToDelete.length;
}
