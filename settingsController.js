/**
 * controllers/settingsController.js
 *  GET /api/settings  -> any logged-in member can read
 *  PUT /api/settings  -> Admin only
 * Settings live in the tenant's OWN database (tenant_<slug>.tenantsettings).
 */
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { loadSettings } = require('../services/tenantSettingsService');

const getSettings = asyncHandler(async (req, res) => {
  const settings = await loadSettings(req.tenantModels, req.tenant);
  sendSuccess(res, { message: 'Organization settings', data: { settings: settings.toJSON() } });
});

const updateSettings = asyncHandler(async (req, res) => {
  const settings = await loadSettings(req.tenantModels, req.tenant);
  Object.assign(settings, req.validated);
  await settings.save();
  sendSuccess(res, { message: 'Settings saved', data: { settings: settings.toJSON() } });
});

module.exports = { getSettings, updateSettings };
