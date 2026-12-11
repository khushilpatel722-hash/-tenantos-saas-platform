import mongoose from "mongoose";

export function getEmployeeModel(connection) {
  if (connection.models.Employee) return connection.models.Employee;
  const schema = new mongoose.Schema({
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, lowercase: true, trim: true },
    department: { type: String, default: "General", trim: true },
    designation: { type: String, default: "Employee", trim: true },
    status: { type: String, enum: ["active", "inactive"], default: "active" }
  }, { timestamps: true });
  schema.index({ email: 1 }, { unique: true });
  schema.index({ department: 1, status: 1 });
  return connection.model("Employee", schema);
}
