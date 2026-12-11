import mongoose from "mongoose";

const tenantSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  companyEmail: { type: String, required: true, lowercase: true, trim: true },
  subdomain: { type: String, required: true, lowercase: true, trim: true },
  databaseName: { type: String, required: true, unique: true },
  status: { type: String, enum: ["active", "suspended"], default: "active" },
  branding: {
    displayName: { type: String, default: "" },
    logoUrl: { type: String, default: "" },
    primaryColor: { type: String, default: "#4f46e5" },
    accentColor: { type: String, default: "#0f172a" }
  }
}, { timestamps: true });

tenantSchema.index({ subdomain: 1 }, { unique: true });
tenantSchema.index({ companyEmail: 1 }, { unique: true });

export const Tenant = masterConnection.model("Tenant", tenantSchema);
