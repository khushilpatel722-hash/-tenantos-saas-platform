/**
 * scripts/securityAudit.js - LIVE cross-tenant security audit (Week 2 mid-project review)
 * -------------------------------------------------------------
 *   1. npm run seed           (creates technova + blueorbit with different data)
 *   2. npm run dev            (API on http://localhost:5000)
 *   3. npm run audit          (this script)
 *
 * It logs in to Tenant A (technova), then deliberately ATTACKS Tenant B
 * (blueorbit) with Tenant A's credentials, using many techniques, and prints
 * PASS/FAIL for each. Exit code is 1 if any attack was NOT blocked.
 * It uses Node's http module so it can send a custom Host header like a browser
 * visiting technova.localhost / blueorbit.localhost would.
 *
 * Probe data it creates (marked "AUDIT PROBE") is deleted at the end.
 */
const http = require('http');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const API = new URL(process.env.AUDIT_API_URL || 'http://127.0.0.1:5000');
const A = { slug: 'technova', email: 'admin@technova.test', password: 'TechNova@2026' };
const B = { slug: 'blueorbit', email: 'admin@blueorbit.test', password: 'BlueOrbit@2026' };
const PORT_SUFFIX = process.env.AUDIT_HOST_PORT ? `:${process.env.AUDIT_HOST_PORT}` : '';

function call(method, path, { host, token, body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      { hostname: API.hostname, port: API.port, path, method, headers: { Host: host, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}), ...headers } },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(data); } catch { /* not json */ }
          resolve({ status: res.statusCode, json, raw: data });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

