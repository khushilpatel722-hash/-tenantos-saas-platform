/**
 * utils/color.js
 * Small color helpers used to validate tenant brand colors.
 * A tenant may pick ANY #RRGGBB color, but it must be dark enough to be
 * readable against white (WCAG AA, contrast >= 4.5). Otherwise buttons and
 * links in the tenant's theme would be unreadable.
 */
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function hexToRgb(hex) {
  const value = hex.replace('#', '');
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

/** WCAG relative luminance, 0 (black) .. 1 (white). */
function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const channel = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two hex colors, 1 .. 21. */
function contrastRatio(hexA, hexB) {
  const a = relativeLuminance(hexA);
  const b = relativeLuminance(hexB);
  const [light, dark] = a >= b ? [a, b] : [b, a];
  return (light + 0.05) / (dark + 0.05);
}

module.exports = { HEX_COLOR, hexToRgb, relativeLuminance, contrastRatio };
