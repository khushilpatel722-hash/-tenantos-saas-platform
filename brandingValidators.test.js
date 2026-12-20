const { validateBranding } = require('../../validators/brandingValidators');
const { validateProject } = require('../../validators/projectValidators');

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

describe('validateBranding', () => {
  test('accepts a good color, https logo and tagline (and uppercases the color)', () => {
    const { value, errors } = validateBranding({ primaryColor: '#6d28d9', logoUrl: 'https://cdn.example.com/logo.png', tagline: 'Hello' });
    expect(errors).toEqual({});
    expect(value).toEqual({ primaryColor: '#6D28D9', logoUrl: 'https://cdn.example.com/logo.png', tagline: 'Hello' });
  });

  test('accepts an embedded data:image logo and an empty logo', () => {
    expect(validateBranding({ primaryColor: '#2563EB', logoUrl: PNG }).errors).toEqual({});
    expect(validateBranding({ primaryColor: '#2563EB', logoUrl: '' }).errors).toEqual({});
  });

  test.each(['red', '#FFF', '#GGGGGG', '2563EB', 'javascript:alert(1)', 42, null, undefined])('rejects invalid color %p', (c) => {
    expect(validateBranding({ primaryColor: c }).errors.primaryColor).toBeDefined();
  });

  test('rejects colors that are too light for white text', () => {
    expect(validateBranding({ primaryColor: '#FFFF00' }).errors.primaryColor).toMatch(/too light/);
    expect(validateBranding({ primaryColor: '#FFFFFF' }).errors.primaryColor).toMatch(/too light/);
  });

  test.each([
    'http://example.com/logo.png',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'ftp://x.com/a.png',
    'not a url',
    'https://user:pass@example.com/a.png',
    'data:text/html;base64,PHNjcmlwdD4=',
    'data:image/svg+xml;utf8,<svg onload=alert(1)>',
  ])('rejects dangerous or invalid logo %p', (logo) => {
    expect(validateBranding({ primaryColor: '#2563EB', logoUrl: logo }).errors.logoUrl).toBeDefined();
  });

  test('rejects an oversized embedded logo and a too-long tagline', () => {
    const huge = `data:image/png;base64,${'A'.repeat(9000)}`;
    expect(validateBranding({ primaryColor: '#2563EB', logoUrl: huge }).errors.logoUrl).toMatch(/too large/);
    expect(validateBranding({ primaryColor: '#2563EB', tagline: 'x'.repeat(121) }).errors.tagline).toBeDefined();
  });

  test('strips control characters from the tagline and ignores unknown fields', () => {
    const { value } = validateBranding({ primaryColor: '#2563EB', tagline: 'a\u0000b\nc', tenantId: 'evil', databaseName: 'x' });
    expect(value.tagline).toBe('a b c');
    expect(Object.keys(value).sort()).toEqual(['logoUrl', 'primaryColor', 'tagline']);
  });
});

describe('validateProject', () => {
  test('accepts a valid project and defaults the status', () => {
    const { value, errors } = validateProject({ name: '  New Site ', description: 'd' });
    expect(errors).toEqual({});
    expect(value).toEqual({ name: 'New Site', description: 'd', status: 'planning' });
  });

  test('rejects bad name and status; whitelists fields', () => {
    const r = validateProject({ name: 'x', status: 'hacked', tenantId: 'abc', createdBy: 'me' });
    expect(r.errors.name).toBeDefined();
    expect(r.errors.status).toBeDefined();
    expect(Object.keys(r.value).sort()).toEqual(['description', 'name', 'status']);
  });
});
