/**
 * controllers/brandingController.js  (Week 2 - dynamic theming)
 *  GET /api/branding            -> PUBLIC for the resolved tenant (no login needed):
 *                                  the login screen must already look like the tenant.
 *  PUT /api/settings/branding   -> Admin only: save primary color, logo, tagline.
 *
 * The data is read from / written to the CURRENT tenant's database only.
 * Exposed fields are limited to brand data: no emails, ids or settings.
 */
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { loadSettings, toBranding } = require('../services/tenantSettingsService');

const getBranding = asyncHandler(async (req, res) => {
  const settings = await loadSettings(req.tenantModels, req.tenant);
  res.set('Cache-Control', 'no-cache'); // always revalidate: a brand change must show immediately
  sendSuccess(res, { message: 'Tenant branding', data: { branding: toBranding(settings, req.tenant) } });
});

const updateBranding = asyncHandler(async (req, res) => {
  const settings = await loadSettings(req.tenantModels, req.tenant);
  settings.branding = req.validated; // { primaryColor, logoUrl, tagline } - whitelisted by the validator
  await settings.save();
  sendSuccess(res, { message: 'Branding saved', data: { branding: toBranding(settings, req.tenant) } });
});

module.exports = { getBranding, updateBranding };
