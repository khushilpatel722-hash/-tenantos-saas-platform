/**
 * validators/accessValidators.js  (Week 3)
 * Invite user, update user, create/update role, feature flags, accept invitation.
 * Role EXISTENCE is checked in the controllers (it needs the tenant database).
 */
const { FEATURE_KEYS } = require('../utils/featureFlags');
const { isReservedRoleName, sanitizePermissions } = require('../utils/permissions');
const { isString, clean, checkName, checkEmail, checkStrongPassword } = require('./common');

const INVITE_TOKEN = /^[a-f0-9]{48}$/;

function validateInvite(body) {
  const errors = {};
  const nameError = checkName(body.name, 'Name');
  if (nameError) errors.name = nameError;
  const emailError = checkEmail(body.email);
  if (emailError) errors.email = emailError;
  const role = clean(body.role);
  if (!role) errors.role = 'Role is required.';
  else if (role.length > 40) errors.role = 'Role name is too long.';
  return { value: { name: clean(body.name), email: clean(body.email).toLowerCase(), role }, errors };
}

function validateUserUpdate(body) {
  const errors = {};
  const value = {};
  if (body.role !== undefined) {
    const role = clean(body.role);
    if (!role || role.length > 40) errors.role = 'Choose a valid role.';
    else value.role = role;
  }
  if (body.status !== undefined) {
    if (!['active', 'suspended'].includes(body.status)) errors.status = 'Status must be active or suspended.';
    else value.status = body.status;
  }
  if (Object.keys(value).length === 0 && Object.keys(errors).length === 0) errors.role = 'Nothing to update.';
  return { value, errors };
}

function validateRole(body, { isUpdate = false } = {}) {
  const errors = {};
  const value = {};
  if (!isUpdate) {
    const nameError = checkName(body.name, 'Role name', { min: 2, max: 40 });
    if (nameError) errors.name = nameError;
    else if (isReservedRoleName(body.name)) errors.name = 'Admin, Manager and Viewer are built-in role names.';
    else if (!/^[\p{L}\p{N} _-]+$/u.test(body.name.trim())) errors.name = 'Use letters, numbers, spaces, - and _ only.';
    value.name = clean(body.name);
  }
  const description = clean(body.description);
  if (description.length > 200) errors.description = 'Description must be at most 200 characters.';
  value.description = description;

  const { permissions, unknown } = sanitizePermissions(body.permissions);
  if (!Array.isArray(body.permissions)) errors.permissions = 'Permissions must be a list.';
  else if (unknown.length) errors.permissions = `Unknown permission: ${unknown.slice(0, 3).join(', ')}`;
  else if (permissions.length === 0) errors.permissions = 'Choose at least one permission.';
  value.permissions = permissions;
  return { value, errors };
}
const validateRoleUpdate = (body) => validateRole(body, { isUpdate: true });

function validateFeatureFlags(body) {
  const errors = {};
  const value = {};
  const flags = body && typeof body.flags === 'object' && body.flags !== null ? body.flags : null;
  if (!flags) return { value, errors: { flags: 'Send the flags to change.' } };
  Object.keys(flags).forEach((key) => {
    if (!FEATURE_KEYS.includes(key)) errors[key] = 'Unknown feature flag.';
    else if (typeof flags[key] !== 'boolean') errors[key] = 'Must be true or false.';
    else value[key] = flags[key];
  });
  if (Object.keys(value).length === 0 && Object.keys(errors).length === 0) errors.flags = 'Send at least one flag.';
  return { value, errors };
}

function validateAcceptInvite(body) {
  const errors = {};
  const token = isString(body.token) ? body.token.trim() : '';
  const password = isString(body.password) ? body.password : '';
  const confirmPassword = isString(body.confirmPassword) ? body.confirmPassword : '';
  if (!INVITE_TOKEN.test(token)) errors.token = 'This invitation link is not valid.';
  const strength = checkStrongPassword(password);
  if (strength) errors.password = strength;
  if (confirmPassword !== password) errors.confirmPassword = 'Passwords do not match.';
  return { value: { token, password }, errors };
}

function validateInviteLookup(body) {
  const token = isString(body.token) ? body.token.trim() : '';
  return { value: { token }, errors: INVITE_TOKEN.test(token) ? {} : { token: 'This invitation link is not valid.' } };
}

module.exports = {
  validateInvite,
  validateUserUpdate,
  validateRole,
  validateRoleUpdate,
  validateFeatureFlags,
  validateAcceptInvite,
  validateInviteLookup,
  INVITE_TOKEN,
};