const hostOf = (slug) => `${slug}.localhost${PORT_SUFFIX}`;
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${detail ? `  -> ${detail}` : ''}`);
}
const code = (r) => r.json?.error?.code || '-';

async function login(t) {
  const r = await call('POST', '/api/auth/login', { host: hostOf(t.slug), body: { email: t.email, password: t.password } });
  if (r.status !== 200) throw new Error(`Login failed for ${t.slug} (${r.status}). Did you run "npm run seed"?`);
  return r.json.data.token;
}

async function main() {
  console.log('\n=== TenantOS cross-tenant security audit ===\n');
  const tokenA = await login(A);
  const tokenB = await login(B);
  console.log(`Logged in as ${A.email} (Tenant A) and ${B.email} (Tenant B)\n`);

  // Plant a secret in B so we can prove it never leaks.
  const probe = await call('POST', '/api/projects', { host: hostOf(B.slug), token: tokenB, body: { name: `AUDIT PROBE ${crypto.randomUUID().slice(0, 8)}`, description: 'secret of B' } });
  const probeId = probe.json.data.project.id;
  const probeName = probe.json.data.project.name;
  const leaks = (r) => r.raw.includes(probeName) || r.raw.includes(probeId);

  console.log('1) Tenant A token used on Tenant B host');
  for (const path of ['/api/projects', '/api/projects/' + probeId, '/api/dashboard/summary', '/api/auth/me', '/api/settings']) {
    const r = await call('GET', path, { host: hostOf(B.slug), token: tokenA });
    check(`GET ${path}`, r.status === 403 && code(r) === 'TENANT_MISMATCH' && !leaks(r), `${r.status} ${code(r)}`);
  }
  const w = await call('POST', '/api/projects', { host: hostOf(B.slug), token: tokenA, body: { name: 'AUDIT WRITE ATTEMPT' } });
  check('POST /api/projects (write into B)', w.status === 403, `${w.status} ${code(w)}`);
  const d = await call('DELETE', `/api/projects/${probeId}`, { host: hostOf(B.slug), token: tokenA });
  check('DELETE B project', d.status === 403, `${d.status} ${code(d)}`);
  const br = await call('PUT', '/api/settings/branding', { host: hostOf(B.slug), token: tokenA, body: { primaryColor: '#111111' } });
  check('PUT B branding', br.status === 403, `${br.status} ${code(br)}`);

  console.log('\n2) Header / host tricks');
  let r = await call('GET', '/api/projects', { host: 'localhost' + PORT_SUFFIX, token: tokenA, headers: { 'X-Tenant-Slug': B.slug } });
  check('A token + X-Tenant-Slug: blueorbit on localhost', r.status === 403 && !leaks(r), `${r.status} ${code(r)}`);
  r = await call('GET', '/api/projects', { host: hostOf(A.slug), token: tokenA, headers: { 'X-Tenant-Slug': B.slug, 'X-Forwarded-Host': hostOf(B.slug) } });
  check('Header cannot override A real subdomain (still returns A data only)', r.status === 200 && r.json.data.meta.tenant === A.slug && !leaks(r), `${r.status}`);
  for (const h of [`${A.slug}.${B.slug}.localhost${PORT_SUFFIX}`, `${B.slug}.localhost.evil.com`]) {
    r = await call('GET', '/api/projects', { host: h, token: tokenA });
    check(`Host ${h}`, [400, 403, 404].includes(r.status) && !leaks(r), `${r.status} ${code(r)}`);
  }

  console.log('\n3) Forged tokens on Tenant B');
  const [h, p, s] = tokenA.split('.');
  const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
  const forged = Buffer.from(JSON.stringify({ ...payload, tenantSlug: B.slug })).toString('base64url');
  const forgeries = {
    'tampered payload (slug changed to blueorbit)': `${h}.${forged}.${s}`,
    'alg:none token': `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${forged}.`,
    'signed with attacker secret': jwt.sign({ ...payload, tenantSlug: B.slug }, 'attacker-secret', { algorithm: 'HS256' }),
  };
  for (const [name, tok] of Object.entries(forgeries)) {
    r = await call('GET', '/api/projects', { host: hostOf(B.slug), token: tok });
    check(name, r.status === 401 && !leaks(r), `${r.status} ${code(r)}`);
  }

  console.log('\n4) Parameter injection and IDOR');
  r = await call('GET', `/api/projects?tenant=${B.slug}&database=tenant_${B.slug}`, { host: hostOf(A.slug), token: tokenA });
  check('query ?tenant= / ?database= ignored', r.status === 200 && r.json.data.meta.tenant === A.slug && !leaks(r), `${r.status}`);
  r = await call('GET', `/api/projects/${probeId}`, { host: hostOf(A.slug), token: tokenA });
  check("IDOR: B's project id requested on A", r.status === 404 && !leaks(r), `${r.status} ${code(r)}`);
  r = await call('DELETE', `/api/projects/${probeId}`, { host: hostOf(A.slug), token: tokenA });
  check("IDOR: delete B's project id on A", r.status === 404, `${r.status} ${code(r)}`);
  r = await call('POST', '/api/auth/login', { host: hostOf(A.slug), body: { email: { $ne: null }, password: { $ne: null } } });
  check('NoSQL injection in login', r.status === 400, `${r.status} ${code(r)}`);

  console.log('\n5) Replay after logout');
  const second = await login(A);
  await call('POST', '/api/auth/logout', { host: hostOf(A.slug), token: second });
  r = await call('GET', '/api/projects', { host: hostOf(A.slug), token: second });
  check('logged-out token rejected', r.status === 401, `${r.status} ${code(r)}`);

  console.log('\n6) Concurrency: 60 mixed requests, each must return only its own tenant');
  const jobs = Array.from({ length: 60 }, (_, i) => {
    const t = i % 2 ? B : A;
    return call('GET', '/api/projects', { host: hostOf(t.slug), token: t === A ? tokenA : tokenB }).then((res) => ({ t, res }));
  });
  const done = await Promise.all(jobs);
  const bad = done.filter(({ t, res }) => res.status !== 200 || res.json.data.meta.tenant !== t.slug || (t === A && leaks(res)));
  check('60/60 responses contain only their own tenant data', bad.length === 0, `${done.length - bad.length}/60 correct`);

  // cleanup
  await call('DELETE', `/api/projects/${probeId}`, { host: hostOf(B.slug), token: tokenB });

  const failed = results.filter((x) => !x.ok);
  console.log(`\n=== ${results.length - failed.length}/${results.length} attacks blocked ===`);
  if (failed.length) {
    console.log('FAILED:', failed.map((f) => f.name).join('; '));
    process.exitCode = 1;
  } else {
    console.log('RESULT: Tenant A credentials could NOT read or modify any data of Tenant B.\n');
  }
}

main().catch((e) => {
  console.error(`\nAudit could not run: ${e.message}\nIs the API running (npm run dev) and seeded (npm run seed)?`);
  process.exit(2);
});
