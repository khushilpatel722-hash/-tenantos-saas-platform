/**
 * controllers/rolesController.js  (Week 3 - role management)
 *  GET    /api/roles        roles:view   built-in + custom roles, with member counts, and the permission catalog
 *  POST   /api/roles        roles:manage create a custom role
 *  PUT    /api/roles/:id    roles:manage change description and permissions of a custom role
 *  DELETE /api/roles/:id    roles:manage delete a custom role (only when nobody has it)
 * Built-in roles can be read but never changed.
 */
const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { PERMISSION_GROUPS, canGrant } = require('../utils/permissions');
const { listRoles } = require('../services/permissionService');
const { ensurePermissions } = require('../middleware/permissionMiddleware');

function assertObjectId(id) {
  if (!mongoose.isValidObjectId(id) || String(id).length !== 24) throw new AppError('Invalid role id.', 400, 'INVALID_ID');
}

async function assertCanGrant(req, permissions) {
  const mine = await ensurePermissions(req);
  if (!canGrant(mine, permissions)) {
    throw new AppError('You cannot give a role permissions that you do not have yourself.', 403, 'ROLE_ESCALATION', {
      permissions: 'Includes permissions you do not hold.',
    });
  }
}

const list = asyncHandler(async (req, res) => {
  const { User } = req.tenantModels;
  const [roles, counts] = await Promise.all([
    listRoles(req.tenantModels),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
  ]);
  const byRole = Object.fromEntries(counts.map((c) => [c._id, c.count]));
  sendSuccess(res, {
    message: 'Roles',
    data: {
      roles: roles.map((r) => ({ ...r, memberCount: byRole[r.name] || 0 })),
      permissionGroups: PERMISSION_GROUPS,
    },
  });
});

const create = asyncHandler(async (req, res) => {
  const { Role } = req.tenantModels;
  await assertCanGrant(req, req.validated.permissions);
  if (await Role.exists({ nameKey: req.validated.name.toLowerCase() })) {
    throw new AppError('A role with this name already exists.', 409, 'ROLE_EXISTS', { name: 'This name is already used.' });
  }
  const role = await Role.create({ ...req.validated, createdByName: req.user.name });
  sendSuccess(res, { statusCode: 201, message: 'Role created', data: { role: { ...role.toJSON(), memberCount: 0 } } });
});

const update = asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const role = await req.tenantModels.Role.findById(req.params.id);
  if (!role) throw new AppError('Role not found.', 404, 'ROLE_NOT_FOUND');
  await assertCanGrant(req, req.validated.permissions);
  // The actor must also hold what the role already grants, so they cannot rewrite a stronger role.
  await assertCanGrant(req, role.permissions);
  role.description = req.validated.description;
  role.permissions = req.validated.permissions;
  await role.save();
  sendSuccess(res, { message: 'Role updated', data: { role: role.toJSON() } });
});

const remove = asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const { Role, User } = req.tenantModels;
  const role = await Role.findById(req.params.id);
  if (!role) throw new AppError('Role not found.', 404, 'ROLE_NOT_FOUND');
  await assertCanGrant(req, role.permissions);
  const members = await User.countDocuments({ role: role.name });
  if (members > 0) {
    throw new AppError(`${members} member${members === 1 ? ' has' : 's have'} this role. Move them to another role first.`, 409, 'ROLE_IN_USE');
  }
  await role.deleteOne();
  sendSuccess(res, { message: 'Role deleted' });
});

module.exports = { list, create, update, remove };
