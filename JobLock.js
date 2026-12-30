/**
 * models/JobLock.js  (MASTER database)  - Week 4
 * A tiny database lock so the usage-sync job never runs twice at the same time,
 * even when several API servers are running (each has its own cron timer).
 * The lock expires by itself (lockedUntil), so a crashed server cannot block the job forever.
 */
const mongoose = require('mongoose');

const jobLockSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    lockedUntil: { type: Date, default: null },
    lockedBy: { type: String, default: null },
    lastRunAt: { type: Date },
    lastResult: { type: mongoose.Schema.Types.Mixed },
  },
  { versionKey: false }
);

module.exports = mongoose.models.JobLock || mongoose.model('JobLock', jobLockSchema);
