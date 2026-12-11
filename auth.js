import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.js";
import { getUserModel } from "../models/tenant/User.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = Router();

router.post("/login", async (req, res, next) => {
  try {
    const input = z.object({
      email: z.string().email(),
      password: z.string().min(1).max(72)
    }).parse(req.body);

    const User = getUserModel(req.tenantDb);
    const user = await User.findOne({ email: input.email.toLowerCase() }).select("+passwordHash");
    if (!user || !user.isActive || !(await bcrypt.compare(input.password, user.passwordHash))) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }

    const token = jwt.sign({
      userId: String(user._id),
      tenantId: String(req.tenant._id),
      subdomain: req.tenant.subdomain,
      role: user.role
    }, env.jwtSecret, { expiresIn: env.jwtExpiresIn, issuer: "tenantos-api", audience: "tenantos-client" });

    return res.json({
      token,
      user: { id: user._id, fullName: user.fullName, email: user.email, role: user.role }
    });
  } catch (error) {
    if (error?.name === "ZodError") return res.status(400).json({ message: "Enter a valid email and password." });
    next(error);
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({
    user: { id: req.user._id, fullName: req.user.fullName, email: req.user.email, role: req.user.role },
    tenant: { id: req.tenant._id, name: req.tenant.name, subdomain: req.tenant.subdomain }
  });
});

export default router;
