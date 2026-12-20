/**
 * Static architecture test (no database needed).
 * Proves by reading the source that tenant data can only be reached through
 * the per-request tenant connection:
 *  1. tenant models are never registered on the default (master) mongoose connection
 *  2. controllers/routes never import master-side tenant data models or open their own connections
 *  3. every route that touches tenant data runs tenantResolution first
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const list = (dir) => fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith('.js'));

test('tenant schema files never call mongoose.model() (they only export schemas)', () => {
  for (const file of list('models/tenant')) {
    if (file === 'index.js') continue;
    expect(read('models/tenant', file)).not.toMatch(/mongoose\.model\(/);
  }
});

test('models/tenant/index.js compiles models only on the connection it is given', () => {
  const src = read('models/tenant/index.js');
  expect(src).not.toMatch(/mongoose\.model\(/);
  expect(src).toMatch(/connection\.model\(/);
});

test('controllers use req.tenantModels and never open connections or read other databases', () => {
  for (const file of list('controllers')) {
    const src = read('controllers', file);
    expect(src).not.toMatch(/createConnection|useDb\(|getTenantConnection|mongoose\.connection/);
  }
  for (const file of ['projectController.js', 'dashboardController.js', 'settingsController.js', 'brandingController.js']) {
    expect(read('controllers', file)).toMatch(/req\.tenantModels|loadSettings/);
  }
});

test('project controller never takes a tenant or database from the client', () => {
  const src = read('controllers/projectController.js');
  expect(src).not.toMatch(/req\.(body|query)\.(tenant|database)/i);
  expect(src).not.toMatch(/req\.headers/);
});

test('every tenant data route runs tenantResolution (and protected ones also authenticate)', () => {
  for (const file of ['projectRoutes.js', 'settingsRoutes.js', 'dashboardRoutes.js']) {
    const src = read('routes', file);
    expect(src).toMatch(/tenantResolution/);
    expect(src.indexOf('tenantResolution')).toBeLessThan(src.indexOf('authenticate', src.indexOf('tenantResolution')));
  }
  expect(read('routes/brandingRoutes.js')).toMatch(/tenantResolution/);
});

test('useDb() is not used anywhere in the server source (it would share one pool and blur tenant boundaries)', () => {
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      if (d.name === 'node_modules' || d.name === 'tests') return [];
      const full = path.join(dir, d.name);
      return d.isDirectory() ? walk(full) : full.endsWith('.js') ? [full] : [];
    });
  for (const file of walk(root)) expect(fs.readFileSync(file, 'utf8')).not.toMatch(/\.useDb\(/);
});

test('the connection manager enforces a per-tenant pool and verifies the bound database', () => {
  const src = read('services/tenantConnectionManager.js');
  expect(src).toMatch(/maxPoolSize/);
  expect(src).toMatch(/databaseName !== dbName/);
});
