/**
 * scripts/seed.js - DEVELOPMENT ONLY demo data
 * -------------------------------------------------------------
 *   npm run seed          -> create demo tenants that do not exist yet
 *   npm run seed:reset    -> delete the demo tenants (and their databases) first
 *
 * Creates (through the REAL registration service, so it exercises the
 * same code path as the registration API):
 *   TechNova Solutions      technova    -> tenant_technova    (active, 4 users)
 *   BlueOrbit Technologies  blueorbit   -> tenant_blueorbit   (active, 3 users)
 *   PixelCraft Studio       pixelcraft  -> tenant_pixelcraft  (active, 1 user)
 *   Dormant Labs            dormantlabs -> tenant_dormantlabs (SUSPENDED, for TEST 5)
 * plus one PlatformAdmin (SuperAdmin) in tenantos_master.
 *
 * The passwords below are development-only. Never use them in production.
 */
const config = require('../config/env');
const logger = require('../utils/logger');
const { connectMasterDB, disconnectMasterDB } = require('../config/database');
const Tenant = require('../models/Tenant');
const PlatformAdmin = require('../models/PlatformAdmin');
const PlatformSettings = require('../models/PlatformSettings');
const { getTenantModels } = require('../models/tenant');
const { registerOrganization } = require('../services/tenantRegistrationService');
const {
  getTenantConnection,
  dropTenantDatabase,
  closeAllTenantConnections,
} = require('../services/tenantConnectionManager');
const { hashPassword } = require('../services/passwordService');
const { validateBranding } = require('../validators/brandingValidators');

const DEMO_TENANTS = [
  {
    companyName: 'TechNova Solutions',
    companySlug: 'technova',
    adminName: 'Aarav Mehta',
    adminEmail: 'admin@technova.test',
    password: 'TechNova@2026',
    extraUsers: [
      { name: 'Priya Nair', email: 'priya.manager@technova.test', role: 'Manager', password: 'Manager@2026' },
      { name: 'Rohan Iyer', email: 'rohan.viewer@technova.test', role: 'Viewer', password: 'Viewer@2026' },
      // Same email also exists in BlueOrbit -> proves email is unique PER TENANT
      { name: 'Sam Consultant', email: 'consultant@shared.test', role: 'Viewer', password: 'Consult@Tech1' },
    ],
  },
  {
    companyName: 'BlueOrbit Technologies',
    companySlug: 'blueorbit',
    adminName: 'Meera Kapoor',
    adminEmail: 'admin@blueorbit.test',
    password: 'BlueOrbit@2026',
    extraUsers: [
      { name: 'Kabir Shah', email: 'kabir.manager@blueorbit.test', role: 'Manager', password: 'Manager@2026' },
      { name: 'Sam Consultant', email: 'consultant@shared.test', role: 'Viewer', password: 'Consult@Blue1' },
    ],
  },
  {
    companyName: 'PixelCraft Studio',
    companySlug: 'pixelcraft',
    adminName: 'Ananya Rao',
    adminEmail: 'admin@pixelcraft.test',
    password: 'PixelCraft@2026',
    extraUsers: [],
  },
  {
    companyName: 'Dormant Labs',
    companySlug: 'dormantlabs',
    adminName: 'Dev Patel',
    adminEmail: 'admin@dormantlabs.test',
    password: 'Dormant@2026',
    extraUsers: [],
    finalStatus: 'suspended',
  },
];

/**
 * Week 2: each tenant gets DIFFERENT branding and DIFFERENT projects so the
 * theme check and the data-segregation audit have something visible to prove.
 */
