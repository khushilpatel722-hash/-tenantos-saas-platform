/**
 * services/tenantSettingsService.js
 * Shared helpers for the per-tenant settings document. Both functions
 * receive the models of the CURRENT request's tenant (req.tenantModels),
 * so they can only ever touch that tenant's database.
 */
const { DEFAULT_PRIMARY_COLOR } = require('../utils/constants');

async function loadSettings({ TenantSettings }, tenant) {
  let settings = await TenantSettings.findOne({ key: 'tenant' });
  if (!settings) {
    // Self-heal if the settings document is missing.
    settings = await TenantSettings.create({ displayName: tenant.name });
  }
  return settings;
}

/** Public, safe-to-expose brand data used by the React ThemeProvider. */
function toBranding(settings, tenant) {
  const branding = settings.branding || {};
  return {
    tenantSlug: tenant.slug,
    brandName: settings.displayName || tenant.name,
    tagline: branding.tagline || '',
    primaryColor: branding.primaryColor || DEFAULT_PRIMARY_COLOR,
    logoUrl: branding.logoUrl || '',
  };
}

module.exports = { loadSettings, toBranding };
