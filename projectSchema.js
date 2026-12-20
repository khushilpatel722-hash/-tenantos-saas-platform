/**
 * models/tenant/projectSchema.js  (TENANT database: tenant_<slug>.projects)
 * -------------------------------------------------------------
 * Week 2 sample business data. It exists to PROVE data segregation:
 * every tenant stores its own projects in its own database, and a request
 * for tenant A can never return a project that lives in tenant B.
 *
 * As with users, this file exports a SCHEMA. The model is compiled per
 * tenant connection in models/tenant/index.js, so `Project` for TechNova
 * and `Project` for BlueOrbit are different models on different databases.
 * Note there is deliberately NO "tenantId" field: the database itself is
 * the tenant boundary.
 */
const mongoose = require('mongoose');
const { PROJECT_STATUSES } = require('../../utils/constants');

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: [2, 'Project name must be at least 2 characters'],
      maxlength: [100, 'Project name must be at most 100 characters'],
    },
    description: { type: String, trim: true, maxlength: [500, 'Description must be at most 500 characters'], default: '' },
    status: {
      type: String,
      enum: { values: PROJECT_STATUSES, message: 'Status must be planning, active or completed' },
      default: 'planning',
      index: true,
    },
    createdBy: { type: String, required: true }, // user id inside THIS tenant database
    createdByName: { type: String, default: '' },
  },
  { timestamps: true, versionKey: false }
);

projectSchema.index({ createdAt: -1 });

projectSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
});

module.exports = projectSchema;
