import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { getUserModel } from "../models/tenant/User.js";

export async function requireAuth(req, res, next) {
  try {
    const header = req.get("authorization") || "";
    const [scheme, token] = header.split(" ");
    if (scheme !== "Bearer" || !token) {
      return res.status(401).json({ message: "Authentication is required." });
    }

    const payload = jwt.verify(token, env.jwtSecret);
    if (payload.tenantId !== String(req.tenant._id) ||
        payload.subdomain !== req.tenant.subdomain) {
      return res.status(403).json({ message: "This token does not belong to this workspace." });
    }

    const User = getUserModel(req.tenantDb);
    const user = await User.findById(payload.userId);
    if (!user || !user.isActive) {
      return res.status(401).json({ message: "This account is unavailable." });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired authentication token." });
  }
}
