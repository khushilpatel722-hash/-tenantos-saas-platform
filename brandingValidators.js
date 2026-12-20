/**
 * validators/brandingValidators.js
 * Validation for PUT /api/settings/branding (Admin only).
 *
 *  primaryColor : #RRGGBB, readable against white (contrast >= 4.5)
 *  logoUrl      : empty, an https:// URL, or a small data:image URI
 *                 (png / jpeg / webp / svg). Never http://, javascript: or file:
 *  tagline      : optional, max 120 characters, control characters removed
 */
const { MIN_BRAND_CONTRAST } = require('../utils/constants');
const { HEX_COLOR, contrastRatio } = require('../utils/color');
const { isString } = require('./common');

const MAX_LOGO_URL = 500;
const MAX_LOGO_DATA_URI = 8000;
const DATA_IMAGE = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/;

function logoError(logoUrl) {
  if (!logoUrl) return null; // empty = no logo (monogram is shown)
  if (logoUrl.startsWith('data:')) {
    if (logoUrl.length > MAX_LOGO_DATA_URI) return `Embedded logo is too large (max ${MAX_LOGO_DATA_URI} characters). Use an https:// link instead.`;
    return DATA_IMAGE.test(logoUrl) ? null : 'Embedded logo must be a base64 png, jpeg, webp or svg image.';
  }
  if (logoUrl.length > MAX_LOGO_URL) return `Logo URL must be at most ${MAX_LOGO_URL} characters.`;
  let url;
  try {
    url = new URL(logoUrl);
  } catch {
    return 'Logo must be a valid https:// URL.';
  }
  if (url.protocol !== 'https:') return 'Logo URL must start with https://';
  if (url.username || url.password) return 'Logo URL must not contain credentials.';
  return null;
}

function validateBranding(body) {
  const errors = {};

  const primaryColor = isString(body.primaryColor) ? body.primaryColor.trim().toUpperCase() : '';
  const logoUrl = isString(body.logoUrl) ? body.logoUrl.trim() : '';
  // eslint-disable-next-line no-control-regex
  const tagline = isString(body.tagline) ? body.tagline.replace(/[\u0000-\u001F\u007F]/g, ' ').trim() : '';

  if (!primaryColor) errors.primaryColor = 'Primary color is required.';
  else if (!HEX_COLOR.test(primaryColor)) errors.primaryColor = 'Primary color must look like #2563EB.';
  else if (contrastRatio(primaryColor, '#FFFFFF') < MIN_BRAND_CONTRAST) {
    errors.primaryColor = 'This color is too light: white text on it would be hard to read. Choose a darker color.';
  }

  const logoProblem = logoError(logoUrl);
  if (logoProblem) errors.logoUrl = logoProblem;

  if (tagline.length > 120) errors.tagline = 'Tagline must be at most 120 characters.';

  return { value: { primaryColor, logoUrl, tagline }, errors };
}

module.exports = { validateBranding, logoError };
