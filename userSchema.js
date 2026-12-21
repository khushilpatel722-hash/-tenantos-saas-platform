/**
 * models/tenant/userSchema.js  (TENANT database: tenant_<slug>.users)
 * -------------------------------------------------------------
 * IMPORTANT: this file exports a SCHEMA, not a model.
 * A Mongoose model is bound to one connection (= one database).
 * Because every tenant has its own database, the model is created
 * per tenant connection in models/tenant/index.js:
 *
 *   connection(tenant_technova).model('User', userSchema)
 *   connection(tenant_blueorbit).model('User', userSchema)
 *
 * The unique index on email is therefore unique PER TENANT:
 * the same email may exist in TechNova and in BlueOrbit.
 */
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { EMAIL_REGEX, USER_STATUSES } = require('../../utils/constants');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name must be at most 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true, // unique inside THIS tenant database
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [EMAIL_REGEX, 'Invalid email address'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false, // never returned by queries unless explicitly requested
    },
    role: {
      type: String,
      // Week 3: a role NAME. Built-in (Admin, Manager, Viewer) or a custom role of this tenant.
      // The controllers check that the role exists before assigning it.
      trim: true,
      maxlength: 40,
      default: 'Viewer',
      index: true,
    },
    status: {
      type: String,
      enum: USER_STATUSES,
      default: 'active',
      index: true,
    },
    lastLogin: { type: Date, default: null },
    // Week 3: invitations. Only a SHA-256 hash of the invite token is stored.
    inviteTokenHash: { type: String, select: false, index: true, sparse: true },
    inviteExpiresAt: { type: Date, select: false },
    invitedByName: { type: String, default: '' },
    // Incremented on password change -> invalidates every older JWT.
    tokenVersion: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

/** Compare a plain password with the stored bcrypt hash. */
userSchema.methods.comparePassword = function comparePassword(plainPassword) {
  if (!this.passwordHash) return Promise.resolve(false);
  return bcrypt.compare(plainPassword, this.passwordHash);
};

userSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.passwordHash;
    delete ret.tokenVersion;
    delete ret.inviteTokenHash;
    delete ret.inviteExpiresAt;
    return ret;
  },
});

module.exports = userSchema;
