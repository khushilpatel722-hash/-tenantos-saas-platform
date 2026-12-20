/**
 * middleware/tenantResolution.js
 * -------------------------------------------------------------
 * Figures out WHICH ORGANIZATION a request belongs to, using the
 * hostname - never a tenant id sent by the browser.
 *
 *   technova.tenantos.com   -> slug "technova"
 *   blueorbit.localhost     -> slug "blueorbit"
 *
 * Steps:
 *  1. Read the request hostname.
 *  2. Extract the tenant slug (subdomain).
 *     (DEV ONLY: on plain "localhost", accept the X-Tenant-Slug header
 *      when ALLOW_DEV_TENANT_HEADER=true and NODE_ENV != production.)
 *  3. Validate the slug format.
 *  4. Find the tenant in the master database (tenantos_master.tenants).
 *  5. Reject unknown tenants            -> 404 TENANT_NOT_FOUND
 *  6. Reject suspended/pending tenants  -> 403 TENANT_SUSPENDED / TENANT_INACTIVE
 *  7. Resolve the database name from the MASTER record (not from input).
 *  8. Get the tenant connection from the connection manager.
 *  9. Attach req.tenant, req.tenantConnection, req.tenantModels.
 *
 * Even when the dev header is used, the slug is validated and looked
 * up in the master database, and authMiddleware still requires the
 * JWT's tenant to equal this resolved tenant. Changing the header
 * therefore cannot give access to another tenant's data.
 */
const config = require('../config/env');
const Tenant = require('../models/Tenant');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const { getTenantConnection } = require('../services/tenantConnectionManager');
const { getTenantModels } = require('../models/tenant');
const { extractSubdomain, isValidTenantSlug, isLocalDevHost } = require('../utils/tenantHost');

function identifyTenantSlug(req) {
  const hostname = (req.hostname || '').toLowerCase();
  const subdomain = extractSubdomain(hostname, config.tenancy.rootDomains);

  if (subdomain) {
    // The hostname always wins. A dev header can NOT override a real subdomain.
    return { slug: subdomain, source: 'subdomain' };
  }

  const devHeader = req.get(config.tenancy.devTenantHeader);
  if (devHeader && config.tenancy.allowDevTenantHeader && isLocalDevHost(hostname)) {
    return { slug: String(devHeader).trim().toLowerCase(), source: 'dev-header' };
  }

  return { slug: null, source: null };
}

async function tenantResolution(req, _res, next) {
  try {
    const { slug, source } = identifyTenantSlug(req);

    if (!slug) {
      throw new AppError(
        'No organization could be identified for this request. Open your organization URL, for example technova.localhost:5173.',
        400,
        'TENANT_REQUIRED'
      );
    }

    if (!isValidTenantSlug(slug)) {
      throw new AppError('Invalid organization identifier.', 400, 'INVALID_TENANT');
    }

    const tenant = await Tenant.findOne({ slug }).lean();
    if (!tenant) {
      throw new AppError(`Organization "${slug}" was not found.`, 404, 'TENANT_NOT_FOUND');
    }

    if (tenant.status === 'suspended') {
      throw new AppError('This organization has been suspended. Access denied.', 403, 'TENANT_SUSPENDED');
    }
    if (tenant.status !== 'active') {
      throw new AppError('This organization is not active yet. Access denied.', 403, 'TENANT_INACTIVE');
    }

    // The database name comes from the trusted master record.
    const connection = await getTenantConnection(tenant.databaseName);

    // ISOLATION GUARD #2: refuse to continue unless the connection we are about to
    // hand to the controllers is bound to exactly this tenant's database.
    if (!connection.db || connection.db.databaseName !== tenant.databaseName) {
      throw new AppError('Tenant database isolation check failed.', 500, 'TENANT_ISOLATION_VIOLATION');
    }

    req.tenant = {
      id: String(tenant._id),
      slug: tenant.slug,
      name: tenant.name,
      domain: tenant.domain,
      databaseName: tenant.databaseName,
      status: tenant.status,
      plan: tenant.plan,
      createdAt: tenant.createdAt,
      resolvedBy: source,
    };
    req.tenantConnection = connection;
    req.tenantModels = getTenantModels(connection);

    if (source === 'dev-header') {
      logger.debug('Tenant resolved through development header', { slug, requestId: req.id });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = tenantResolution;
module.exports.identifyTenantSlug = identifyTenantSlug;
