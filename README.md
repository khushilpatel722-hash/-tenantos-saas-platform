# TenantOS — Multi-Tenant SaaS (Weeks 1–2)

A React + Express + MongoDB implementation focused on tenant resolution, tenant-specific branding,
tenant database connections, JWT authentication, and cross-tenant isolation.

## Architecture

- **Master database (`tenantos_master`)**: tenant registry, subdomains, database names, branding and status.
- **Tenant databases**: each tenant gets a separate MongoDB database in the same MongoDB deployment.
- **Backend**: Express, Mongoose, JWT, bcrypt, Zod validation, Helmet and rate limiting.
- **Frontend**: React + Vite, React Router, Axios and a tenant branding context.

The master registry stores a database name, not a user-supplied connection string. All tenant database
connections use the server-side `MONGODB_URI`. This is safer than allowing registration data to specify
arbitrary MongoDB connection strings.

## Requirements

- Node.js 20+
- MongoDB 6+ (local or managed)
- npm

## Setup

### 1. Configure backend

```bash
cd backend
cp .env.example .env
```

Set `MONGODB_URI`, `JWT_SECRET`, and `FRONTEND_ORIGIN`. Use a long random JWT secret.
Never commit `.env`.

```bash
npm install
npm run dev
```

The API starts at `http://localhost:5000`. Health check: `GET /health`.

### 2. Configure frontend

In another terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open `http://tenant-a.localhost:5173`. Modern browsers generally resolve `*.localhost` to loopback.
If your browser or network does not, add a hosts-file entry for `tenant-a.localhost` pointing to
`127.0.0.1`, or use a local wildcard DNS tool.

### 3. Register the first tenant

Open `http://tenant-a.localhost:5173/register` and create a company. The registration API creates
a master tenant record, provisions its database, and creates the first company admin.

Then log in at `http://tenant-a.localhost:5173/login`.

### 4. Create another tenant

Open `http://tenant-b.localhost:5173/register` and register a second company. Each tenant has a
separate database and separate branding.

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Server health |
| POST | `/api/public/register` | Register/provision a tenant |
| GET | `/api/public/branding` | Public tenant branding |
| POST | `/api/auth/login` | Tenant-scoped login |
| GET | `/api/auth/me` | Current authenticated user |
| GET | `/api/employees` | List employees in current tenant |
| POST | `/api/employees` | Create employee in current tenant |

All tenant APIs require a valid tenant subdomain and JWT. The JWT tenant ID and subdomain must match
the tenant resolved from the request host.

## Tenant isolation model

1. `resolveTenant` derives the tenant key from the HTTP Host header.
2. It looks up the matching active tenant in the master database.
3. The backend opens/reuses a Mongoose connection to the registered database name.
4. Login creates a JWT containing the tenant ID and subdomain.
5. `requireAuth` checks that token tenant claims match the tenant resolved for this request.
6. Tenant models are compiled on the resolved tenant connection, not the master connection.

Do not add a request header such as `X-Tenant-ID` as an authorization source. A frontend-supplied
tenant ID is not trusted.

## Security notes / production hardening

- Configure HTTPS and a strict `FRONTEND_ORIGIN` in production.
- Use a managed MongoDB deployment with network restrictions and least-privilege credentials.
- Add email verification, password reset, refresh-token rotation, audit logging and account lockout
  before production use.
- Add tenant provisioning quotas and cleanup/rollback for failed provisioning.
- For production subdomains, configure wildcard DNS and TLS certificates.
- This starter uses a single MongoDB URI and per-tenant database names. For separate MongoDB clusters,
  implement a vetted secret-manager-backed connection resolver; do not store plaintext credentials
  in ordinary tenant documents.
- The demo registration flow is suitable for local development. Add CAPTCHA/email verification and
  an invitation/approval policy before exposing it publicly.

## Testing

```bash
cd backend
npm test
```

The isolation test uses an in-memory fake tenant context to verify the authorization guard rejects
a JWT whose tenant claims do not match the resolved tenant. For a full integration test, configure
a disposable MongoDB test instance and exercise two actual tenant databases.

## GitHub

```bash
git init
git add .
git commit -m "Build TenantOS tenant resolution and isolation foundation"
git branch -M main
git remote add origin YOUR_REPOSITORY_URL
git push -u origin main
```

Commit `.env.example`, never `.env`.
# TenantOS: Week 2 Overview

