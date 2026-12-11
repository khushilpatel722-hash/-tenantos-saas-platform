import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Tenant } from "../models/master/Tenant.js";
import { resolveTenant } from "../middleware/resolveTenant.js";
import { getTenantConnection } from "../services/tenantConnections.js";
import { getUserModel } from "../models/tenant/User.js";
import { isValidTenantKey } from "../utils/subdomain.js";

const router = Router();

const registerSchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  companyEmail: z.string().email().max(160),
  subdomain: z.string().trim().toLowerCase().refine(isValidTenantKey, "Use a valid subdomain (letters, numbers and hyphens)."),
  adminName: z.string().trim().min(2).max(100),
  adminEmail: z.string().email().max(160),
  password: z.string().min(10).max(72)
});

router.post("/register", async (req, res, next) => {
  let tenant;
  try {
    const input = registerSchema.parse(req.body);
    const companyEmail = input.companyEmail.toLowerCase();
    const adminEmail = input.adminEmail.toLowerCase();

    const duplicate = await Tenant.findOne({
      $or: [{ subdomain: input.subdomain }, { companyEmail }]
    });
    if (duplicate) return res.status(409).json({ message: "Company email or subdomain is already registered." });

    const databaseName = `tenant_${input.subdomain.replaceAll("-", "_")}`;
    tenant = await Tenant.create({
      name: input.companyName,
      companyEmail,
      subdomain: input.subdomain,
      databaseName,
      branding: { displayName: input.companyName, primaryColor: "#4f46e5", accentColor: "#0f172a" }
    });

    const connection = await getTenantConnection(databaseName);
    const User = getUserModel(connection);
    const passwordHash = await bcrypt.hash(input.password, 12);
    await User.create({
      fullName: input.adminName,
      email: adminEmail,
      passwordHash,
      role: "company_admin"
    });

    return res.status(201).json({
      message: "Workspace created. You can now sign in on your company subdomain.",
      tenant: { name: tenant.name, subdomain: tenant.subdomain }
    });
  } catch (error) {
    // Avoid leaving a registry record if first-user provisioning fails.
    if (tenant?._id) await Tenant.deleteOne({ _id: tenant._id }).catch(() => {});
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Please check the registration details.", errors: error.issues });
    }
    next(error);
  }
});

router.get("/branding", resolveTenant, (req, res) => {
  res.json({
    tenant: {
      name: req.tenant.name,
      subdomain: req.tenant.subdomain,
      branding: req.tenant.branding
    }
  });
});

export default router;
