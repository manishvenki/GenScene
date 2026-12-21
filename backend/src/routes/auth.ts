import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authRateLimiter } from "../middleware/security";
import { requireAuth, AuthRequest, signToken } from "../middleware/auth";
import { User } from "../models/User";
import { UserSettings } from "../models/UserSettings";

const router = Router();

const RegisterSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(128),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post("/register", authRateLimiter, async (req, res, next) => {
  try {
    const data = RegisterSchema.parse(req.body);
    const existing = await User.findOne({ email: data.email.toLowerCase() });
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }
    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = await User.create({
      name: data.name.trim(),
      email: data.email.toLowerCase(),
      passwordHash,
      role: "creator",
    });
    await UserSettings.create({ ownerId: user._id });
    const token = signToken(user._id.toString(), user.role);
    res.status(201).json({
      token,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/login", authRateLimiter, async (req, res, next) => {
  try {
    const data = LoginSchema.parse(req.body);
    const user = await User.findOne({ email: data.email.toLowerCase() });
    if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    const token = signToken(user._id.toString(), user.role);
    res.json({
      token,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, async (req: AuthRequest, res) => {
  const u = req.user!;
  res.json({
    user: {
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      role: u.role,
      avatarUrl: u.avatarUrl,
      createdAt: u.createdAt,
    },
  });
});

router.put("/profile", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      name: z.string().min(2).max(100).optional(),
      currentPassword: z.string().optional(),
      newPassword: z.string().min(6).max(128).optional(),
    });
    const data = schema.parse(req.body);
    const user = await User.findById(req.userId);
    if (!user) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    if (data.name) user.name = data.name.trim();
    if (data.newPassword) {
      if (!data.currentPassword || !(await bcrypt.compare(data.currentPassword, user.passwordHash))) {
        res.status(400).json({ error: "Current password is incorrect." });
        return;
      }
      user.passwordHash = await bcrypt.hash(data.newPassword, 12);
    }
    await user.save();
    res.json({
      user: { id: user._id.toString(), name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
