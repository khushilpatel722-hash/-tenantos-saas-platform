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
  
# Week 3: RBAC, Role Management and Feature Flags

Week 3 adds access control to TenantOS. What each person in a tenant may see and do is decided by permissions, and the server checks them on every request.

## Highlights

- 14 granular permissions, written as `resource:action`, in five groups
- Three built-in roles: Admin, Manager and Viewer
- Custom roles per tenant, created by tenant admins
- Express middleware that guards every protected route
- Invitations: an admin invites a person with a role, and the person sets a password from a link
- Three per-tenant feature flags: `projects`, `customBranding`, `userInvitations`
- Team and Roles pages, plus an interface that hides actions the user may not take

## Permissions

| Group | Permissions |
| --- | --- |
| Dashboard | `dashboard:view` |
| Projects | `projects:view`, `projects:create`, `projects:delete` |
| Team members | `users:view`, `users:invite`, `users:update`, `users:remove` |
| Roles | `roles:view`, `roles:manage` |
| Organization settings | `settings:view`, `settings:update`, `branding:update`, `features:manage` |

## Built-in roles

| Role | Permissions | What it can do |
| --- | --- | --- |
| Admin | 14 of 14 | Everything in the organization |
| Manager | 6 of 14 | View dashboard, projects, team, roles and settings, and create projects |
| Viewer | 3 of 14 | Read the dashboard, projects and settings |

The three built-in roles cannot be edited or deleted, and their names are reserved.

## How it works

1. The request reaches the tenant's host and the tenant is resolved (Weeks 1 and 2).
2. The token is verified and its tenant id must match the host.
3. The user's role is loaded from the tenant's own database, so a role change applies at once.
4. The route's required permission is checked. If it is missing, the API returns 403.
5. A user can grant only the permissions they hold themselves, which prevents privilege escalation.

## API added or changed

| Route | Permission needed | Purpose |
| --- | --- | --- |
| `GET /api/roles` | `roles:view` (or invite and update permissions) | List roles |
| `POST /api/roles`, `PUT /api/roles/:id`, `DELETE /api/roles/:id` | `roles:manage` | Manage custom roles |
| `POST /api/users/invite` | `users:invite` and the `userInvitations` flag | Invite a member |
| `PATCH /api/users/:id` | `users:update` | Change role or status |
| `DELETE /api/users/:id` | `users:remove` | Remove a member |
| `POST /api/auth/invite-info`, `POST /api/auth/accept-invite` | Public | Open an invitation and set a password |
| `GET /api/features`, `PUT /api/features` | `features:manage` | Read and toggle feature flags |

## Frontend

- **Team page:** list members, invite, change a member's role or status, remove a member.
- **Roles page:** create, edit and delete custom roles by ticking permissions from a grouped list.
- **Accept invite page:** the invited person sets a password and joins.
- Buttons and sections the user may not use are not shown.

## Security notes

- Permissions are never trusted from the client or stored in the token.
- Role data lives inside each tenant's own database, so one organization never sees another's roles.
- Built-in role names are reserved, and unknown permission names are rejected.

## Testing

```powershell
cd server
npm test
```

At the end of Week 3, 164 server unit tests passed. 58 database-backed tests, including the RBAC integration tests, are written but skipped when no MongoDB is running. They need MongoDB at `mongodb://127.0.0.1:27017` and have not been run yet.

## Known limitations

- Invitations create a link, but no email is sent.
- Feature flags apply to a whole organization, not to a single role or user.

See `docs/rbac.md` for the full description.
