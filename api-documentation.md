# API Documentation

Base URL (local): `http://localhost:5000/api`
Through the React dev server: `http://<tenant>.localhost:5173/api` (proxied).

## Selecting the tenant

Tenant routes need a tenant. Choose **one**:

| Method | Example | Where |
|---|---|---|
| Subdomain host (production way) | `Host: technova.localhost` | browser, curl, Postman |
| Dev header (development only) | `X-Tenant-Slug: technova` on `localhost` | Postman, curl |

PowerShell examples use `curl.exe` (the real curl, not the PowerShell alias):

```powershell
curl.exe http://localhost:5000/api/health
curl.exe -H "Host: technova.localhost" http://localhost:5000/api/tenants/current
```

## Response format

Success:

```json
{ "success": true, "message": "Login successful", "data": { } }
```

Error:

```json
{
  "success": false,
  "error": { "code": "VALIDATION_ERROR", "message": "Please correct the highlighted fields.", "details": { "adminEmail": "Please enter a valid email address." } },
  "requestId": "2b0c6f0e-..."
}
```

Every response has an `X-Request-Id` header, also written to the server log.

## Status codes and error codes

| HTTP | Codes |
|---|---|
| 400 | `INVALID_JSON`, `INVALID_INPUT`, `TENANT_REQUIRED`, `INVALID_TENANT`, `INVALID_CURRENT_PASSWORD` |
| 401 | `AUTH_REQUIRED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `TOKEN_REVOKED`, `INVALID_CREDENTIALS`, `USER_NOT_FOUND` |
| 403 | `TENANT_MISMATCH`, `TENANT_SUSPENDED`, `TENANT_INACTIVE`, `USER_SUSPENDED`, `USER_INACTIVE`, `FORBIDDEN`, `REGISTRATION_DISABLED` |
| 404 | `TENANT_NOT_FOUND`, `ROUTE_NOT_FOUND` |
| 409 | `TENANT_SLUG_TAKEN`, `TENANT_DATABASE_NOT_EMPTY`, `DUPLICATE_KEY` |
| 413 | `PAYLOAD_TOO_LARGE` |
| 422 | `VALIDATION_ERROR` |
| 429 | `TOO_MANY_REQUESTS` |
| 500 | `INTERNAL_ERROR`, `REGISTRATION_FAILED` |
| 503 | `DATABASE_UNAVAILABLE`, `TENANT_DB_UNAVAILABLE` (and `/health` when the master DB is down) |

---

## Health

### `GET /api/health`
No tenant, no auth. `200` when the master DB is connected, `503` otherwise.

```json
{
  "success": true,
  "message": "TenantOS API is healthy",
  "data": {
    "status": "ok",
    "service": "tenantos-api",
    "environment": "development",
    "uptimeSeconds": 42,
    "timestamp": "2026-12-10T09:00:00.000Z",
    "database": {
      "master": { "name": "tenantos_master", "state": "connected" },
      "tenantConnections": { "open": 2, "maxConnections": 50, "maxPoolSizePerTenant": 10 }
    }
  }
}
```

## Tenants

### `POST /api/tenants/register`
No tenant, no auth. Rate limited.

Request:

```json
{
  "companyName": "Nimbus Labs",
  "companySlug": "nimbuslabs",
  "adminName": "Nina Rao",
  "adminEmail": "admin@nimbus.test",
  "password": "Nimbus@2026",
  "confirmPassword": "Nimbus@2026"
}
```

Any other field (`role`, `status`, `databaseName` …) is ignored.

`201 Created`:

```json
{
  "success": true,
  "message": "Nimbus Labs has been registered successfully.",
  "data": {
    "tenant": { "id": "…", "name": "Nimbus Labs", "slug": "nimbuslabs", "domain": "nimbuslabs.tenantos.com", "status": "active", "plan": "free", "createdAt": "…" },
    "admin": { "id": "…", "name": "Nina Rao", "email": "admin@nimbus.test", "role": "Admin" },
    "loginUrl": "http://nimbuslabs.localhost:5173/login"
  }
}
```

Errors: `422 VALIDATION_ERROR`, `409 TENANT_SLUG_TAKEN`, `429`.

### `GET /api/tenants/current`
Tenant required, no auth. Public info of the resolved tenant.

```json
{ "success": true, "message": "Tenant resolved",
  "data": { "tenant": { "id": "…", "name": "TechNova Solutions", "slug": "technova", "domain": "technova.tenantos.com", "status": "active", "plan": "free", "createdAt": "…", "resolvedBy": "subdomain" } } }
