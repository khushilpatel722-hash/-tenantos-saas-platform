/** Week 2 - Mid-project security audit: tenant A credentials vs tenant B data (real MongoDB). */
const jwt = require('jsonwebtoken');
const config = require('../../config/env');
const { describeIfMongo, setupTwoTenants, teardown, api, request, app, host } = require('../helpers/testEnv');
const { getTenantConnection, getConnectionStats } = require('../../services/tenantConnectionManager');

describeIfMongo('Security audit: cross-tenant access', () => {
  let t;
  let bProjectId;
  beforeAll(async () => {
    t = await setupTwoTenants();
    const made = await api('post', '/api/projects', 'tenantb', t.b).send({ name: 'Beta Secret Plan', description: 'only for B' });
    expect(made.status).toBe(201);
    bProjectId = made.body.data.project.id;
    await api('post', '/api/projects', 'tenanta', t.a).send({ name: 'Alpha Public Plan' });
  });
  afterAll(teardown);

  test.each(['/api/projects', '/api/dashboard/summary', '/api/auth/me', '/api/settings'])('A token on B host %s -> 403 TENANT_MISMATCH', async (path) => {
    const res = await api('get', path, 'tenantb', t.a);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('TENANT_MISMATCH');
    expect(JSON.stringify(res.body)).not.toMatch(/Beta Secret Plan/);
  });

  test('A token + X-Tenant-Slug: tenantb on plain localhost -> 403', async () => {
    const res = await request(app).get('/api/projects').set('Host', 'localhost').set('X-Tenant-Slug', 'tenantb').set('Authorization', `Bearer ${t.a}`);
    expect(res.status).toBe(403);
  });

  test('dev header cannot override the real subdomain', async () => {
    const res = await api('get', '/api/projects', 'tenanta', t.a).set('X-Tenant-Slug', 'tenantb');
    expect(res.status).toBe(200);
    expect(res.body.data.meta.tenant).toBe('tenanta');
    expect(JSON.stringify(res.body)).not.toMatch(/Beta Secret Plan/);
  });

  test('forged tokens are rejected (tampered payload, alg none, wrong secret)', async () => {
    const [h, p, s] = t.a.split('.');
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    const forgedPayload = Buffer.from(JSON.stringify({ ...payload, tenantId: 'x', tenantSlug: 'tenantb' })).toString('base64url');
    const tampered = `${h}.${forgedPayload}.${s}`;
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${forgedPayload}.`;
    const wrong = jwt.sign({ ...payload, tenantSlug: 'tenantb' }, 'attacker-secret', { algorithm: 'HS256' });
    for (const bad of [tampered, none, wrong]) {
      const res = await api('get', '/api/projects', 'tenantb', bad);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_TOKEN');
    }
  });

  test('tenantId / databaseName / tenant in body or query are ignored', async () => {
    const res = await api('post', '/api/projects?tenant=tenantb&database=tenanttest_tenantb', 'tenanta', t.a).send({ name: 'Injected', tenantId: 'tenantb', databaseName: 'tenanttest_tenantb' });
    expect([201, 400, 422]).toContain(res.status);
    const bList = await api('get', '/api/projects', 'tenantb', t.b);
    expect(bList.body.data.projects.map((p) => p.name)).not.toContain('Injected');
  });

  test('IDOR: B project id requested on A -> 404, own id works on B', async () => {
    const res = await api('get', `/api/projects/${bProjectId}`, 'tenanta', t.a);
    expect(res.status).toBe(404);
    expect((await api('get', `/api/projects/${bProjectId}`, 'tenantb', t.b)).status).toBe(200);
    expect((await api('delete', `/api/projects/${bProjectId}`, 'tenanta', t.a)).status).toBe(404);
    expect((await api('get', `/api/projects/${bProjectId}`, 'tenantb', t.b)).status).toBe(200); // still there
  });

  test('host tricks are refused', async () => {
    for (const h of ['tenanta.tenantb.localhost', 'tenantb.localhost.evil.com']) {
      const res = await request(app).get('/api/projects').set('Host', h).set('Authorization', `Bearer ${t.a}`);
      expect([400, 403, 404]).toContain(res.status);
      expect(JSON.stringify(res.body)).not.toMatch(/Beta Secret Plan/);
    }
    const spoof = await api('get', '/api/projects', 'tenanta', t.a).set('X-Forwarded-Host', 'tenantb.localhost');
    expect(spoof.body.data.meta.tenant).toBe('tenanta');
  });

  test('replay after logout -> 401', async () => {
    const login = await api('post', '/api/auth/login', 'tenanta').send({ email: 'admin@alpha.test', password: 'Alpha@2026x' });
    const tok = login.body.data.token;
    expect((await api('post', '/api/auth/logout', 'tenanta', tok)).status).toBe(200);
    expect((await api('get', '/api/projects', 'tenanta', tok)).status).toBe(401);
  });

  test('concurrent mixed traffic: every response contains only its own tenant data', async () => {
    const calls = [];
    for (let i = 0; i < 40; i += 1) {
      const key = i % 2 ? 'b' : 'a';
      calls.push(api('get', '/api/projects', key === 'a' ? 'tenanta' : 'tenantb', t[key]).then((r) => ({ key, r })));
    }
    for (const { key, r } of await Promise.all(calls)) {
      expect(r.status).toBe(200);
      expect(r.body.data.meta.tenant).toBe(key === 'a' ? 'tenanta' : 'tenantb');
      const names = r.body.data.projects.map((p) => p.name).join('|');
      expect(names).not.toContain(key === 'a' ? 'Beta' : 'Alpha');
    }
  });

  test('pooling: one cached connection per tenant, reused; each bound to its own database', async () => {
    const stats = getConnectionStats();
    expect(stats.open).toBe(2);
    expect(stats.metrics.reused).toBeGreaterThan(10);
    const a = await getTenantConnection('tenanttest_tenanta');
    const b = await getTenantConnection('tenanttest_tenantb');
    expect(a).not.toBe(b);
    expect(a.db.databaseName).toBe('tenanttest_tenanta');
    expect(b.db.databaseName).toBe('tenanttest_tenantb');
  });

  test('DB level: Beta project exists only in the Beta database', async () => {
    const a = await getTenantConnection('tenanttest_tenanta');
    const b = await getTenantConnection('tenanttest_tenantb');
    expect(await a.db.collection('projects').countDocuments({ name: 'Beta Secret Plan' })).toBe(0);
    expect(await b.db.collection('projects').countDocuments({ name: 'Beta Secret Plan' })).toBe(1);
  });
});
