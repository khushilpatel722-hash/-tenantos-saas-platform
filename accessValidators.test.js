const v = require('../../validators/accessValidators');

describe('validateInvite', () => {
  test('valid, lowercases email', () => {
    const r = v.validateInvite({ name: 'Ana Rao', email: 'ANA@Test.com ', role: 'Viewer', status: 'active', tenantId: 'x' });
    expect(r.errors).toEqual({});
    expect(r.value).toEqual({ name: 'Ana Rao', email: 'ana@test.com', role: 'Viewer' });
  });
  test('rejects missing fields', () => {
    const r = v.validateInvite({});
    expect(Object.keys(r.errors).sort()).toEqual(['email', 'name', 'role']);
  });
});

describe('validateUserUpdate', () => {
  test('accepts role and status, rejects others', () => {
    expect(v.validateUserUpdate({ role: 'Manager' }).value).toEqual({ role: 'Manager' });
    expect(v.validateUserUpdate({ status: 'suspended' }).errors).toEqual({});
    expect(v.validateUserUpdate({ status: 'invited' }).errors.status).toBeDefined();
    expect(v.validateUserUpdate({}).errors.role).toBeDefined();
    expect(v.validateUserUpdate({ role: 'Admin', passwordHash: 'x', tokenVersion: 9 }).value).toEqual({ role: 'Admin' });
  });
});

describe('validateRole', () => {
  const good = { name: 'Support Agent', description: 'd', permissions: ['projects:view', 'projects:view', 'users:view'] };
  test('valid, de-duplicates permissions', () => {
    const r = v.validateRole(good);
    expect(r.errors).toEqual({});
    expect(r.value.permissions).toEqual(['projects:view', 'users:view']);
  });
  test.each(['Admin', 'manager', 'VIEWER'])('built-in name %s is rejected', (name) => {
    expect(v.validateRole({ ...good, name }).errors.name).toMatch(/built-in/);
  });
  test('rejects unknown permissions, empty list and non-list', () => {
    expect(v.validateRole({ ...good, permissions: ['projects:view', 'db:drop'] }).errors.permissions).toMatch(/Unknown/);
    expect(v.validateRole({ ...good, permissions: [] }).errors.permissions).toBeDefined();
    expect(v.validateRole({ ...good, permissions: 'projects:view' }).errors.permissions).toBeDefined();
  });
  test('rejects odd characters in the name', () => {
    expect(v.validateRole({ ...good, name: '<script>' }).errors.name).toBeDefined();
  });
  test('update ignores the name', () => {
    const r = v.validateRoleUpdate({ name: 'Whatever', description: 'x', permissions: ['users:view'] });
    expect(r.errors).toEqual({});
    expect(r.value.name).toBeUndefined();
  });
});

describe('validateFeatureFlags', () => {
  test('accepts known boolean flags only', () => {
    expect(v.validateFeatureFlags({ flags: { projects: false } }).value).toEqual({ projects: false });
    expect(v.validateFeatureFlags({ flags: { projects: 'no' } }).errors.projects).toBeDefined();
    expect(v.validateFeatureFlags({ flags: { hack: true } }).errors.hack).toBeDefined();
    expect(v.validateFeatureFlags({}).errors.flags).toBeDefined();
    expect(v.validateFeatureFlags({ flags: {} }).errors.flags).toBeDefined();
  });
});

describe('validateAcceptInvite', () => {
  const token = 'a'.repeat(48);
  test('valid', () => {
    expect(v.validateAcceptInvite({ token, password: 'Str0ng@Pass', confirmPassword: 'Str0ng@Pass' }).errors).toEqual({});
  });
  test('bad token, weak password, mismatch', () => {
    const r = v.validateAcceptInvite({ token: 'short', password: 'weak', confirmPassword: 'other' });
    expect(Object.keys(r.errors).sort()).toEqual(['confirmPassword', 'password', 'token']);
  });
  test('token must be hex (no operator objects)', () => {
    expect(v.validateInviteLookup({ token: { $ne: null } }).errors.token).toBeDefined();
  });
});
