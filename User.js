import mongoose from "mongoose";

export function getUserModel(connection) {
  if (connection.models.User) return connection.models.User;
  const schema = new mongoose.Schema({
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["company_admin", "employee"], default: "employee" },
    isActive: { type: Boolean, default: true }
  }, { timestamps: true });
  schema.index({ email: 1 }, { unique: true });
  return connection.model("User", schema);
}
