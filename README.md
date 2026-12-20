# TenantOS – Multi-Tenant B2B SaaS Platform

TenantOS is a multi-tenant B2B SaaS platform built with the MERN stack.
One Express API and one React app serve **many organizations**. Each organization (tenant) gets:

- its own workspace URL: `technova.tenantos.com` (locally `technova.localhost:5173`)
- **its own MongoDB database**: `tenant_technova`
- its own users, settings and administrators
- JWT access tokens that **only work in its own workspace**

> Internship project – Infotact Solutions, Web Development. This repository contains **Week 1**:
> Phase 1 (project setup & architecture) and Phase 2 (multi-tenant architecture & authentication).

---

## Table of contents

1. [Features in Week 1](#features-in-week-1)
2. [Tech stack](#tech-stack)
3. [Architecture in 60 seconds](#architecture-in-60-seconds)
4. [Folder structure](#folder-structure)
5. [Setup on Windows (PowerShell)](#setup-on-windows-powershell)
6. [Demo accounts (development only)](#demo-accounts-development-only)
7. [Using the app](#using-the-app)
8. [API overview](#api-overview)
9. [Testing](#testing)
10. [Push to GitHub](#push-to-github)
11. [Troubleshooting](#troubleshooting)
12. [What is planned for later phases](#what-is-planned-for-later-phases)

Detailed documentation lives in [`docs/`](docs):
[architecture](docs/architecture.md) · [database design](docs/database-design.md) ·
[authentication](docs/authentication.md) · [API](docs/api-documentation.md) · [testing](docs/testing.md)

---

## Features in Week 1

**Phase 1 – Setup & architecture**
- React (Vite) frontend and Express backend configured separately
- Master MongoDB database `tenantos_master` (Tenant, PlatformAdmin, PlatformSettings models)
- Reusable tenant **connection manager** with caching, pooling, LRU limit, idle cleanup and graceful shutdown
- Environment configuration with validation (server refuses to start with an unsafe JWT secret)
- Centralized error handling, consistent JSON responses, request IDs, request logging, CORS, Helmet
- `GET /api/health` health check

**Phase 2 – Multi-tenancy & authentication**
- Organization registration that creates the tenant record, a separate database and the first Admin
- Safe registration: duplicate slugs and double submissions rejected; partial failures rolled back
- `tenantResolution` middleware: hostname → slug → master registry → tenant database
- Development-only tenant selector header for when subdomains are not available
- bcrypt password hashing, JWT login, logout (token revocation), `/me`, protected routes
- **Tenant mismatch protection**: a TechNova token gets `403` on BlueOrbit
- React UI: landing, login, registration, forgot password (UI), 403, 404, dashboard, profile, settings
- Seed script with three demo tenants plus one suspended tenant
- 86 unit tests + 27 integration tests (Jest + Supertest)

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, React Router 6, styled-components 6, Axios, Context API |
| Backend | Node.js 18+, Express 4, REST |
| Database | MongoDB 6/7, Mongoose 8 (master DB + database-per-tenant) |
| Auth | JSON Web Tokens (`jsonwebtoken`), bcrypt (`bcryptjs`), Express middleware |
| Security | Helmet, CORS allow-list, express-rate-limit, input validation, NoSQL-injection guard |
| Testing | Jest, Supertest, Postman |

> **Why `bcryptjs`?** It is the bcrypt algorithm written in pure JavaScript. The native `bcrypt`
> package needs C++ build tools on Windows; `bcryptjs` installs everywhere and produces identical hashes.

## Architecture in 60 seconds

```
Browser: technova.localhost:5173
   │  GET /api/auth/me   (Host: technova.localhost:5173, Authorization: Bearer <JWT>)
   ▼
Vite dev proxy (keeps the Host header)  ──►  Express API :5000
                                              │
                                              ├─ tenantResolution
                                              │    hostname → "technova"
                                              │    tenantos_master.tenants → { status: active, databaseName: tenant_technova }
                                              │    connection manager → pooled connection to tenant_technova
                                              │
                                              ├─ authenticate
                                              │    verify JWT → token.tenantId must equal resolved tenant id → else 403
                                              │
                                              └─ controller → tenant_technova.users
MongoDB
 ├─ tenantos_master     tenants, platformadmins, platformsettings, revokedtokens
 ├─ tenant_technova     users, tenantsettings
 ├─ tenant_blueorbit    users, tenantsettings
 └─ tenant_pixelcraft   users, tenantsettings
```

The browser **never** sends a database name or tenant id. The server derives the tenant from the hostname,
reads the database name from the master registry, and checks that the token belongs to that tenant.

## Folder structure

```
tenantos-saas-platform/
├── client/                         React + Vite frontend
│   ├── public/favicon.svg
│   ├── index.html
│   ├── vite.config.js              dev server + /api proxy (keeps tenant Host header)
│   ├── .env.example
│   └── src/
│       ├── assets/
│       ├── components/
│       │   ├── ui/                 Button, FormField/Input, Card, Badge, Alert, StatCard, Avatar, Logo …
│       │   ├── layout/             Navbar, Footer, Sidebar, Topbar
│       │   └── common/             ApiStatus, DevTenantBanner, PasswordStrength, ArchitectureDiagram …
│       ├── context/                TenantContext, AuthContext
│       ├── hooks/                  useAuth, useTenant, useAsync, useDocumentTitle
│       ├── layouts/                PublicLayout, AuthLayout, DashboardLayout
│       ├── pages/
│       │   ├── public/             Landing, Login, Register, ForgotPassword, Unauthorized, NotFound
│       │   └── app/                Dashboard, Profile, Settings
│       ├── routes/                 AppRoutes, ProtectedRoute
│       ├── services/               api (Axios), authService, tenantService
│       ├── styles/                 theme, GlobalStyle
│       ├── utils/                  tenant detection, token storage, validation, formatting
│       ├── App.jsx
│       └── main.jsx
├── server/                         Express backend
│   ├── config/                     env (validated), database (master), cors
│   ├── controllers/                health, tenant, auth, dashboard, settings
│   ├── middleware/                 tenantResolution, authMiddleware, errorHandler, validate,
│   │                               rateLimiters, requestId, requestLogger, sanitizeRequest, notFound
│   ├── models/                     Tenant, PlatformAdmin, PlatformSettings, RevokedToken  (master DB)
│   │   └── tenant/                 userSchema, tenantSettingsSchema, getTenantModels()     (tenant DBs)
│   ├── routes/                     /api/health, /tenants, /auth, /dashboard, /settings
│   ├── services/                   tenantConnectionManager, tenantRegistrationService, passwordService
│   ├── utils/                      AppError, asyncHandler, apiResponse, logger, token, tenantHost, constants
│   ├── validators/                 registration, login, profile, password, settings
│   ├── scripts/                    seed.js, setTenantStatus.js
│   ├── tests/                      unit/ (no DB needed) + integration/ (real MongoDB)
│   ├── app.js                      builds the Express app (used by tests)
│   ├── server.js                   connects DB, starts HTTP server, graceful shutdown
│   └── .env.example
├── docs/                           architecture, database design, authentication, API, testing
├── postman/                        Postman collection + environment
├── .gitignore
├── package.json                    root helper scripts (run both apps together)
└── README.md
```

## Setup on Windows (PowerShell)

### 0. Prerequisites

| Tool | Check | Get it |
|---|---|---|
| Node.js 18.18+ (20 LTS or 22 LTS recommended) | `node -v` | https://nodejs.org |
| MongoDB Community Server 6 or 7 (runs as a Windows service) | `Get-Service MongoDB` | https://www.mongodb.com/try/download/community |
| MongoDB Compass (optional GUI) | – | installed with MongoDB or separately |
| Git | `git --version` | https://git-scm.com |

Make sure MongoDB is running:

```powershell
Get-Service MongoDB           # Status should be "Running"
net start MongoDB             # start it if needed (run PowerShell as Administrator)
```

### 1. Install dependencies

```powershell
cd tenantos-saas-platform
npm run install:all           # installs root, server and client packages
```

(Equivalent manual commands: `npm install`, `cd server; npm install; cd ..`, `cd client; npm install; cd ..`)

### 2. Configure environment variables

```powershell
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env

# generate a strong JWT secret and copy the output into server\.env  ->  JWT_SECRET=...
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Open `server\.env` in VS Code and set `JWT_SECRET`. The defaults for everything else work for local development:

```
MONGODB_URI=mongodb://127.0.0.1:27017
MASTER_DB_NAME=tenantos_master
TENANT_DB_PREFIX=tenant_
```

> Use `127.0.0.1`, not `localhost`, in `MONGODB_URI` on Windows. Node 18+ may resolve `localhost` to IPv6
> (`::1`) while MongoDB only listens on IPv4.

The client `.env` contains **no secrets** – only the API base URL (`/api`) and display settings.
Database URLs and the JWT secret exist only in `server\.env`.

### 3. Create the demo tenants

```powershell
npm run seed
```

Expected output (last lines):

```
================ DEMO LOGINS (development only) ================
TechNova Solutions       http://technova.localhost:5173  admin@technova.test / TechNova@2026
BlueOrbit Technologies   http://blueorbit.localhost:5173  admin@blueorbit.test / BlueOrbit@2026
PixelCraft Studio        http://pixelcraft.localhost:5173  admin@pixelcraft.test / PixelCraft@2026
Dormant Labs             http://dormantlabs.localhost:5173  admin@dormantlabs.test / Dormant@2026   [SUSPENDED]
================================================================
```

Open **MongoDB Compass** → connect to `mongodb://127.0.0.1:27017` → you will see `tenantos_master`,
`tenant_technova`, `tenant_blueorbit`, `tenant_pixelcraft` and `tenant_dormantlabs`.

`npm run seed:reset` deletes and recreates the demo tenants.

### 4. Start backend and frontend

Option A – both together (one terminal):

```powershell
npm run dev
```

Option B – two VS Code terminals:

```powershell
# Terminal 1
cd server
npm run dev        # http://localhost:5000  (health: http://localhost:5000/api/health)

# Terminal 2
cd client
npm run dev        # http://localhost:5173
```

Backend startup log:

```
[INFO] Connecting to MongoDB master database... {"db":"tenantos_master"}
[INFO] Master database connected {"db":"tenantos_master"}
[INFO] TenantOS API listening on http://localhost:5000 {"env":"development"}
[INFO] Health check: http://localhost:5000/api/health
[WARN] DEVELOPMENT MODE: X-Tenant-Slug header is accepted on plain localhost.
```

## Demo accounts (development only)

> These passwords exist only for local development and are created by `npm run seed`.
> **Never use them in production.**

| Organization | Workspace URL | Email | Password | Role |
|---|---|---|---|---|
| TechNova Solutions | http://technova.localhost:5173 | admin@technova.test | `TechNova@2026` | Admin |
| | | priya.manager@technova.test | `Manager@2026` | Manager |
| | | rohan.viewer@technova.test | `Viewer@2026` | Viewer |
| | | consultant@shared.test | `Consult@Tech1` | Viewer |
| BlueOrbit Technologies | http://blueorbit.localhost:5173 | admin@blueorbit.test | `BlueOrbit@2026` | Admin |
| | | kabir.manager@blueorbit.test | `Manager@2026` | Manager |
| | | consultant@shared.test | `Consult@Blue1` | Viewer |
| PixelCraft Studio | http://pixelcraft.localhost:5173 | admin@pixelcraft.test | `PixelCraft@2026` | Admin |
| Dormant Labs (**suspended**) | http://dormantlabs.localhost:5173 | admin@dormantlabs.test | `Dormant@2026` | Admin |

`consultant@shared.test` exists in **both** TechNova and BlueOrbit with **different passwords** –
proof that each tenant has its own separate users collection.

The seed also creates a platform super admin (`superadmin@tenantos.test` / `SuperAdmin@2026`) in
`tenantos_master.platformadmins`. There is no platform-admin login in Week 1.

## Using the app

`*.localhost` subdomains work out of the box in Chrome, Edge and Firefox – no hosts-file changes needed.

### Register an organization
1. Open http://localhost:5173 → **Register organization**.
2. Fill in company name (the slug is suggested automatically), admin name, email and password.
3. Submit → you see the created workspace and a **Sign in at yourslug.localhost** button.
4. In Compass a new database `tenant_yourslug` appears with `users` and `tenantsettings`.

### Log in
1. Open http://technova.localhost:5173/login (or enter `technova` on http://localhost:5173/login).
2. Sign in with `admin@technova.test` / `TechNova@2026` (or click **Fill in** in the demo box).
3. The dashboard shows company, user, tenant status, total users, live database ping and creation date – all from the API.

### Test tenant isolation in the browser
1. Log in to **TechNova** at `technova.localhost:5173`.
2. Open `blueorbit.localhost:5173/app` – you are asked to log in again (browsers keep storage separate per subdomain).
3. Try TechNova credentials on BlueOrbit → *Invalid email or password* (that user does not exist in `tenant_blueorbit`).
4. Open http://dormantlabs.localhost:5173/login → *This organization has been suspended. Access denied.*
5. Open http://ghostcorp.localhost:5173/login → *Organization "ghostcorp" was not found.*
6. Token reuse across tenants (TEST 3/7) is easiest to show with Postman – see [docs/testing.md](docs/testing.md).

### Development-only tenant selector
If subdomains are not available (some corporate proxies), go to http://localhost:5173/login, type a workspace
and click **Use dev tenant selector on this URL**. A yellow banner marks the mode. The app then sends an
`X-Tenant-Slug` header which the backend accepts **only** when `NODE_ENV` is not `production`,
`ALLOW_DEV_TENANT_HEADER=true`, and the host is plain `localhost`. The slug is still validated, looked up in the
master database and matched against the JWT, so switching it cannot reach another tenant's data.

## API overview

| Method | Endpoint | Tenant? | Auth? | Purpose |
|---|---|---|---|---|
| GET | `/api/health` | – | – | API + master DB status |
| POST | `/api/tenants/register` | – | – | Register organization |
| GET | `/api/tenants/current` | ✔ | – | Tenant resolved from hostname |
| POST | `/api/auth/login` | ✔ | – | Log in, returns JWT |
| POST | `/api/auth/logout` | ✔ | ✔ | Revoke current token |
| GET | `/api/auth/me` | ✔ | ✔ | Current user + tenant |
| PATCH | `/api/auth/me` | ✔ | ✔ | Update own name |
| PATCH | `/api/auth/password` | ✔ | ✔ | Change password |
| GET | `/api/dashboard/summary` | ✔ | ✔ | Dashboard data |
| GET / PUT | `/api/settings` | ✔ | ✔ (PUT: Admin) | Organization settings |

Response format:

```json
{ "success": true,  "message": "Login successful", "data": { ... } }
{ "success": false, "error": { "code": "TENANT_MISMATCH", "message": "..." }, "requestId": "..." }
```

Full reference with examples: [docs/api-documentation.md](docs/api-documentation.md).
A ready-made Postman collection is in [`postman/`](postman).

## Testing

```powershell
cd server
npm test                    # all tests
npm run test:unit           # no MongoDB needed
npm run test:integration    # needs MongoDB running
```

- Tests use **separate databases** (`tenantos_test_master`, `tenanttest_*`) and delete them afterwards –
  your development data is never touched.
- If MongoDB is not reachable, integration tests are **skipped** with a clear message instead of failing.
  Set `$env:REQUIRE_MONGO="true"` to make them fail instead (useful in CI).

The eight required scenarios (TEST 1–8) and the extra checks are mapped in [docs/testing.md](docs/testing.md).

## Push to GitHub

1. Create an **empty** repository named `tenantos-saas-platform` on https://github.com/new
   (no README, no .gitignore – this project already has them).
2. In PowerShell, from the project folder:

```powershell
git init
git add .
git status                  # make sure NO .env file is listed
git commit -m "Week 1: Phase 1 setup and Phase 2 multi-tenant authentication"
git branch -M main
git remote add origin https://github.com/<your-username>/tenantos-saas-platform.git
git push -u origin main
```

Optional cleaner history (one commit per phase): commit the server/client scaffold first, then the
authentication work, using messages such as `feat(phase-1): project setup, master DB, connection manager`
and `feat(phase-2): tenant registration, resolution and JWT authentication`.

## Troubleshooting

| Problem | Fix |
|---|---|
| `Could not connect to MongoDB` / `ECONNREFUSED 127.0.0.1:27017` | Start MongoDB: `net start MongoDB` (Administrator PowerShell). Check `MONGODB_URI`. |
| `Invalid server configuration: JWT_SECRET is missing…` | Create `server\.env` and set a JWT_SECRET of 32+ characters. |
| `Port 5000 is already in use` | `Get-NetTCPConnection -LocalPort 5000` → stop that process, or change `PORT` (and `API_PROXY_TARGET` in `client\.env`). |
| Frontend shows *Cannot reach the TenantOS API* | Backend not running, or `API_PROXY_TARGET` points to the wrong port. |
| `npm run dev` blocked: *running scripts is disabled* | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `technova.localhost` does not open | Use Chrome/Edge/Firefox, or use the dev tenant selector on `localhost:5173`. |
| *Organization "x" was not found* | Run `npm run seed`, or register that organization first. |
| *Too many login attempts* | Rate limit (20 per 15 min per IP + host). Wait, or raise `LOGIN_RATE_LIMIT_MAX` in development. |

## What is planned for later phases

Intentionally **not** in Week 1 (documented, not half-built):

- Refresh tokens in httpOnly cookies with rotation (Week 1 uses short-lived access tokens; see
  [docs/authentication.md](docs/authentication.md))
- Email-based password reset and email verification (the Forgot Password page is UI only)
- User invitations and user management screens
- Advanced RBAC and custom roles
- Platform super-admin console (tenant suspension is a CLI script in Week 1: `npm run tenant:status -- pixelcraft suspended`)
- Billing / plans (Stripe), audit logs, cleanup job for abandoned `pending` registrations

## License

Educational project for the Infotact Solutions internship.


---
## Week 2 - Data segregation, dynamic theming, security audit

- Connection pooling + isolation guards: `docs/data-segregation.md`
- Per-tenant branding via CSS variables: `docs/theming.md`
- Cross-tenant attack audit: `docs/security-audit.md` (`npm run audit`)

```powershell
npm run seed:reset        # recreates demo tenants with different brands + projects
npm run dev
# open technova.localhost:5173, blueorbit.localhost:5173, pixelcraft.localhost:5173
npm run audit --prefix server
```
Login as `admin@technova.test` / `TechNova@2026`, then Settings -> Branding to change the color live.
