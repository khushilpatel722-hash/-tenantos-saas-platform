/**
 * models/tenant/roleSchema.js  (TENANT database: tenant_<slug>.roles)
 * CUSTOM roles created by this tenant's admins. The built-in roles
 * (Admin, Manager, Viewer) are defined in utils/permissions.js and are not stored.
 * A role name is unique per tenant (case-insensitive, via nameKey).
 */
const mongoose = require('mongoose');
const { isValidPermission } = require('../../utils/permissions');

const roleSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Role name is required'],
      trim: true,
      minlength: [2, 'Role name must be at least 2 characters'],
      maxlength: [40, 'Role name must be at most 40 characters'],
    },
    nameKey: { type: String, required: true, unique: true, lowercase: true, immutable: true },
    description: { type: String, trim: true, maxlength: 200, default: '' },
    permissions: {
      type: [String],
      default: [],
      validate: {
        validator: (list) => list.every(isValidPermission),
        message: 'Unknown permission in role',
      },
    },
    createdByName: { type: String, default: '' },
  },
  { timestamps: true, versionKey: false }
);

roleSchema.pre('validate', function setKey(next) {
  if (this.isNew && this.name) this.nameKey = this.name.trim().toLowerCase();
  next();
});

roleSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id);
    ret.isSystem = false;
    delete ret._id;
    delete ret.nameKey;
    return ret;
  },
});

module.exports = roleSchema;
