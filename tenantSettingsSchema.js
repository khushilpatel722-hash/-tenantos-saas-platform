/**
 * models/tenant/tenantSettingsSchema.js  (TENANT database: tenant_<slug>.tenantsettings)
 * -------------------------------------------------------------
 * Organization-level settings, stored INSIDE the tenant database.
 * Created during registration from the platform defaults.
 *
 * Week 2 adds `branding`: the primary color, logo and tagline that the
 * React app turns into CSS variables for this tenant.
 */
const mongoose = require('mongoose');
const { DEFAULT_PRIMARY_COLOR } = require('../../utils/constants');
const { FEATURE_KEYS, FEATURE_FLAGS } = require('../../utils/featureFlags');

// Week 3: one Boolean per feature flag, defaulting to the catalog default.
const featureFlagFields = FEATURE_KEYS.reduce((acc, key) => {
  acc[key] = { type: Boolean, default: FEATURE_FLAGS[key].default };
  return acc;
}, {});

const tenantSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'tenant', unique: true, immutable: true },
    displayName: { type: String, required: true, trim: true, maxlength: 100 },
    supportEmail: { type: String, lowercase: true, trim: true, maxlength: 254 },
    timezone: { type: String, default: 'Asia/Kolkata' },
    locale: { type: String, default: 'en-IN' },
    dateFormat: {
      type: String,
      enum: ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'],
      default: 'DD/MM/YYYY',
    },
    featureFlags: featureFlagFields,
    branding: {
      primaryColor: {
        type: String,
        default: DEFAULT_PRIMARY_COLOR,
        uppercase: true,
        match: [/^#[0-9A-F]{6}$/, 'Primary color must be a #RRGGBB hex value'],
      },
      // https URL or a small data:image URI (validated in validators/brandingValidators.js)
      logoUrl: { type: String, default: '', maxlength: 8000 },
      tagline: { type: String, default: '', trim: true, maxlength: 120 },
    },
  },
  { timestamps: true, versionKey: false }
);

tenantSettingsSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret._id;
    delete ret.key;
    return ret;
  },
});

module.exports = tenantSettingsSchema;
