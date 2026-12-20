/**
 * utils/constants.js
 * Shared constants so the same rules are used everywhere
 * (models, validators, middleware, tests).
 */

// 3-32 chars, lowercase letters/numbers/hyphens, cannot start or end with a hyphen.
const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;

// Pragmatic email check (RFC 5322 is far more complex; this blocks obvious junk).
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Subdomains that can never belong to a customer organization.
const RESERVED_SLUGS = new Set([
  'www', 'api', 'app', 'admin', 'administrator', 'master', 'root', 'system',
  'localhost', 'mail', 'email', 'smtp', 'support', 'help', 'status', 'docs',
  'blog', 'static', 'assets', 'cdn', 'dashboard', 'billing', 'auth', 'login',
  'register', 'signup', 'tenantos', 'platform', 'superadmin', 'internal',
]);

const TENANT_STATUSES = ['active', 'suspended', 'pending'];
const TENANT_PLANS = ['free', 'starter', 'professional', 'enterprise'];

// Week 1 tenant roles. "Custom roles" arrive with advanced RBAC in a later phase.
const USER_ROLES = ['Admin', 'Manager', 'Viewer'];
const USER_STATUSES = ['active', 'invited', 'suspended'];

const PLATFORM_ADMIN_ROLES = ['SuperAdmin', 'PlatformSupport'];

// Week 2: tenant projects + branding
const PROJECT_STATUSES = ['planning', 'active', 'completed'];
const DEFAULT_PRIMARY_COLOR = '#2563EB';
const MIN_BRAND_CONTRAST = 4.5; // WCAG AA contrast of the primary color against white text/background

module.exports = {
  SLUG_REGEX,
  EMAIL_REGEX,
  RESERVED_SLUGS,
  TENANT_STATUSES,
  TENANT_PLANS,
  USER_ROLES,
  USER_STATUSES,
  PLATFORM_ADMIN_ROLES,
  PROJECT_STATUSES,
  DEFAULT_PRIMARY_COLOR,
  MIN_BRAND_CONTRAST,
};