```

Errors: `400 TENANT_REQUIRED`, `404 TENANT_NOT_FOUND`, `403 TENANT_SUSPENDED`.

## Authentication

### `POST /api/auth/login`
Tenant required. Body `{ "email": "admin@technova.test", "password": "TechNova@2026" }`.

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs…",
    "tokenType": "Bearer",
    "expiresAt": "2026-12-10T10:00:00.000Z",
    "user": { "id": "…", "name": "Aarav Mehta", "email": "admin@technova.test", "role": "Admin", "status": "active", "lastLogin": "…", "createdAt": "…", "updatedAt": "…" },
    "tenant": { "id": "…", "name": "TechNova Solutions", "slug": "technova", "…": "…" }
  }
}
```

Errors: `401 INVALID_CREDENTIALS`, `403 USER_SUSPENDED`, tenant errors, `429`.

### `POST /api/auth/logout`
Tenant + `Authorization: Bearer <token>`. Revokes the token. `200 { "message": "Logged out successfully" }`.

### `GET /api/auth/me`
Tenant + auth. Returns `{ user, tenant }`.

### `PATCH /api/auth/me`
Tenant + auth. Body `{ "name": "New Name" }` → `{ user }`.

### `PATCH /api/auth/password`
Tenant + auth. Body `{ "currentPassword": "…", "newPassword": "…", "confirmPassword": "…" }`.
Returns a new `{ token, tokenType, expiresAt }`; all older tokens for this user stop working.

## Dashboard

### `GET /api/dashboard/summary`
Tenant + auth.

```json
{
  "data": {
    "company": { "name": "TechNova Solutions", "slug": "technova", "domain": "technova.tenantos.com", "plan": "free", "status": "active", "createdAt": "…" },
    "currentUser": { "…": "…" },
    "stats": { "totalUsers": 4, "activeUsers": 4, "roles": [ { "role": "Admin", "count": 1 }, { "role": "Manager", "count": 1 }, { "role": "Viewer", "count": 2 } ] },
    "database": { "name": "tenant_technova", "status": "connected", "latencyMs": 0.9, "isolation": "database-per-tenant", "maxPoolSize": 10 },
    "recentUsers": [ { "…": "…" } ]
  }
}
```

## Settings

### `GET /api/settings`
Tenant + auth → `{ settings: { displayName, supportEmail, timezone, locale, dateFormat, createdAt, updatedAt } }`.

### `PUT /api/settings`
Tenant + auth + **Admin** role. Body:

```json
{ "displayName": "TechNova Solutions", "supportEmail": "help@technova.test", "timezone": "Asia/Kolkata", "locale": "en-IN", "dateFormat": "DD/MM/YYYY" }
```

Errors: `403 FORBIDDEN` (non-admin), `422 VALIDATION_ERROR`.

---

## Postman

1. Postman → **Import** → select both files from `postman/`:
   `TenantOS.postman_collection.json` and `TenantOS.local.postman_environment.json`.
2. Select the environment **TenantOS Local** (top-right).
3. Run `npm run seed` once, start the backend.
4. Right-click the collection → **Run collection** → **Run**. Every request has assertions (status + error code).
5. The login requests save `technovaToken` / `blueorbitToken` into the environment automatically.
6. To run *Register organization (new)* again, change `newSlug` in the environment.

Postman lets you override the `Host` header (used by "TEST 7"). If your Postman version blocks it, use the
`X-Tenant-Slug` variant or `curl.exe -H "Host: pixelcraft.localhost" …`.


## Week 2 endpoints

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/branding` | tenant host only | `{ tenantSlug, brandName, tagline, primaryColor, logoUrl }` |
| PUT | `/api/settings/branding` | Admin | body `{ primaryColor, logoUrl, tagline }`; 422 on bad/too-light color or unsafe logo |
| GET | `/api/projects` | JWT | this tenant's projects + `meta.database` |
| GET | `/api/projects/:id` | JWT | 400 bad id, 404 not in this tenant |
| POST | `/api/projects` | Admin, Manager | `{ name, description?, status? }` |
| DELETE | `/api/projects/:id` | Admin | |

A token from another tenant always gets `403 TENANT_MISMATCH`.


## Week 3 endpoints
See `docs/rbac.md` for the full table. New: `/api/users`, `/api/roles`, `/api/features`,
`/api/auth/invite-info`, `/api/auth/accept-invite`. `POST /api/auth/login` and `GET /api/auth/me`
now also return `permissions` (list) and `features` (flags).
