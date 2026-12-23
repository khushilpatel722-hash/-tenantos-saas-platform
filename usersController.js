/**
 * controllers/usersController.js  (Week 3 - team management)
 *  GET    /api/users                    users:view
 *  POST   /api/users/invite             users:invite  (+ feature userInvitations)
 *  POST   /api/users/:id/invite         users:invite  (new link for a pending invite)
 *  PATCH  /api/users/:id                users:update  (role / suspend / reactivate)
 *  DELETE /api/users/:id                users:remove
 *
 * Safety rules enforced here:
 *  - the role must exist in THIS tenant (built-in or custom)
 *  - you can only assign roles whose permissions you hold yourself (no escalation)
 *  - you cannot change or remove yourself
 *  - the last active Admin can never be demoted, suspended or removed
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { canGrant } = require('../utils/permissions');
const { findRole } = require('../services/permissionService');
const { hashPassword } = require('../services/passwordService');
const { createInviteToken } = require('../services/inviteService');
const { ensurePermissions } = require('../middleware/permissionMiddleware');

function assertObjectId(id) {
  if (!mongoose.isValidObjectId(id) || String(id).length !== 24) throw new AppError('Invalid user id.', 400, 'INVALID_ID');
}

async function loadTarget(req) {
  assertObjectId(req.params.id);
  const user = await req.tenantModels.User.findById(req.params.id);
  if (!user) throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  return user;
}

/** The role must exist and the actor must be allowed to hand it out. */
async function assertAssignable(req, roleName) {
  const role = await findRole(req.tenantModels, roleName);
  if (!role) throw new AppError('That role does not exist.', 422, 'ROLE_NOT_FOUND', { role: 'That role does not exist.' });
  const actorPermissions = await ensurePermissions(req);
  if (!canGrant(actorPermissions, role.permissions)) {
    throw new AppError('You cannot assign a role with more permissions than you have.', 403, 'ROLE_ESCALATION', {
      role: 'This role has permissions you do not hold.',
    });
  }
  return role;
}

async function assertNotLastAdmin(User, target) {
  if (target.role === 'Admin' && target.status === 'active') {
    const admins = await User.countDocuments({ role: 'Admin', status: 'active' });
    if (admins <= 1) throw new AppError('The organization must keep at least one active Admin.', 409, 'LAST_ADMIN');
  }
}

const listUsers = asyncHandler(async (req, res) => {
  const users = await req.tenantModels.User.find().sort({ createdAt: 1 }).limit(500);
  sendSuccess(res, { message: 'Team members', data: { users: users.map((u) => u.toJSON()), total: users.length } });
});

async function issueInvite(user) {
  const { token, tokenHash, expiresAt } = createInviteToken();
  user.inviteTokenHash = tokenHash;
  user.inviteExpiresAt = expiresAt;
  await user.save();
  return { token, expiresAt };
}

const inviteUser = asyncHandler(async (req, res) => {
  const { User } = req.tenantModels;
  const { name, email, role } = req.validated;
  await assertAssignable(req, role);

  if (await User.exists({ email })) {
    throw new AppError('A user with this email already exists in your organization.', 409, 'EMAIL_TAKEN', {
      email: 'This email is already in your organization.',
    });
  }

  // Random, unusable password until the person accepts the invitation.
  const user = new User({
    name,
    email,
    role,
    status: 'invited',
    invitedByName: req.user.name,
    passwordHash: await hashPassword(crypto.randomBytes(24).toString('hex')),
  });
  const { token, expiresAt } = await issueInvite(user);

  sendSuccess(res, {
    statusCode: 201,
    message: 'Invitation created. Share the link with the new member.',
    data: { user: user.toJSON(), invite: { token, path: `/accept-invite?token=${token}`, expiresAt } },
  });
});

const reissueInvite = asyncHandler(async (req, res) => {
  const user = await loadTarget(req);
  if (user.status !== 'invited') throw new AppError('This member has already accepted the invitation.', 409, 'NOT_INVITED');
  await assertAssignable(req, user.role);
  const { token, expiresAt } = await issueInvite(user);
  sendSuccess(res, {
    message: 'New invitation link created.',
    data: { user: user.toJSON(), invite: { token, path: `/accept-invite?token=${token}`, expiresAt } },
  });
});

const updateUser = asyncHandler(async (req, res) => {
  const { User } = req.tenantModels;
  const target = await loadTarget(req);
  const { role, status } = req.validated;

  if (String(target._id) === req.auth.userId) {
    throw new AppError('You cannot change your own role or status.', 409, 'SELF_CHANGE');
  }
  // The actor must also be allowed to manage what the target currently holds.
  await assertAssignable(req, target.role);

  const demoting = role !== undefined && role !== target.role;
  const suspending = status === 'suspended' && target.status === 'active';
  if (demoting || suspending) await assertNotLastAdmin(User, target);

  if (role !== undefined) {
    await assertAssignable(req, role);
    target.role = role;
  }
  if (status !== undefined) {
    if (target.status === 'invited') throw new AppError('An invited member cannot be suspended. Remove the invitation instead.', 409, 'STILL_INVITED');
    target.status = status;
  }
  await target.save();
  sendSuccess(res, { message: 'Member updated', data: { user: target.toJSON() } });
});

const removeUser = asyncHandler(async (req, res) => {
  const { User } = req.tenantModels;
  const target = await loadTarget(req);
  if (String(target._id) === req.auth.userId) throw new AppError('You cannot remove yourself.', 409, 'SELF_CHANGE');
  await assertAssignable(req, target.role);
  await assertNotLastAdmin(User, target);
  await target.deleteOne();
  sendSuccess(res, { message: 'Member removed' });
});

module.exports = { listUsers, inviteUser, reissueInvite, updateUser, removeUser };
