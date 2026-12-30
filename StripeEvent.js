/**
 * models/StripeEvent.js  (MASTER database)  - Week 4
 * Remembers which Stripe webhook events were already processed. Stripe may deliver the
 * same event more than once; the unique eventId makes processing idempotent.
 * Old rows are removed automatically after 30 days (TTL index).
 */
const mongoose = require('mongoose');

const stripeEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true },
    type: { type: String, required: true },
    receivedAt: { type: Date, default: Date.now, expires: 30 * 24 * 60 * 60 },
  },
  { versionKey: false }
);

module.exports = mongoose.models.StripeEvent || mongoose.model('StripeEvent', stripeEventSchema);
