/**
 * models/Tenant.js  (MASTER database: tenantos_master.tenants)
 * -------------------------------------------------------------
 * The tenant REGISTRY. One document per customer organization.
 * It does not contain the organization's users - it only records
 * WHERE that organization's data lives (databaseName) and whether
 * it is allowed to access the platform (status).
 */
const mongoose = require('mongoose');
const { SLUG_REGEX, TENANT_STATUSES, TENANT_PLANS, SUBSCRIPTION_STATUSES } = require('../utils/constants');

const tenantSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: [2, 'Company name must be at least 2 characters'],
      maxlength: [100, 'Company name must be at most 100 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Company slug is required'],
      unique: true, // unique index -> also protects against race conditions
      lowercase: true,
      trim: true,
      match: [SLUG_REGEX, 'Slug may only contain lowercase letters, numbers and hyphens (3-32 chars)'],
      immutable: true, // a slug is part of the database name; never change it
    },
    domain: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    databaseName: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      match: [/^[a-z0-9_-]{1,63}$/, 'Invalid database name'],
    },
    status: {
      type: String,
      enum: { values: TENANT_STATUSES, message: 'Status must be active, suspended or pending' },
      default: 'pending',
      index: true,
    },
    plan: {
      type: String,
      enum: TENANT_PLANS,
      default: 'free',
    },
    // Week 4: Stripe billing state. Lives in the MASTER database because billing is a
    // platform concern and the usage-sync cron job must read it for every tenant at once.
    billing: {
      stripeCustomerId: { type: String, default: undefined },
      stripeSubscriptionId: { type: String, default: undefined },
      subscriptionStatus: { type: String, enum: SUBSCRIPTION_STATUSES, default: 'none' },
      currentPeriodStart: { type: Date, default: undefined },
      currentPeriodEnd: { type: Date, default: undefined },
      cancelAtPeriodEnd: { type: Boolean, default: false },
      // Usage in hourly buckets that ended BEFORE this moment is never sent to Stripe (not billable yet).
      meteringStartedAt: { type: Date, default: undefined },
      lastUsageSyncAt: { type: Date, default: undefined },
      lastUsageSyncError: { type: String, default: undefined },
    },
    // Contact e-mail of the first administrator (useful for platform support)
    ownerEmail: {
      type: String,
      lowercase: true,
      trim: true,
    },
  },
  {
    timestamps: true, // adds createdAt + updatedAt automatically
    versionKey: false,
  }
);

// One Stripe customer belongs to exactly one tenant (partial index: tenants without billing are ignored).
tenantSchema.index(
  { 'billing.stripeCustomerId': 1 },
  { unique: true, partialFilterExpression: { 'billing.stripeCustomerId': { $type: 'string' } } }
);

tenantSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.billing; // Stripe ids are only exposed through the permission-checked /api/billing routes
    return ret;
  },
});

module.exports = mongoose.models.Tenant || mongoose.model('Tenant', tenantSchema);