## Goal
Make sure one tenant can never read another tenant's data, and let each tenant
have its own branding using the same React codebase.

## What was added

### 1. Data segregation and connection pooling
- One cached Mongoose connection per tenant (`tenant_<slug>` database)
- Pool size limit, least-recently-used eviction and idle cleanup
- Isolation guards check each connection is bound to the right database
- Tenant JWTs are tied to their tenant: a Tenant A token on Tenant B's host
  returns `403 TENANT_MISMATCH` before any database query
- Pool metrics (opened, reused, evicted, closed idle) shown at `/api/health`

### 2. Dynamic theming
- Each tenant stores its primary colour, logo and tagline in its own database
- Public `GET /api/branding` and Admin-only `PUT /api/settings/branding`
- React `BrandingProvider` fetches the brand and sets CSS variables,
  favicon and page title
- Colours must be readable against white (contrast of at least 4.5:1)
- Settings page with a live preview
- Same build, different look:
  `technova.localhost` (blue), `blueorbit.localhost` (purple),
  `pixelcraft.localhost` (pink)

### 3. Mid-project security audit
- `npm run audit` logs in as Tenant A and tries to attack Tenant B:
  wrong host, forged and tampered tokens, header and host tricks,
  parameter injection, IDOR, NoSQL injection, replay after logout,
  60 concurrent mixed requests
- Same checks exist as Jest integration tests

### 4. Sample tenant data
- Projects API and page, stored separately in each tenant's database

## Tech
React, Vite, styled-components, Node, Express, MongoDB, Mongoose, JWT, bcrypt, Jest

## Run it
npm run install:all
npm run seed:reset
npm run dev
npm run audit --prefix server

Open technova.localhost:5173 and blueorbit.localhost:5173.
Admin login: admin@technova.test / TechNova@2026

## Docs
- docs/data-segregation.md
- docs/theming.md
- docs/security-audit.md

## Test status
- Unit tests: 121 passed
- Integration tests and live audit: *(add your result here after running them)*
  
- # TenantOS: Multi-Tenant B2B SaaS Architecture

TenantOS is a multi-tenant business-to-business SaaS platform. One React app and one Express API serve many customer organizations (tenants). Each tenant gets its own subdomain, its own MongoDB database, its own brand, its own roles and its own metered bill.

Built as the internship project at Infotact Solutions (Web Development).

## Features

- **Tenant isolation:** the tenant is resolved from the hostname, and every tenant has a separate database (`tenant_<slug>`). Two isolation guards and a tenant id inside the JWT stop cross-tenant access.
- **White-label theming:** colour, logo and tagline are stored per tenant and applied as CSS variables, so the same build looks different for each organization.
- **RBAC:** 16 granular permissions, built-in Admin, Manager and Viewer roles, custom roles, invitations and per-tenant feature flags. Permissions are checked on the server on every request.
- **Permission-aware UI:** the sidebar and routes show only what the signed-in user is allowed to open.
- **Metered billing:** API usage is counted per tenant and hour, and a node-cron job reports it to Stripe Billing Meters. Four safeguards guard against double billing.
- **Security:** bcrypt passwords, JWT with logout revocation, rate limiting, signed Stripe webhooks.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, React Router, styled-components, Axios |
| Backend | Node.js 20+, Express, Mongoose |
| Database | MongoDB (master database plus one database per tenant) |
| Auth | JWT, bcrypt |
| Billing | Stripe, node-cron |
| Tests | Jest and Supertest (server), Vitest and Testing Library (client) |

## Project timeline

| Week | Focus |
| --- | --- |
| 1 | Tenant resolution, master database, registration, login, base UI |
| 2 | Connection pooling, data segregation, dynamic theming, security audit |
| 3 | RBAC engine, role management UI, invitations, feature flags |
| 4 | Stripe metered billing, usage sync cron job, finished dashboard, final review |

## Quick start (Windows PowerShell)

```powershell
npm run install:all
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
npm run seed
npm run dev
```

Set `JWT_SECRET` (at least 32 characters) in `server\.env` first. Then open `http://technova.localhost:5173`.

## Tests

```powershell
npm test              # server unit tests
npm run test:client   # client tests
```

Database-backed integration tests need a running MongoDB and skip automatically without it.

## Documentation

See the `docs` folder: architecture, authentication, data segregation, database design, RBAC, theming, billing, security audit, testing and the final review.
