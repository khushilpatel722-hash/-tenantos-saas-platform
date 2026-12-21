/**
 * services/tenantRegistrationService.js
 * -------------------------------------------------------------
 * Registers a new organization. Steps:
 *
 *  1. Check that public registration is enabled (PlatformSettings).
 *  2. Check the slug is free (fast, friendly 409).
 *  3. Hash the admin password with bcrypt.
 *  4. Create the Tenant record in the MASTER db with status "pending".
 *     The UNIQUE index on slug makes this the "lock": if the same form
 *     is submitted twice at the same moment, only ONE insert succeeds;
 *     the other gets duplicate-key -> 409. No duplicate tenants.
 *  5. Open the NEW tenant database (tenant_<slug>) and make sure it is empty.
 *  6. Build indexes, create the first user with role "Admin".
 *  7. Save initial tenant settings (copied from platform defaults).
 *  8. Flip the tenant to status "active".
 *
 * PARTIAL FAILURE HANDLING (compensation / rollback):
 * MongoDB transactions cannot span two different databases on a
 * standalone server, so if any step after (4) fails we UNDO what was
 * done: drop the tenant database (only if WE created data in it) and
 * delete the tenant record. The user can then simply retry.
 * Because the tenant stays "pending" until the very end, tenantResolution
 * never lets anyone log in to a half-created organization.
 */
const config = require('../config/env');
const logger = require('../utils/logger');
const AppError = require('../utils/AppError');
const Tenant = require('../models/Tenant');
const PlatformSettings = require('../models/PlatformSettings');
const { getTenantModels } = require('../models/tenant');
const { getTenantConnection, dropTenantDatabase } = require('./tenantConnectionManager');
const { hashPassword } = require('./passwordService');
const { buildTenantDbName } = require('../utils/tenantHost');

const slugTakenError = () =>
  new AppError('This company slug is already registered. Please choose another one.', 409, 'TENANT_SLUG_TAKEN', {
    companySlug: 'This slug is already taken.',
  });

function buildLoginUrl(slug) {
  return `${config.tenancy.appUrlTemplate.replace('{slug}', slug)}/login`;
}

async function registerOrganization({ companyName, companySlug, adminName, adminEmail, password }) {
  const platform = await PlatformSettings.getSingleton();
  if (!platform.defaultSettings.allowPublicRegistration) {
    throw new AppError('Public registration is currently disabled.', 403, 'REGISTRATION_DISABLED');
  }

  if (await Tenant.exists({ slug: companySlug })) throw slugTakenError();

  const passwordHash = await hashPassword(password);
  const databaseName = buildTenantDbName(companySlug, config.mongo.tenantDbPrefix);

  // ---- Step 4: reserve the slug (atomic thanks to the unique index) ----
  let tenant;
  try {
    tenant = await Tenant.create({
      name: companyName,
      slug: companySlug,
      domain: `${companySlug}.${config.tenancy.baseDomain}`,
      databaseName,
      status: 'pending',
      plan: platform.defaultSettings.defaultPlan,
      ownerEmail: adminEmail,
    });
  } catch (err) {
    if (err.code === 11000) throw slugTakenError();
    throw err;
  }

  let wroteToTenantDb = false;
  try {
    // ---- Step 5: open the tenant's own database ----
    const connection = await getTenantConnection(databaseName);
    const { User, TenantSettings, Project, Role } = getTenantModels(connection);

    // Never reuse a database that already has users (e.g. left over manually).
    const existingUsers = await User.estimatedDocumentCount();
    if (existingUsers > 0) {
      throw new AppError(
        'A database for this slug already exists. Please choose another slug.',
        409,
        'TENANT_DATABASE_NOT_EMPTY'
      );
    }

    // ---- Step 6: indexes + first admin ----
    wroteToTenantDb = true;
    await User.init(); // ensures the unique email index exists before inserting
    await TenantSettings.init();
    await Project.init();
    await Role.init();

    const admin = await User.create({
      name: adminName,
      email: adminEmail,
      passwordHash,
      role: 'Admin', // ALWAYS Admin. Public registration can never create a SuperAdmin.
      status: 'active',
    });

    // ---- Step 7: initial tenant settings ----
    await TenantSettings.create({
      displayName: companyName,
      supportEmail: adminEmail,
      timezone: platform.defaultSettings.defaultTimezone,
      locale: platform.defaultSettings.defaultLocale,
      dateFormat: platform.defaultSettings.defaultDateFormat,
    });

    // ---- Step 8: activate ----
    tenant.status = 'active';
    await tenant.save();

    logger.info('Organization registered', { slug: companySlug, databaseName });

    return {
      tenant: {
        id: String(tenant._id),
        name: tenant.name,
        slug: tenant.slug,
        domain: tenant.domain,
        status: tenant.status,
        plan: tenant.plan,
        createdAt: tenant.createdAt,
      },
      admin: { id: String(admin._id), name: admin.name, email: admin.email, role: admin.role },
      loginUrl: buildLoginUrl(tenant.slug),
    };
  } catch (err) {
    logger.error('Registration failed - rolling back', { slug: companySlug, error: err.message });
    await rollback({ tenantId: tenant._id, databaseName, dropDatabase: wroteToTenantDb });
    if (err instanceof AppError) throw err;
    throw new AppError(
      'Organization registration failed and no data was saved. Please try again.',
      500,
      'REGISTRATION_FAILED'
    );
  }
}

async function rollback({ tenantId, databaseName, dropDatabase }) {
  if (dropDatabase) {
    try {
      await dropTenantDatabase(databaseName);
    } catch (err) {
      logger.error('Rollback: could not drop tenant database', { databaseName, error: err.message });
    }
  }
  try {
    await Tenant.deleteOne({ _id: tenantId });
  } catch (err) {
    logger.error('Rollback: could not delete tenant record', { tenantId: String(tenantId), error: err.message });
  }
}

module.exports = { registerOrganization, buildLoginUrl };
