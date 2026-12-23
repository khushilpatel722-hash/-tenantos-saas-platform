/**
 * controllers/featuresController.js  (Week 3 - feature flags)
 *  GET /api/features   any logged-in member: the flags and their state
 *  PUT /api/features   features:manage: switch flags on/off for the organization
 */
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { loadSettings } = require('../services/tenantSettingsService');
const { resolveFlags, featureCatalog } = require('../utils/featureFlags');

const payload = (settings) => ({ flags: resolveFlags(settings.featureFlags), catalog: featureCatalog() });

const getFeatures = asyncHandler(async (req, res) => {
  const settings = await loadSettings(req.tenantModels, req.tenant);
  sendSuccess(res, { message: 'Feature flags', data: payload(settings) });
});

const updateFeatures = asyncHandler(async (req, res) => {
  const settings = await loadSettings(req.tenantModels, req.tenant);
  Object.entries(req.validated).forEach(([key, value]) => settings.set(`featureFlags.${key}`, value));
  await settings.save();
  sendSuccess(res, { message: 'Feature flags saved', data: payload(settings) });
});

module.exports = { getFeatures, updateFeatures };
