/**
 * middleware/authMiddleware.js
 * -------------------------------------------------------------
 * authenticate  -> protects a route. Must run AFTER tenantResolution.
 *
 *  1. Read "Authorization: Bearer <token>"        (missing  -> 401 AUTH_REQUIRED)
 *  2. Verify signature + expiry                   (invalid  -> 401 INVALID_TOKEN,
 *                                                  expired  -> 401 TOKEN_EXPIRED)
 *  3. TENANT MISMATCH PROTECTION:
 *     token.tenantId/tenantSlug must equal the tenant resolved from
 *     the hostname                                (mismatch -> 403 TENANT_MISMATCH)
 *     => a TechNova token is never accepted on blueorbit.*
 *  4. Reject logged-out tokens (deny-list)        (revoked  -> 401 TOKEN_REVOKED)
 *  5. Load the user from THIS tenant's database   (missing  -> 401 USER_NOT_FOUND)
 *  6. Check user status + token version           (inactive -> 403, old token -> 401)
 *  7. Attach req.user and req.auth
 *
 * authorize(...roles) -> simple role-NAME check (kept from Week 1).
 * Week 3: routes use requirePermission() from permissionMiddleware.js instead,
 * which understands custom roles and granular permissions.
 */
const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const RevokedToken = require('../models/RevokedToken');
const { verifyAccessToken } = require('../utils/token');

function readBearerToken(req) {
  const header = req.get('authorization') || '';
  const [scheme, token, extra] = header.trim().split(/\s+/);
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token || extra) return null;
  return token;
}

async function authenticate(req, _res, next) {
  try {
    if (!req.tenant || !req.tenantModels) {
      // Programming error: route forgot tenantResolution.
      throw new AppError('Tenant context is missing.', 500, 'TENANT_CONTEXT_MISSING');
    }

    const token = readBearerToken(req);
    if (!token) {
      throw new AppError('Authentication required. Please log in.', 401, 'AUTH_REQUIRED');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw new AppError('Your session has expired. Please log in again.', 401, 'TOKEN_EXPIRED');
      }
      throw new AppError('Invalid authentication token.', 401, 'INVALID_TOKEN');
    }

    // ---- Tenant isolation check (the most important line in this file) ----
    if (payload.tenantId !== req.tenant.id || payload.tenantSlug !== req.tenant.slug) {
      logger.warn('Tenant mismatch: token used on another organization', {
        tokenTenant: payload.tenantSlug,
        requestTenant: req.tenant.slug,
        requestId: req.id,
      });
      throw new AppError(
        'This session belongs to a different organization. Access to this organization is forbidden.',
        403,
        'TENANT_MISMATCH'
      );
    }

    if (await RevokedToken.exists({ jti: payload.jti })) {
      throw new AppError('This session has been logged out. Please log in again.', 401, 'TOKEN_REVOKED');
    }

    if (!mongoose.isValidObjectId(payload.sub)) {
      throw new AppError('Invalid authentication token.', 401, 'INVALID_TOKEN');
    }

    const user = await req.tenantModels.User.findById(payload.sub);
    if (!user) {
      throw new AppError('User account no longer exists.', 401, 'USER_NOT_FOUND');
    }
    if (user.status !== 'active') {
      throw new AppError('Your account is not active. Contact your administrator.', 403, 'USER_INACTIVE');
    }
    if ((payload.ver || 0) !== (user.tokenVersion || 0)) {
      throw new AppError('Your password was changed. Please log in again.', 401, 'TOKEN_REVOKED');
    }

    req.user = user;
    req.auth = {
      userId: String(user._id),
      tenantId: payload.tenantId,
      tenantSlug: payload.tenantSlug,
      role: user.role, // current role from the database, not the (possibly old) token
      jti: payload.jti,
      expiresAt: new Date(payload.exp * 1000),
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.auth) return next(new AppError('Authentication required.', 401, 'AUTH_REQUIRED'));
  if (!allowedRoles.includes(req.auth.role)) {
    return next(new AppError('You do not have permission to perform this action.', 403, 'FORBIDDEN'));
  }
  return next();
};

module.exports = { authenticate, authorize, readBearerToken };
