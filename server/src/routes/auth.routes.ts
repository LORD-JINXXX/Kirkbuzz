
import { Router } from "express";
import {
  signup,
  login,
  getCurrentUser
} from "../services/auth.service";
import {
  authenticateToken,
  AuthRequest
} from "../middleware/auth.middleware";

const router = Router();

const COOKIE_NAME = "krikbuzz_token";

const isProduction = process.env.NODE_ENV === "production";

const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: (isProduction ? "none" : "lax") as "none" | "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000
};

router.post("/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !email.trim() ||
      password.length < 8
    ) {
      return res.status(400).json({
        message:
          "Valid name, email and password (at least 8 characters) are required"
      });
    }

    const result = await signup({ name, email, password });

    res.cookie(COOKIE_NAME, result.token, cookieOptions);

    return res.status(201).json({
      token: result.token,
      user: result.user
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Signup failed";

    return res.status(400).json({ message });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Valid email and password are required"
      });
    }

    const result = await login({ email, password });

    res.cookie(COOKIE_NAME, result.token, cookieOptions);

    return res.status(200).json({
      token: result.token,
      user: result.user
    });
  } catch {
    return res.status(401).json({
      message: "Invalid email or password"
    });
  }
});

router.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/"
  });

  return res.status(200).json({
    message: "Logged out successfully"
  });
});

router.get("/me", authenticateToken, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const user = await getCurrentUser(authReq.user!.id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json({ user });
  } catch {
    return res.status(500).json({
      message: "Could not retrieve user"
    });
  }
});

export default router;
