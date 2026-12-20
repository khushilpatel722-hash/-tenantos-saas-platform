const { contrastRatio, relativeLuminance } = require('../../utils/color');

test('black vs white = 21:1, white vs white = 1:1', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
});

test('luminance is 0 for black and 1 for white', () => {
  expect(relativeLuminance('#000000')).toBe(0);
  expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
});

test('contrast is symmetric', () => {
  expect(contrastRatio('#2563EB', '#FFFFFF')).toBeCloseTo(contrastRatio('#FFFFFF', '#2563EB'), 8);
});

test('the four demo brand colors are all readable against white (>= 4.5)', () => {
  for (const c of ['#2563EB', '#6D28D9', '#BE185D', '#475569']) {
    expect(contrastRatio(c, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  }
});