function monogramLogo(letter, color) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" rx="14" fill="${color}"/>` +
    `<text x="32" y="43" font-family="Arial,sans-serif" font-size="34" font-weight="700" text-anchor="middle" fill="#ffffff">${letter}</text>` +
    `</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

const BRANDING = {
  technova: { primaryColor: '#2563EB', letter: 'T', tagline: 'Engineering the next big thing' },
  blueorbit: { primaryColor: '#6D28D9', letter: 'B', tagline: 'Orbiting your data, every day' },
  pixelcraft: { primaryColor: '#BE185D', letter: 'P', tagline: 'Pixels with purpose' },
  dormantlabs: { primaryColor: '#475569', letter: 'D', tagline: 'Resting until further notice' },
};

const PROJECTS = {
  technova: [
    { name: 'Nova Mobile App', description: 'Customer-facing Android and iOS app.', status: 'active' },
    { name: 'Billing Revamp', description: 'Rebuild invoicing on the new payment provider.', status: 'planning' },
    { name: 'Data Lake Migration', description: 'Move analytics to the new warehouse.', status: 'completed' },
  ],
  blueorbit: [
    { name: 'Orbit Analytics Dashboard', description: 'Real-time KPI dashboards for clients.', status: 'active' },
    { name: 'Satellite Telemetry Feed', description: 'Ingest and store telemetry streams.', status: 'planning' },
  ],
  pixelcraft: [{ name: 'Brand Identity Kit', description: 'Logo, palette and guidelines for a retail client.', status: 'active' }],
  dormantlabs: [{ name: 'Legacy Archive', description: 'Archived research notes.', status: 'completed' }],
};

/** Idempotent: safe to run on tenants that already exist from Week 1. */
async function seedWeek2Extras(slug) {
  const connection = await getTenantConnection(`${config.mongo.tenantDbPrefix}${slug}`);
  const { User, TenantSettings, Project } = getTenantModels(connection);

  const brand = BRANDING[slug];
  const { value, errors } = validateBranding({
    primaryColor: brand.primaryColor,
    logoUrl: monogramLogo(brand.letter, brand.primaryColor),
    tagline: brand.tagline,
  });
  if (Object.keys(errors).length) throw new Error(`Seed branding for ${slug} is invalid: ${JSON.stringify(errors)}`);
  await TenantSettings.updateOne({ key: 'tenant' }, { $set: { branding: value } });

  if ((await Project.estimatedDocumentCount()) === 0) {
    const admin = await User.findOne({ role: 'Admin' }).sort({ createdAt: 1 });
    await Project.insertMany(
      PROJECTS[slug].map((p) => ({ ...p, createdBy: String(admin._id), createdByName: admin.name }))
    );
  }
  logger.info(`Week 2 extras ready for ${slug} (brand ${value.primaryColor}, ${PROJECTS[slug].length} projects)`);
}

const PLATFORM_ADMIN = {
  name: 'TenantOS Super Admin',
  email: 'superadmin@tenantos.test',
  password: 'SuperAdmin@2026',
};

async function resetDemoData() {
  for (const demo of DEMO_TENANTS) {
    const tenant = await Tenant.findOne({ slug: demo.companySlug });
    const dbName = tenant ? tenant.databaseName : `${config.mongo.tenantDbPrefix}${demo.companySlug}`;
    await dropTenantDatabase(dbName);
    if (tenant) await Tenant.deleteOne({ _id: tenant._id });
    logger.info(`Reset: removed ${demo.companySlug} (${dbName})`);
  }
  await PlatformAdmin.deleteOne({ email: PLATFORM_ADMIN.email });
}

async function seedTenant(demo) {
  const existing = await Tenant.findOne({ slug: demo.companySlug });
  if (existing) {
    logger.info(`Skip: ${demo.companySlug} already exists (use "npm run seed:reset" to recreate)`);
    return;
  }

  const result = await registerOrganization(demo);

  const connection = await getTenantConnection(`${config.mongo.tenantDbPrefix}${demo.companySlug}`);
  const { User } = getTenantModels(connection);
  for (const u of demo.extraUsers) {
    await User.create({
      name: u.name,
      email: u.email,
      role: u.role,
      status: 'active',
      passwordHash: await hashPassword(u.password),
    });
  }

  if (demo.finalStatus) {
    await Tenant.updateOne({ slug: demo.companySlug }, { status: demo.finalStatus });
  }

  logger.info(
    `Created ${result.tenant.name} -> ${config.mongo.tenantDbPrefix}${demo.companySlug} ` +
      `(${1 + demo.extraUsers.length} users, status: ${demo.finalStatus || 'active'})`
  );
}

async function seedPlatformAdmin() {
  if (await PlatformAdmin.exists({ email: PLATFORM_ADMIN.email })) return;
  await PlatformAdmin.create({
    name: PLATFORM_ADMIN.name,
    email: PLATFORM_ADMIN.email,
    passwordHash: await hashPassword(PLATFORM_ADMIN.password),
    role: 'SuperAdmin',
  });
  logger.info('Created platform super admin (no login UI in Week 1)');
}

async function main() {
  if (config.isProduction) {
    logger.error('Refusing to run the development seed with NODE_ENV=production.');
    process.exit(1);
  }

  await connectMasterDB();
  await PlatformSettings.getSingleton();

  if (process.argv.includes('--reset')) await resetDemoData();

  for (const demo of DEMO_TENANTS) await seedTenant(demo);
  for (const demo of DEMO_TENANTS) await seedWeek2Extras(demo.companySlug);
  await seedPlatformAdmin();

  console.log('\n================ DEMO LOGINS (development only) ================');
  for (const d of DEMO_TENANTS) {
    console.log(
      `${d.companyName.padEnd(24)} http://${d.companySlug}.localhost:5173  ${d.adminEmail} / ${d.password}` +
        (d.finalStatus ? `   [${d.finalStatus.toUpperCase()}]` : '')
    );
  }
  console.log('================================================================\n');
}

main()
  .catch((err) => {
    logger.error('Seed failed', { error: err.message });
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeAllTenantConnections();
    await disconnectMasterDB();
  });
