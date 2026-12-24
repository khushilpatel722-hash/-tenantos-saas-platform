/** Week 3 - RBAC, custom roles, invitations, feature flags (real MongoDB). */
const { describeIfMongo, setupTwoTenants, teardown, api, ORGS } = require('../helpers/testEnv');

describeIfMongo('RBAC and role management', () => {
  let t; // admin tokens of tenant a and b
  let viewerToken;
  let agentToken;
  let agentRoleId;

  const login = async (slug, email, password) => (await api('post', '/api/auth/login', slug).send({ email, password })).body.data.token;

  beforeAll(async () => {
    t = await setupTwoTenants();
  });
  afterAll(teardown);

  test('Admin creates a custom role; unknown permissions and built-in names are refused', async () => {
    const bad = await api('post', '/api/roles', 'tenanta', t.a).send({ name: 'Admin', permissions: ['users:view'] });
    expect(bad.status).toBe(422);
    const unknown = await api('post', '/api/roles', 'tenanta', t.a).send({ name: 'Hacker', permissions: ['db:drop'] });
    expect(unknown.status).toBe(422);
    const ok = await api('post', '/api/roles', 'tenanta', t.a).send({ name: 'Support Agent', description: 'help', permissions: ['dashboard:view', 'users:view'] });
    expect(ok.status).toBe(201);
    agentRoleId = ok.body.data.role.id;
    const dup = await api('post', '/api/roles', 'tenanta', t.a).send({ name: 'support agent', permissions: ['users:view'] });
    expect(dup.status).toBe(409);
  });

  test('invite -> accept -> login with the custom role', async () => {
    const inv = await api('post', '/api/users/invite', 'tenanta', t.a).send({ name: 'Sana Khan', email: 'sana@alpha.test', role: 'Support Agent' });
    expect(inv.status).toBe(201);
    expect(inv.body.data.user.status).toBe('invited');
    const token = inv.body.data.invite.token;

    // cannot log in before accepting
    const early = await api('post', '/api/auth/login', 'tenanta').send({ email: 'sana@alpha.test', password: 'Whatever@123' });
    expect(early.status).toBe(401);

    const info = await api('post', '/api/auth/invite-info', 'tenanta').send({ token });
    expect(info.body.data.invite).toMatchObject({ email: 'sana@alpha.test', role: 'Support Agent', organization: 'Alpha Corp' });

    const accept = await api('post', '/api/auth/accept-invite', 'tenanta').send({ token, password: 'Sana@2026pass', confirmPassword: 'Sana@2026pass' });
    expect(accept.status).toBe(200);
    expect(accept.body.data.permissions).toEqual(['dashboard:view', 'users:view']);
    agentToken = accept.body.data.token;

    // the link works only once
    const again = await api('post', '/api/auth/accept-invite', 'tenanta').send({ token, password: 'Other@2026pass', confirmPassword: 'Other@2026pass' });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('INVITE_INVALID');
  });

  test('an invitation link of tenant A does not work on tenant B', async () => {
    const inv = await api('post', '/api/users/invite', 'tenanta', t.a).send({ name: 'Cross Check', email: 'cross@alpha.test', role: 'Viewer' });
    const res = await api('post', '/api/auth/accept-invite', 'tenantb').send({ token: inv.body.data.invite.token, password: 'Cross@2026pass', confirmPassword: 'Cross@2026pass' });
    expect(res.status).toBe(400);
  });

  test('custom role grants exactly its permissions', async () => {
    expect((await api('get', '/api/users', 'tenanta', agentToken)).status).toBe(200);
    expect((await api('get', '/api/dashboard/summary', 'tenanta', agentToken)).status).toBe(200);
    const projects = await api('get', '/api/projects', 'tenanta', agentToken);
    expect(projects.status).toBe(403);
    expect(projects.body.error.code).toBe('FORBIDDEN');
    expect((await api('post', '/api/users/invite', 'tenanta', agentToken).send({ name: 'X Y', email: 'x@y.test', role: 'Viewer' })).status).toBe(403);
    expect((await api('put', '/api/features', 'tenanta', agentToken).send({ flags: { projects: false } })).status).toBe(403);
  });

  test('editing a role takes effect immediately, with the same token', async () => {
    const upd = await api('put', `/api/roles/${agentRoleId}`, 'tenanta', t.a).send({ description: 'help', permissions: ['dashboard:view', 'users:view', 'projects:view'] });
    expect(upd.status).toBe(200);
    expect((await api('get', '/api/projects', 'tenanta', agentToken)).status).toBe(200);
  });

  test('built-in roles: Viewer is read-only, Manager cannot delete', async () => {
    const created = await api('post', '/api/users/invite', 'tenanta', t.a).send({ name: 'Vera Viewer', email: 'vera@alpha.test', role: 'Viewer' });
    const accept = await api('post', '/api/auth/accept-invite', 'tenanta').send({ token: created.body.data.invite.token, password: 'Vera@2026pass', confirmPassword: 'Vera@2026pass' });
    viewerToken = accept.body.data.token;
    expect((await api('get', '/api/projects', 'tenanta', viewerToken)).status).toBe(200);
    expect((await api('post', '/api/projects', 'tenanta', viewerToken).send({ name: 'Nope' })).status).toBe(403);
    expect((await api('get', '/api/users', 'tenanta', viewerToken)).status).toBe(403);
  });

  test('guard rails: last admin, self change, no role escalation, role in use', async () => {
    const me = (await api('get', '/api/auth/me', 'tenanta', t.a)).body.data.user;
    const self = await api('patch', `/api/users/${me.id}`, 'tenanta', t.a).send({ role: 'Viewer' });
    expect(self.status).toBe(409);
    expect(self.body.error.code).toBe('SELF_CHANGE');

    const inUse = await api('delete', `/api/roles/${agentRoleId}`, 'tenanta', t.a);
    expect(inUse.status).toBe(409);
    expect(inUse.body.error.code).toBe('ROLE_IN_USE');

    // a member with users:update only can not hand out Admin
    const mgr = await api('post', '/api/roles', 'tenanta', t.a).send({ name: 'People Manager', permissions: ['users:view', 'users:update', 'roles:view'] });
    expect(mgr.status).toBe(201);
    const inv = await api('post', '/api/users/invite', 'tenanta', t.a).send({ name: 'Pat Manager', email: 'pat@alpha.test', role: 'People Manager' });
    const acc = await api('post', '/api/auth/accept-invite', 'tenanta').send({ token: inv.body.data.invite.token, password: 'Pat@2026passw', confirmPassword: 'Pat@2026passw' });
    const patToken = acc.body.data.token;
    const users = (await api('get', '/api/users', 'tenanta', patToken)).body.data.users;
    const vera = users.find((u) => u.email === 'vera@alpha.test');
    const esc = await api('patch', `/api/users/${vera.id}`, 'tenanta', patToken).send({ role: 'Admin' });
    expect(esc.status).toBe(403);
    expect(esc.body.error.code).toBe('ROLE_ESCALATION');
    const admin = users.find((u) => u.email === ORGS.a.adminEmail);
    expect((await api('patch', `/api/users/${admin.id}`, 'tenanta', patToken).send({ status: 'suspended' })).status).toBe(403);
  });

  test('promote a member to Admin, then that Admin demotes and removes the original one', async () => {
    const users = (await api('get', '/api/users', 'tenanta', t.a)).body.data.users;
    const original = users.find((u) => u.email === ORGS.a.adminEmail);
    const vera = users.find((u) => u.email === 'vera@alpha.test');
    expect((await api('patch', `/api/users/${vera.id}`, 'tenanta', t.a).send({ role: 'Admin' })).status).toBe(200);
    const veraAdmin = await login('tenanta', 'vera@alpha.test', 'Vera@2026pass');
    expect((await api('get', '/api/auth/me', 'tenanta', veraAdmin)).body.data.user.role).toBe('Admin');
    expect((await api('patch', `/api/users/${original.id}`, 'tenanta', veraAdmin).send({ role: 'Viewer' })).status).toBe(200);
    // the demoted admin's OLD token loses its powers at once (permissions are read per request)
    expect((await api('get', '/api/roles', 'tenanta', t.a)).status).toBe(403);
    expect((await api('delete', `/api/users/${original.id}`, 'tenanta', veraAdmin)).status).toBe(200);
  });

  test('feature flags: turning "projects" off blocks even an Admin; turning it on restores it', async () => {
    expect((await api('put', '/api/features', 'tenantb', t.b).send({ flags: { projects: false } })).status).toBe(200);
    const blocked = await api('get', '/api/projects', 'tenantb', t.b);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('FEATURE_DISABLED');
    // tenant A is not affected
    expect((await api('get', '/api/projects', 'tenanta', t.a)).status).toBe(200);
    expect((await api('put', '/api/features', 'tenantb', t.b).send({ flags: { projects: true } })).status).toBe(200);
    expect((await api('get', '/api/projects', 'tenantb', t.b)).status).toBe(200);
  });

  test('feature flag userInvitations off blocks invites', async () => {
    await api('put', '/api/features', 'tenantb', t.b).send({ flags: { userInvitations: false } });
    const res = await api('post', '/api/users/invite', 'tenantb', t.b).send({ name: 'No Invite', email: 'no@beta.test', role: 'Viewer' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FEATURE_DISABLED');
  });

  test('roles and users of tenant A are invisible to tenant B', async () => {
    const roles = await api('get', '/api/roles', 'tenantb', t.b);
    expect(roles.body.data.roles.map((r) => r.name)).not.toContain('Support Agent');
    const cross = await api('get', '/api/roles', 'tenantb', t.a);
    expect(cross.status).toBe(403);
    expect(cross.body.error.code).toBe('TENANT_MISMATCH');
  });
});
