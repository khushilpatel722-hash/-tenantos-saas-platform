import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import publicRoutes from "./routes/public.js";
import authRoutes from "./routes/auth.js";
import employeeRoutes from "./routes/employees.js";
import { resolveTenant } from "./middleware/resolveTenant.js";
import { errorHandler } from "./middleware/errorHandler.js";

export const app = express();
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || origin === env.frontendOrigin) return callback(null, true);
    try {
      const parsed = new URL(origin);
      const isTenantHost = parsed.hostname.endsWith(".localhost") || parsed.hostname.endsWith(`.${env.rootDomain}`);
      const secureEnough = env.nodeEnv !== "production" ? parsed.protocol === "http:" || parsed.protocol === "https:" : parsed.protocol === "https:";
      if (isTenantHost && secureEnough) return callback(null, true);
    } catch { /* reject malformed origins below */ }
    return callback(new Error("Origin not allowed by CORS."));
  },
  credentials: false
}));
app.use(express.json({ limit: "1mb" }));
app.get("/health", (req, res) => res.json({ status: "ok", service: "tenantos-api" }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
app.use("/api/public", publicRoutes);
app.use("/api/auth", authLimiter, resolveTenant, authRoutes);
app.use("/api/employees", resolveTenant, employeeRoutes);

app.use((req, res) => res.status(404).json({ message: "API route not found." }));
app.use(errorHandler);
