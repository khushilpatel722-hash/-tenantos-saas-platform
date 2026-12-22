/**
 * middleware/permissionMiddleware.js  (Week 3 - route guards)
 * -------------------------------------------------------------
 * Run AFTER tenantResolution and authenticate.
 *
 *   router.post('/', requirePermission('projects:create'), handler)
 *   router.get('/',  requireAnyPermission('users:view', 'roles:view'), handler)
 *   router.use(requireFeature('projects'))
 *
 * requirePermission  -> 403 FORBIDDEN          when a required permission is missing
 * requireFeature     -> 403 FEATURE_DISABLED   when the tenant switched the flag off
 *
 * The permission list is resolved from the tenant database once per request
 * and cached on req.permissions.
 */
const AppError = require('../utils/AppError');
const { hasAllPermissions, hasAnyPermission } = require('../utils/permissions');
const { resolvePermissions } = require('../services/permissionService');
const { loadSettings } = require('../services/tenantSettingsService');
const { resolveFlags, FEATURE_FLAGS } = require('../utils/featureFlags');

async function ensurePermissions(req) {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  if (!req.permissions) req.permissions = await resolvePermissions(req.tenantModels, req.auth.role);
  return req.permissions;
}

async function ensureFeatures(req) {
  if (!req.features) {
    const settings = await loadSettings(req.tenantModels, req.tenant);
    req.features = resolveFlags(settings.featureFlags);
  }
  return req.features;
}

const forbidden = (required) =>
  new AppError('You do not have permission to perform this action.', 403, 'FORBIDDEN', { required });

const requirePermission = (...required) => async (req, _res, next) => {
  try {
    const granted = await ensurePermissions(req);
    return hasAllPermissions(granted, required) ? next() : next(forbidden(required));
  } catch (err) {
    return next(err);
  }
};

const requireAnyPermission = (...required) => async (req, _res, next) => {
  try {
    const granted = await ensurePermissions(req);
    return hasAnyPermission(granted, required) ? next() : next(forbidden(required));
  } catch (err) {
    return next(err);
  }
};

const requireFeature = (flag) => async (req, _res, next) => {
  try {
    if (!FEATURE_FLAGS[flag]) throw new AppError(`Unknown feature flag "${flag}".`, 500, 'UNKNOWN_FEATURE');
    const flags = await ensureFeatures(req);
    if (flags[flag]) return next();
    throw new AppError(`"${FEATURE_FLAGS[flag].label}" is turned off for this organization.`, 403, 'FEATURE_DISABLED', { feature: flag });
  } catch (err) {
    return next(err);
  }
};

module.exports = { requirePermission, requireAnyPermission, requireFeature, ensurePermissions, ensureFeatures };
