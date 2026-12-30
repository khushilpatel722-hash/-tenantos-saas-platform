/**
 * models/UsageRecord.js  (MASTER database: tenantos_master.usagerecords)  - Week 4
 * -------------------------------------------------------------
 * API usage per tenant, stored in HOURLY buckets:
 *
 *   { tenantId, metric: 'api_calls', bucket: 2026-12-24T13:00Z, count: 412, syncedCount: 400 }
 *
 *  count        how many billable requests happened in that hour
 *  syncedCount  how many of them were already reported to Stripe
 *  => the job only ever sends (count - syncedCount), so nothing is sent twice.
 *
 * It lives in the master database on purpose: usage is billing metadata owned by the
 * platform, and the cron job must read every tenant's usage in one place. It contains
 * counters only - never request bodies or tenant business data.
 */
const mongoose = require('mongoose');

const usageRecordSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
    tenantSlug: { type: String, required: true },
    metric: { type: String, required: true, default: 'api_calls' },
    bucket: { type: Date, required: true }, // start of the UTC hour
    count: { type: Number, required: true, default: 0, min: 0 },
    syncedCount: { type: Number, required: true, default: 0, min: 0 },
    lastSyncedAt: { type: Date },
    lastSyncError: { type: String },
  },
  { timestamps: true, versionKey: false }
);

// One document per tenant + metric + hour (also what makes the upsert safe under concurrency).
usageRecordSchema.index({ tenantId: 1, metric: 1, bucket: 1 }, { unique: true });
// Automatic clean-up: buckets older than ~13 months are deleted by MongoDB (TTL index).
usageRecordSchema.index({ bucket: 1 }, { expireAfterSeconds: 400 * 24 * 60 * 60 });

module.exports = mongoose.models.UsageRecord || mongoose.model('UsageRecord', usageRecordSchema);
