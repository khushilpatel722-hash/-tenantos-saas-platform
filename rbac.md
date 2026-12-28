# Week 3 - RBAC, role management and feature flags

## The permissions engine (`server/utils/permissions.js`)
- A **permission** is `resource:action`, for example `projects:create`. There are 14 (see the catalog).
- A **role** is a named set of permissions.
  - **Built-in:** Admin (all), Manager, Viewer. Defined in code, cannot be edited.
  - **Custom:** created by tenant admins, stored in the tenant's own database (`tenant_<slug>.roles`).
- **Deny by default:** a user whose role is unknown or deleted has no permissions.
- **No privilege escalation:** you can only give a role (or assign a role) whose permissions you hold yourself.

| Permission | Admin | Manager | Viewer |
|---|---|---|---|
| dashboard:view | yes | yes | yes |
| projects:view | yes | yes | yes |
| projects:create | yes | yes | |
| projects:delete | yes | | |
| users:view | yes | yes | |
| users:invite / update / remove | yes | | |
| roles:view | yes | yes | |
| roles:manage | yes | | |
| settings:view | yes | yes | yes |
| settings:update, branding:update, features:manage | yes | | |

## Express middleware (`server/middleware/permissionMiddleware.js`)
```js
router.post('/', requirePermission('projects:create'), handler);          // all listed permissions
router.get('/',  requireAnyPermission('roles:view', 'users:invite'), handler);
router.use(requireFeature('projects'));                                    // tenant feature flag
```
- Missing permission -> `403 FORBIDDEN` (the body lists what was required).
- Feature switched off -> `403 FEATURE_DISABLED`.
- Order on every protected route: `tenantResolution` -> `authenticate` -> `requireFeature` / `requirePermission` -> controller.
- Permissions are read from the tenant database on **each request**, so changing a role takes effect immediately with the same token.

## Role management API
| Method | Path | Permission |
|---|---|---|
| GET | `/api/users` | users:view |
| POST | `/api/users/invite` | users:invite + flag `userInvitations` |
| POST | `/api/users/:id/invite` | users:invite (new link for a pending invite) |
| PATCH | `/api/users/:id` | users:update (role, suspend, reactivate) |
| DELETE | `/api/users/:id` | users:remove |
| GET | `/api/roles` | roles:view (or users:invite / users:update) |
| POST / PUT / DELETE | `/api/roles` , `/api/roles/:id` | roles:manage |
| GET / PUT | `/api/features` | any member / features:manage |
| POST | `/api/auth/invite-info`, `/api/auth/accept-invite` | public for the tenant (rate limited) |

Guard rails: you cannot change or remove yourself, a role that members still use cannot be deleted, the last active Admin cannot be demoted, suspended or removed, built-in role names are reserved.

## Invitations
An admin creates an invitation, receives a one-time link and shares it. No email is sent. Only the SHA-256 hash of the token is stored; the link works once, expires after 7 days and only works on that organization's own domain.

## Feature flags
`projects`, `customBranding`, `userInvitations` (stored per tenant in `tenantsettings.featureFlags`). Each flag really guards routes, and the React sidebar and pages react at once.

## React UI
- `AuthContext` holds `permissions` and `features`; `can('x')`, `canAny(...)`, `<Can>` and `<RequireAccess>` hide what the user may not use.
- Pages: **Team** (`/app/team`), **Roles & access** (`/app/roles`), **Accept invitation** (`/accept-invite`).
- Hiding is only a convenience. The API checks every permission again.

Screenshots: `docs/screenshots/week3-*.png`.

## Honest status
Unit tests (permissions, middleware, validators, architecture) were executed. The integration tests in `server/tests/integration/rbac.test.js` need MongoDB and must be run on your machine: `npm test --prefix server`.
