/**
 * services/permissionService.js  (Week 3)
 * Turns a role NAME into the list of permissions it grants, using only the
 * models of the CURRENT tenant (built-in roles from code, custom roles from
 * tenant_<slug>.roles). Called on every protected request, so editing a role
 * takes effect immediately, with no need to log in again.
 */
const { SYSTEM_ROLES, SYSTEM_ROLE_NAMES, isSystemRole } = require('../utils/permissions');

async function findRole({ Role }, name) {
  if (typeof name !== 'string' || !name) return null;
  if (isSystemRole(name)) {
    const def = SYSTEM_ROLES[name];
    return { id: null, name, description: def.description, permissions: [...def.permissions], isSystem: true };
  }
  const custom = await Role.findOne({ nameKey: name.trim().toLowerCase() });
  if (!custom) return null;
  const json = custom.toJSON();
  return { id: json.id, name: json.name, description: json.description, permissions: json.permissions, isSystem: false };
}

/** Deny by default: unknown role -> no permissions. */
async function resolvePermissions(models, roleName) {
  const role = await findRole(models, roleName);
  return role ? role.permissions : [];
}

/** Built-in roles first, then custom roles A-Z. */
async function listRoles({ Role }) {
  const builtIn = SYSTEM_ROLE_NAMES.map((name) => ({
    id: null,
    name,
    description: SYSTEM_ROLES[name].description,
    permissions: [...SYSTEM_ROLES[name].permissions],
    isSystem: true,
  }));
  const custom = (await Role.find().sort({ name: 1 })).map((r) => r.toJSON());
  return [...builtIn, ...custom];
}

module.exports = { findRole, resolvePermissions, listRoles };
