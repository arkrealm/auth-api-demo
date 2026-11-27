import { z } from "zod";

export const registerSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
});

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
});

export const revokeSessionParamsSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{16}$/, "Invalid session ID"),
});
