/**
 * utils/permissions.js  (Week 3 - the permissions engine, pure functions)
 * -------------------------------------------------------------
 * A PERMISSION is a string "resource:action", e.g. "projects:create".
 * A ROLE is a named set of permissions.
 *
 *  - System roles (Admin, Manager, Viewer) live in this file. They cannot be
 *    edited or deleted, so every tenant always has a safe starting point.
 *  - Custom roles are created by tenant admins and stored in the tenant's own
 *    database (collection "roles"). They can only contain permissions from the
 *    catalog below.
 *
 * Authorization is DENY BY DEFAULT: a user whose role is unknown has no permissions.
 */

const PERMISSION_GROUPS = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    permissions: [{ key: 'dashboard:view', label: 'View the dashboard' }],
  },
  {
    key: 'projects',
    label: 'Projects',
    permissions: [
      { key: 'projects:view', label: 'View projects' },
      { key: 'projects:create', label: 'Create projects' },
      { key: 'projects:delete', label: 'Delete projects' },
    ],
  },
  {
    key: 'users',
    label: 'Team members',
    permissions: [
      { key: 'users:view', label: 'View team members' },
      { key: 'users:invite', label: 'Invite team members' },
      { key: 'users:update', label: 'Change member roles and status' },
      { key: 'users:remove', label: 'Remove team members' },
    ],
  },
  {
    key: 'roles',
    label: 'Roles',
    permissions: [
      { key: 'roles:view', label: 'View roles' },
      { key: 'roles:manage', label: 'Create, edit and delete custom roles' },
    ],
  },
  {
    key: 'settings',
    label: 'Organization settings',
    permissions: [
      { key: 'settings:view', label: 'View organization settings' },
      { key: 'settings:update', label: 'Edit organization settings' },
      { key: 'branding:update', label: 'Change branding' },
      { key: 'features:manage', label: 'Toggle feature flags' },
    ],
  },
];

const PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key));
const PERMISSION_SET = new Set(PERMISSIONS);

const SYSTEM_ROLES = {
  Admin: {
    description: 'Full access to everything in the organization.',
    permissions: [...PERMISSIONS],
  },
  Manager: {
    description: 'Runs projects and can see the team, but cannot change access or settings.',
    permissions: ['dashboard:view', 'projects:view', 'projects:create', 'users:view', 'roles:view', 'settings:view'],
  },
  Viewer: {
    description: 'Read-only access to projects and the dashboard.',
    permissions: ['dashboard:view', 'projects:view', 'settings:view'],
  },
};
const SYSTEM_ROLE_NAMES = Object.keys(SYSTEM_ROLES);

const isSystemRole = (name) => typeof name === 'string' && SYSTEM_ROLE_NAMES.includes(name);
const isReservedRoleName = (name) =>
  typeof name === 'string' && SYSTEM_ROLE_NAMES.some((r) => r.toLowerCase() === name.trim().toLowerCase());
const isValidPermission = (p) => typeof p === 'string' && PERMISSION_SET.has(p);

/** Keeps only known permissions, removes duplicates, returns { permissions, unknown }. */
function sanitizePermissions(list) {
  const input = Array.isArray(list) ? list : [];
  const unknown = input.filter((p) => !isValidPermission(p));
  const permissions = [...new Set(input.filter(isValidPermission))];
  return { permissions, unknown };
}

const hasPermission = (granted, required) => Array.isArray(granted) && granted.includes(required);
const hasAllPermissions = (granted, required) => required.every((p) => hasPermission(granted, p));
const hasAnyPermission = (granted, required) => required.some((p) => hasPermission(granted, p));

/**
 * Privilege-escalation rule: you can only hand out what you hold yourself.
 * (An Admin holds everything, so Admins can grant anything.)
 */
const canGrant = (actorPermissions, permissionsToGrant) =>
  permissionsToGrant.every((p) => hasPermission(actorPermissions, p));

module.exports = {
  PERMISSION_GROUPS,
  PERMISSIONS,
  SYSTEM_ROLES,
  SYSTEM_ROLE_NAMES,
  isSystemRole,
  isReservedRoleName,
  isValidPermission,
  sanitizePermissions,
  hasPermission,
  hasAllPermissions,
  hasAnyPermission,
  canGrant,
};
