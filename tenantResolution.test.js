/**
 * Unit tests for tenantResolution with the master Tenant model and the
 * connection manager mocked (no MongoDB required).
 */
jest.mock('../../models/Tenant', () => ({ findOne: jest.fn() }));
jest.mock('../../services/tenantConnectionManager', () => ({
  getTenantConnection: jest.fn(),
}));

const Tenant = require('../../models/Tenant');
const { getTenantConnection } = require('../../services/tenantConnectionManager');
const tenantResolution = require('../../middleware/tenantResolution');

const fakeConnection = {
  models: {},
  model: jest.fn((name) => ({ modelName: name })),
  db: { databaseName: 'tenanttest_technova' },
};

const tenantDoc = (overrides = {}) => ({
  _id: '65a000000000000000000001',
  name: 'TechNova Solutions',
  slug: 'technova',
  domain: 'technova.tenantos.com',
  databaseName: 'tenanttest_technova',
  status: 'active',
  plan: 'free',
  createdAt: new Date('2026-01-01'),
  ...overrides,
});

function mockFindOne(result) {
  Tenant.findOne.mockReturnValue({ lean: () => Promise.resolve(result) });
}

function makeReq(hostname, headers = {}) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return { id: 'req', hostname, get: (name) => lower[name.toLowerCase()] };
}

const run = (req) => new Promise((resolve) => tenantResolution(req, {}, (err) => resolve(err)));

beforeEach(() => {
  jest.clearAllMocks();
  // The fake connection reports the database it was asked for (like a real driver would).
  getTenantConnection.mockImplementation(async (dbName) => ({ ...fakeConnection, db: { databaseName: dbName } }));
});

test('resolves an active tenant from the subdomain and attaches context', async () => {
  mockFindOne(tenantDoc());
  const req = makeReq('technova.localhost');
  const err = await run(req);
  expect(err).toBeUndefined();
  expect(Tenant.findOne).toHaveBeenCalledWith({ slug: 'technova' });
  expect(getTenantConnection).toHaveBeenCalledWith('tenanttest_technova');
  expect(req.tenant).toMatchObject({ slug: 'technova', id: '65a000000000000000000001', resolvedBy: 'subdomain' });
  expect(req.tenantModels.User).toBeDefined();
});

test('TEST 4: unknown tenant -> 404 TENANT_NOT_FOUND', async () => {
  mockFindOne(null);
  const err = await run(makeReq('ghostcorp.localhost'));
  expect(err).toMatchObject({ statusCode: 404, code: 'TENANT_NOT_FOUND' });
  expect(getTenantConnection).not.toHaveBeenCalled();
});

test('TEST 5: suspended tenant -> 403 TENANT_SUSPENDED', async () => {
  mockFindOne(tenantDoc({ status: 'suspended' }));
  const err = await run(makeReq('technova.localhost'));
  expect(err).toMatchObject({ statusCode: 403, code: 'TENANT_SUSPENDED' });
  expect(getTenantConnection).not.toHaveBeenCalled();
});

test('pending tenant -> 403 TENANT_INACTIVE', async () => {
  mockFindOne(tenantDoc({ status: 'pending' }));
  const err = await run(makeReq('technova.localhost'));
  expect(err).toMatchObject({ statusCode: 403, code: 'TENANT_INACTIVE' });
});

test('no subdomain and no header -> 400 TENANT_REQUIRED', async () => {
  const err = await run(makeReq('localhost'));
  expect(err).toMatchObject({ statusCode: 400, code: 'TENANT_REQUIRED' });
  expect(Tenant.findOne).not.toHaveBeenCalled();
});

test('invalid slug never reaches the database', async () => {
  const err = await run(makeReq('localhost', { 'X-Tenant-Slug': '$where' }));
  expect(err).toMatchObject({ statusCode: 400, code: 'INVALID_TENANT' });
  expect(Tenant.findOne).not.toHaveBeenCalled();
});

test('dev header works on plain localhost (development only)', async () => {
  mockFindOne(tenantDoc({ slug: 'blueorbit', databaseName: 'tenanttest_blueorbit' }));
  const req = makeReq('localhost', { 'X-Tenant-Slug': 'BlueOrbit' });
  const err = await run(req);
  expect(err).toBeUndefined();
  expect(Tenant.findOne).toHaveBeenCalledWith({ slug: 'blueorbit' });
  expect(req.tenant.resolvedBy).toBe('dev-header');
});

test('TEST 7: dev header can NOT override a real subdomain', async () => {
  mockFindOne(tenantDoc());
  const req = makeReq('technova.localhost', { 'X-Tenant-Slug': 'blueorbit' });
  await run(req);
  expect(Tenant.findOne).toHaveBeenCalledWith({ slug: 'technova' });
  expect(req.tenant.slug).toBe('technova');
});

test('dev header is ignored on non-local hosts (e.g. production domain root)', async () => {
  const err = await run(makeReq('tenantos.com', { 'X-Tenant-Slug': 'technova' }));
  expect(err).toMatchObject({ statusCode: 400, code: 'TENANT_REQUIRED' });
});

test('WEEK 2 isolation guard: connection bound to a DIFFERENT database -> 500 TENANT_ISOLATION_VIOLATION', async () => {
  mockFindOne(tenantDoc());
  getTenantConnection.mockResolvedValue({ ...fakeConnection, db: { databaseName: 'tenanttest_blueorbit' } });
  const req = makeReq('technova.localhost');
  const err = await run(req);
  expect(err).toMatchObject({ statusCode: 500, code: 'TENANT_ISOLATION_VIOLATION' });
  expect(req.tenantModels).toBeUndefined(); // nothing was attached, the request never reaches a controller
});
