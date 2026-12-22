const { requirePermission, requireAnyPermission, requireFeature } = require('../../middleware/permissionMiddleware');

const customRole = (permissions) => ({ toJSON: () => ({ id: 'r1', name: 'Support Agent', description: '', permissions }) });

function makeReq({ role = 'Viewer', customPerms = null, flags = {} } = {}) {
  return {
    auth: { userId: 'u1', role },
    tenant: { name: 'T', slug: 't' },
    tenantModels: {
      Role: { findOne: jest.fn().mockResolvedValue(customPerms ? customRole(customPerms) : null) },
      TenantSettings: { findOne: jest.fn().mockResolvedValue({ featureFlags: flags }) },
    },
  };
}
const run = (mw, req) => new Promise((resolve) => mw(req, {}, (err) => resolve(err || null)));

describe('requirePermission', () => {
  test('Admin passes everything', async () => {
    expect(await run(requirePermission('roles:manage', 'users:remove'), makeReq({ role: 'Admin' }))).toBeNull();
  });
  test('Viewer is blocked from creating projects -> 403 FORBIDDEN with the missing permission', async () => {
    const err = await run(requirePermission('projects:create'), makeReq({ role: 'Viewer' }));
    expect(err).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    expect(err.details.required).toEqual(['projects:create']);
  });
  test('Manager can create but not delete projects', async () => {
    expect(await run(requirePermission('projects:create'), makeReq({ role: 'Manager' }))).toBeNull();
    expect(await run(requirePermission('projects:delete'), makeReq({ role: 'Manager' }))).toMatchObject({ code: 'FORBIDDEN' });
  });
  test('ALL listed permissions are required', async () => {
    const req = makeReq({ role: 'Manager' });
    expect(await run(requirePermission('projects:create', 'projects:delete'), req)).toMatchObject({ code: 'FORBIDDEN' });
  });
  test('custom role works through the tenant database', async () => {
    const req = makeReq({ role: 'Support Agent', customPerms: ['users:view'] });
    expect(await run(requirePermission('users:view'), req)).toBeNull();
    expect(await run(requirePermission('projects:view'), makeReq({ role: 'Support Agent', customPerms: ['users:view'] }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(req.tenantModels.Role.findOne).toHaveBeenCalledWith({ nameKey: 'support agent' });
  });
  test('unknown / deleted role has no permissions (deny by default)', async () => {
    const err = await run(requirePermission('dashboard:view'), makeReq({ role: 'Ghost', customPerms: null }));
    expect(err).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });
  test('built-in roles never hit the database', async () => {
    const req = makeReq({ role: 'Admin' });
    await run(requirePermission('dashboard:view'), req);
    expect(req.tenantModels.Role.findOne).not.toHaveBeenCalled();
  });
  test('permissions are cached on the request (one lookup per request)', async () => {
    const req = makeReq({ role: 'Support Agent', customPerms: ['users:view'] });
    await run(requirePermission('users:view'), req);
    await run(requirePermission('users:view'), req);
    expect(req.tenantModels.Role.findOne).toHaveBeenCalledTimes(1);
  });
  test('not logged in -> 401', async () => {
    expect(await run(requirePermission('dashboard:view'), { tenantModels: {} })).toMatchObject({ statusCode: 401 });
  });
});

describe('requireAnyPermission', () => {
  test('passes with one of several, fails with none', async () => {
    expect(await run(requireAnyPermission('users:view', 'roles:manage'), makeReq({ role: 'Manager' }))).toBeNull();
    expect(await run(requireAnyPermission('roles:manage', 'users:remove'), makeReq({ role: 'Viewer' }))).toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('requireFeature', () => {
  test('flag on (or never set) -> allowed', async () => {
    expect(await run(requireFeature('projects'), makeReq({ flags: {} }))).toBeNull();
    expect(await run(requireFeature('projects'), makeReq({ flags: { projects: true } }))).toBeNull();
  });
  test('flag off -> 403 FEATURE_DISABLED', async () => {
    const err = await run(requireFeature('projects'), makeReq({ flags: { projects: false } }));
    expect(err).toMatchObject({ statusCode: 403, code: 'FEATURE_DISABLED' });
    expect(err.details.feature).toBe('projects');
  });
  test('unknown flag is a programming error -> 500', async () => {
    expect(await run(requireFeature('nope'), makeReq())).toMatchObject({ statusCode: 500, code: 'UNKNOWN_FEATURE' });
  });
});
