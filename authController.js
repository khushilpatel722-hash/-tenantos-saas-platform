/**
 * controllers/authController.js
 * -------------------------------------------------------------
 *  POST  /api/auth/login     -> email + password -> JWT
 *  POST  /api/auth/logout    -> revoke the current JWT
 *  GET   /api/auth/me        -> current user + tenant
 *  PATCH /api/auth/me        -> update own name
 *  PATCH /api/auth/password  -> change own password (invalidates old tokens)
 *  POST  /api/auth/invite-info    -> (Week 3) who an invitation link is for
 *  POST  /api/auth/accept-invite  -> (Week 3) set a password, activate the account, log in
 *
 * All of these run after tenantResolution, so req.tenantModels.User
 * is ALREADY bound to the correct tenant database. A TechNova login
 * physically searches tenant_technova.users and nothing else.
 */
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { signAccessToken } = require('../utils/token');
const RevokedToken = require('../models/RevokedToken');
const { hashPassword, burnPasswordCheck } = require('../services/passwordService');
const { resolvePermissions } = require('../services/permissionService');
const { loadSettings } = require('../services/tenantSettingsService');
const { resolveFlags } = require('../utils/featureFlags');
const { hashToken } = require('../services/inviteService');

/** What the UI needs to show/hide things: the user's permissions and the tenant's feature flags. */
async function accessContext(req, user) {
  const [permissions, settings] = await Promise.all([
    resolvePermissions(req.tenantModels, user.role),
    loadSettings(req.tenantModels, req.tenant),
  ]);
  return { permissions, features: resolveFlags(settings.featureFlags) };
}

const publicTenant = (t) => ({
  id: t.id,
  name: t.name,
  slug: t.slug,
  domain: t.domain,
  status: t.status,
  plan: t.plan,
  createdAt: t.createdAt,
});

const invalidCredentials = () => new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validated;
  const { User } = req.tenantModels;

  // 1) find the user INSIDE this tenant's database
  const user = await User.findOne({ email }).select('+passwordHash');

  // 2) verify password (constant-ish time even when the user does not exist)
  const passwordOk = user ? await user.comparePassword(password) : await burnPasswordCheck(password);
  if (!user || !passwordOk) throw invalidCredentials();

  // 3) check user status (only after the password is proven correct)
  if (user.status === 'suspended') {
    throw new AppError('Your account has been suspended. Contact your administrator.', 403, 'USER_SUSPENDED');
  }
  if (user.status !== 'active') {
    throw new AppError('Your account is not active yet.', 403, 'USER_INACTIVE');
  }

  // 4) record last login
  user.lastLogin = new Date();
  await user.save({ validateModifiedOnly: true });

  // 5) JWT containing the VERIFIED tenant identity (from tenantResolution)
  const { token, expiresAt } = signAccessToken({ user, tenant: req.tenant });

  sendSuccess(res, {
    message: 'Login successful',
    data: {
      token,
      tokenType: 'Bearer',
      expiresAt,
      user: user.toJSON(),
      tenant: publicTenant(req.tenant),
      ...(await accessContext(req, user)),
    },
  });
});

const logout = asyncHandler(async (req, res) => {
  // Store the token id until it would have expired anyway (TTL index cleans up).
  await RevokedToken.updateOne(
    { jti: req.auth.jti },
    {
      $setOnInsert: {
        jti: req.auth.jti,
        tenantId: req.auth.tenantId,
        userId: req.auth.userId,
        expiresAt: req.auth.expiresAt,
      },
    },
    { upsert: true }
  );
  sendSuccess(res, { message: 'Logged out successfully' });
});

const me = asyncHandler(async (req, res) => {
  sendSuccess(res, {
    message: 'Current user',
    data: { user: req.user.toJSON(), tenant: publicTenant(req.tenant), ...(await accessContext(req, req.user)) },
  });
});

const updateMe = asyncHandler(async (req, res) => {
  req.user.name = req.validated.name;
  await req.user.save();
  sendSuccess(res, { message: 'Profile updated', data: { user: req.user.toJSON() } });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.validated;
  const { User } = req.tenantModels;

  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await user.comparePassword(currentPassword))) {
    throw new AppError('Current password is incorrect.', 400, 'INVALID_CURRENT_PASSWORD', {
      currentPassword: 'Current password is incorrect.',
    });
  }

  user.passwordHash = await hashPassword(newPassword);
  user.tokenVersion = (user.tokenVersion || 0) + 1; // every older JWT becomes invalid
  await user.save();

  // Give the current browser a fresh token so the user stays logged in.
  const { token, expiresAt } = signAccessToken({ user, tenant: req.tenant });
  sendSuccess(res, {
    message: 'Password changed. Other sessions have been signed out.',
    data: { token, tokenType: 'Bearer', expiresAt },
  });
});

const invalidInvite = () =>
  new AppError('This invitation link is invalid or has expired. Ask your administrator for a new one.', 400, 'INVITE_INVALID');

async function findInvitedUser(req, token) {
  const user = await req.tenantModels.User.findOne({
    inviteTokenHash: hashToken(token),
    status: 'invited',
    inviteExpiresAt: { $gt: new Date() },
  }).select('+inviteTokenHash +inviteExpiresAt +passwordHash');
  if (!user) throw invalidInvite();
  return user;
}

const inviteInfo = asyncHandler(async (req, res) => {
  const user = await findInvitedUser(req, req.validated.token);
  sendSuccess(res, {
    message: 'Invitation',
    data: { invite: { name: user.name, email: user.email, role: user.role, organization: req.tenant.name } },
  });
});

const acceptInvite = asyncHandler(async (req, res) => {
  const user = await findInvitedUser(req, req.validated.token);
  user.passwordHash = await hashPassword(req.validated.password);
  user.status = 'active';
  user.inviteTokenHash = undefined; // the link works exactly once
  user.inviteExpiresAt = undefined;
  user.lastLogin = new Date();
  await user.save();

  const { token, expiresAt } = signAccessToken({ user, tenant: req.tenant });
  sendSuccess(res, {
    message: 'Welcome! Your account is ready.',
    data: {
      token,
      tokenType: 'Bearer',
      expiresAt,
      user: user.toJSON(),
      tenant: publicTenant(req.tenant),
      ...(await accessContext(req, user)),
    },
  });
});

module.exports = { login, logout, me, updateMe, changePassword, inviteInfo, acceptInvite };
