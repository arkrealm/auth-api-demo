import { Router, type Router as ExpressRouter } from "express";
import {
  getSessions,
  login,
  logout,
  logoutAll,
  me,
  register,
  revokeSession,
} from "../controllers/auth.js";
import { loginRateLimiter } from "../middleware/rateLimiter.js";
import { requireAuth } from "../middleware/auth.js";

const router: ExpressRouter = Router();

router.post("/register", register);
router.post("/login", loginRateLimiter, login);
router.get("/me", requireAuth, me);
router.post("/logout", logout);
router.get("/sessions", requireAuth, getSessions);
router.delete("/sessions/:id", requireAuth, revokeSession);
router.post("/logout-all", requireAuth, logoutAll);

export default router;
