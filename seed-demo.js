import bcrypt from "bcryptjs";
import { connectMaster } from "../config/mongo.js";
import { Tenant } from "../models/master/Tenant.js";
import { getTenantConnection } from "../services/tenantConnections.js";
import { getUserModel } from "../models/tenant/User.js";

await connectMaster();
const subdomain = "demo";
const databaseName = "tenant_demo";
let tenant = await Tenant.findOne({ subdomain });
if (!tenant) {
  tenant = await Tenant.create({
    name: "TenantOS Demo Company",
    companyEmail: "hello@demo.example",
    subdomain,
    databaseName,
    branding: { displayName: "TenantOS Demo", primaryColor: "#4f46e5", accentColor: "#0f172a" }
  });
}
const connection = await getTenantConnection(databaseName);
const User = getUserModel(connection);
const existing = await User.findOne({ email: "admin@demo.example" });
if (!existing) {
  await User.create({
    fullName: "Demo Admin",
    email: "admin@demo.example",
    passwordHash: await bcrypt.hash("DemoPassword123!", 12),
    role: "company_admin"
  });
}
console.log("Demo tenant ready: demo.localhost | admin@demo.example | DemoPassword123!");
process.exit(0);
