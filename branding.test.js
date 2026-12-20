/** Week 2 - Dynamic theming API (real MongoDB). */
const { describeIfMongo, setupTwoTenants, teardown, api } = require('../helpers/testEnv');

describeIfMongo('Branding API', () => {
  let t;
  beforeAll(async () => { t = await setupTwoTenants(); });
  afterAll(teardown);

  test('GET /api/branding is public and returns the default brand of each tenant', async () => {
    const a = await api('get', '/api/branding', 'tenanta');
    expect(a.status).toBe(200);
    expect(a.body.data.branding).toMatchObject({ tenantSlug: 'tenanta', brandName: 'Alpha Corp', primaryColor: '#2563EB' });
    const b = await api('get', '/api/branding', 'tenantb');
    expect(b.body.data.branding.brandName).toBe('Beta Corp');
  });

  test('branding of an unknown tenant -> 404', async () => {
    expect((await api('get', '/api/branding', 'nothere')).status).toBe(404);
  });

  test('Admin of A saves branding; A changes, B stays untouched', async () => {
    const put = await api('put', '/api/settings/branding', 'tenanta', t.a).send({ primaryColor: '#be185d', logoUrl: '', tagline: 'Alpha rocks' });
    expect(put.status).toBe(200);
    expect(put.body.data.branding).toMatchObject({ primaryColor: '#BE185D', tagline: 'Alpha rocks' });
    expect((await api('get', '/api/branding', 'tenanta')).body.data.branding.primaryColor).toBe('#BE185D');
    expect((await api('get', '/api/branding', 'tenantb')).body.data.branding).toMatchObject({ primaryColor: '#2563EB', tagline: '' });
  });

  test('invalid / unreadable color -> 422 and nothing saved', async () => {
    const res = await api('put', '/api/settings/branding', 'tenanta', t.a).send({ primaryColor: '#FFFF00' });
    expect(res.status).toBe(422);
    expect((await api('get', '/api/branding', 'tenanta')).body.data.branding.primaryColor).toBe('#BE185D');
  });

  test('saving branding needs a token and the Admin role; a B token cannot change A', async () => {
    expect((await api('put', '/api/settings/branding', 'tenanta').send({ primaryColor: '#111111' })).status).toBe(401);
    const cross = await api('put', '/api/settings/branding', 'tenanta', t.b).send({ primaryColor: '#111111' });
    expect(cross.status).toBe(403);
    expect(cross.body.error.code).toBe('TENANT_MISMATCH');
    expect((await api('get', '/api/branding', 'tenanta')).body.data.branding.primaryColor).toBe('#BE185D');
  });

  test('public branding exposes only brand fields', async () => {
    const { branding } = (await api('get', '/api/branding', 'tenanta')).body.data;
    expect(Object.keys(branding).sort()).toEqual(['brandName', 'logoUrl', 'primaryColor', 'tagline', 'tenantSlug']);
  });
});
