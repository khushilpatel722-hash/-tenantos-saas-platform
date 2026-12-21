/**
 * utils/featureFlags.js  (Week 3)
 * Feature flags a tenant admin can switch on and off for the whole organization.
 * Each flag really guards something (see requireFeature() in the routes).
 */
const FEATURE_FLAGS = {
  projects: { label: 'Projects module', description: 'Projects page and API.', default: true },
  customBranding: { label: 'Custom branding', description: 'Let admins change the logo, colour and tagline.', default: true },
  userInvitations: { label: 'User invitations', description: 'Let admins invite new team members.', default: true },
};
const FEATURE_KEYS = Object.keys(FEATURE_FLAGS);

/** Turns whatever is stored into a complete { flag: boolean } object. */
function resolveFlags(stored) {
  const source = stored && typeof stored.toObject === 'function' ? stored.toObject() : stored || {};
  return FEATURE_KEYS.reduce((acc, key) => {
    acc[key] = typeof source[key] === 'boolean' ? source[key] : FEATURE_FLAGS[key].default;
    return acc;
  }, {});
}

const featureCatalog = () => FEATURE_KEYS.map((key) => ({ key, ...FEATURE_FLAGS[key] }));

module.exports = { FEATURE_FLAGS, FEATURE_KEYS, resolveFlags, featureCatalog };
