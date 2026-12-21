const P = require('../../utils/permissions');
const { resolveFlags, FEATURE_KEYS } = require('../../utils/featureFlags');

describe('permission catalog', () => {
  test('every permission is "resource:action", unique, and listed in a group', () => {
    expect(new Set(P.PERMISSIONS).size).toBe(P.PERMISSIONS.length);
    P.PERMISSIONS.forEach((p) => expect(p).toMatch(/^[a-z]+:[a-z]+$/));
    expect(P.PERMISSION_GROUPS.flatMap((g) => g.permissions).length).toBe(P.PERMISSIONS.length);
  });
});

describe('system roles', () => {
  test('Admin holds every permission', () => {
    expect([...P.SYSTEM_ROLES.Admin.permissions].sort()).toEqual([...P.PERMISSIONS].sort());
  });
  test('Manager is a strict subset of Admin and cannot manage access', () => {
    const m = P.SYSTEM_ROLES.Manager.permissions;
    expect(m.every((p) => P.PERMISSIONS.includes(p))).toBe(true);
    expect(m.length).toBeLessThan(P.PERMISSIONS.length);
    ['users:invite', 'users:update', 'users:remove', 'roles:manage', 'features:manage', 'branding:update', 'projects:delete'].forEach((p) =>
      expect(m).not.toContain(p)
    );
    expect(m).toContain('projects:create');
  });
  test('Viewer is read-only', () => {
    P.SYSTEM_ROLES.Viewer.permissions.forEach((p) => expect(p).toMatch(/:(view)$/));
  });
  test('Viewer is a subset of Manager', () => {
    P.SYSTEM_ROLES.Viewer.permissions.forEach((p) => expect(P.SYSTEM_ROLES.Manager.permissions).toContain(p));
  });
  test('built-in names are reserved, case-insensitively', () => {
    expect(P.isReservedRoleName('admin')).toBe(true);
    expect(P.isReservedRoleName(' VIEWER ')).toBe(true);
    expect(P.isReservedRoleName('Support Agent')).toBe(false);
  });
});

describe('checks', () => {
  const granted = ['projects:view', 'projects:create'];
  test('hasPermission / all / any', () => {
    expect(P.hasPermission(granted, 'projects:view')).toBe(true);
    expect(P.hasPermission(granted, 'projects:delete')).toBe(false);
    expect(P.hasAllPermissions(granted, ['projects:view', 'projects:create'])).toBe(true);
    expect(P.hasAllPermissions(granted, ['projects:view', 'projects:delete'])).toBe(false);
    expect(P.hasAnyPermission(granted, ['projects:delete', 'projects:view'])).toBe(true);
    expect(P.hasAnyPermission(granted, ['users:view'])).toBe(false);
  });
  test('deny by default when nothing is granted', () => {
    expect(P.hasPermission([], 'dashboard:view')).toBe(false);
    expect(P.hasPermission(undefined, 'dashboard:view')).toBe(false);
  });
  test('sanitizePermissions removes duplicates and reports unknown values', () => {
    const r = P.sanitizePermissions(['projects:view', 'projects:view', 'hack:all', 42]);
    expect(r.permissions).toEqual(['projects:view']);
    expect(r.unknown).toEqual(['hack:all', 42]);
  });
  test('canGrant: you can only hand out what you hold', () => {
    expect(P.canGrant(granted, ['projects:view'])).toBe(true);
    expect(P.canGrant(granted, ['projects:view', 'users:remove'])).toBe(false);
    expect(P.canGrant(P.SYSTEM_ROLES.Admin.permissions, P.PERMISSIONS)).toBe(true);
  });
});

describe('feature flags', () => {
  test('resolveFlags fills defaults and ignores junk', () => {
    const flags = resolveFlags({ projects: false, customBranding: 'yes', nonsense: true });
    expect(flags.projects).toBe(false);
    expect(flags.customBranding).toBe(true);
    expect(Object.keys(flags).sort()).toEqual([...FEATURE_KEYS].sort());
  });
  test('missing settings -> all defaults', () => {
    expect(Object.values(resolveFlags(undefined)).every(Boolean)).toBe(true);
  });
});
