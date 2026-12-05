# Multi-Tenant SaaS Core Backend

A production-oriented, multi-tenant SaaS backend built with Node.js, TypeScript, Express, PostgreSQL, and Prisma 6. It provides strict tenant data isolation, JWT authentication, role-based access control (RBAC), and dynamic subscription-plan feature gating.

## 1. Live Links

| Resource | URL |
|---|---|
| Backend API Base URL | https://multi-tenant-saas-backend-26s6.onrender.com |
| Swagger / OpenAPI Docs | https://multi-tenant-saas-backend-26s6.onrender.com/api/docs |
| Frontend Live URL | https://multi-tenant-saas-frontend-one.vercel.app |
| Frontend Repository | `<<FILL: frontend repo URL>>` |

## 2. Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js (LTS) |
| Language | TypeScript (`strict: true`, compiled with `tsc`, dev runner `tsx`) |
| Framework | Express.js 5 |
| Database | PostgreSQL |
| ORM | Prisma 6 (`prisma-client-js`) |
| Authentication | `jsonwebtoken` (JWT), `bcryptjs` |
| Validation | Zod |
| Security & Logging | `helmet`, `cors`, `express-rate-limit`, `morgan` |
| API Documentation | `swagger-ui-express` (OpenAPI 3.0.3) |

## 3. Architecture Overview

### Request Pipeline (Tenant-Scoped Routes)

```text
Client Request
  │
  ▼
authenticate        ──► Verify Bearer JWT, reload user from DB, check isActive & tenantId match
  │
  ▼
resolveTenant       ──► Extract tenantId (JWT or X-Tenant-ID for SUPER_ADMIN), load Tenant, attach req.db
  │
  ▼
requireRole(...)    ──► Check req.user.role against allowed roles
  │
  ▼
requireFeature(key) ──► Check req.tenant.planId enabled features via in-memory featureCache
  │
  ▼
validate(schema)    ──► Parse body / query / params with Zod
  │
  ▼
Controller          ──► Thin handler calling service
  │
  ▼
Service + req.db    ──► Tenant-scoped Prisma Client (getTenantDb) / explicit tenantId queries
```

### Folder Structure

```text
multi-tenant-saas-backend/
├── prisma/
│   ├── migrations/          # Prisma SQL migrations
│   ├── schema.prisma        # PostgreSQL schema (global + tenant-scoped models)
│   └── seed.ts              # Idempotent seed script
├── src/
│   ├── config/
│   │   ├── env.ts           # Zod-validated environment variables
│   │   └── prisma.ts        # Shared PrismaClient singleton
│   ├── docs/
│   │   └── swagger.ts       # OpenAPI 3.0.3 specification
│   ├── middleware/
│   │   ├── authenticate.ts
│   │   ├── errorHandler.ts
│   │   ├── notFound.ts
│   │   ├── requireFeature.ts
│   │   ├── requireRole.ts
│   │   ├── resolveTenant.ts
│   │   └── validate.ts
│   ├── modules/
│   │   ├── admin/           # SUPER_ADMIN: plans, features, tenants
│   │   ├── auth/            # Login & /api/me
│   │   ├── projects/        # Tenant-scoped projects, stats, CSV export
│   │   ├── tasks/           # Tenant-scoped tasks
│   │   └── users/           # Tenant-scoped user management
│   ├── types/
│   │   └── express.d.ts     # Express Request augmentation
│   ├── utils/
│   │   ├── AppError.ts
│   │   ├── asyncHandler.ts
│   │   ├── featureCache.ts
│   │   ├── jwt.ts
│   │   └── tenantDb.ts
│   ├── app.ts               # Express app wiring (exported for tests)
│   └── server.ts            # HTTP server entry & graceful shutdown
├── .env.example
├── package.json
└── tsconfig.json
```

## 4. Multi-Tenancy and Data Isolation

- **Shared Database, Shared Schema:** All tenant-scoped tables (`users`, `projects`, `tasks`) share a single PostgreSQL database and schema, partitioned by a `tenantId` column.
- **Trusted Tenant Identity:** `tenantId` is derived **only** from the verified JWT (`req.user.tenantId`). Any `tenantId` sent in the request body, params, or query is ignored/stripped by Zod.
- **Super Admin Tenant Switching:** `SUPER_ADMIN` users have `tenantId = null`. To act inside a tenant on tenant-scoped routes, `SUPER_ADMIN` must send the `X-Tenant-ID` header. Any other role sending `X-Tenant-ID` receives `403 TENANT_HEADER_FORBIDDEN`.
- **`getTenantDb(tenantId)` (`src/utils/tenantDb.ts`):** A Prisma Client extension (`prisma.$extends({ query })`) attached to `req.db` by `resolveTenant`. It automatically scopes `Project` and `Task`:
  - Merges `tenantId` using an `AND`-safe wrapper into `where` for `findFirst`, `findMany`, `count`, `aggregate`, `groupBy`, `updateMany`, and `deleteMany`.
  - Adds `tenantId` to unique `where` for `findUnique`, `update`, and `delete`.
  - Forces `data.tenantId = tenantId` on `create`, `createMany`, and `createManyAndReturn`.
  - Blocks `upsert` (throws an error) to keep scoping simple and safe.
  - **Limits of `getTenantDb`:** Raw queries (`$queryRaw`, `$executeRaw`), nested writes, relation filters, and models outside `Project` and `Task` are not rewritten.
- **Explicit User Scoping:** `User` is excluded from `getTenantDb` (because `SUPER_ADMIN` has `tenantId = null`). Every query in `src/modules/users/users.service.ts` filters by `tenantId = req.tenantId` explicitly.
- **404 Over 403:** Accessing a record that belongs to another tenant returns `404 NOT_FOUND` instead of `403 FORBIDDEN` so record existence is not leaked across tenants.
- **Database-Level Defense:**
  - `Task` references `Project` via a **composite foreign key** `([projectId, tenantId] -> Project[id, tenantId])`, making cross-tenant task-to-project linking impossible at the database level.
  - `Project.createdBy` also uses a **composite foreign key** `([createdById, tenantId] -> User[id, tenantId])`, guaranteeing at the database level that a project's creator belongs to the same tenant.
- **Known Limitations:**
  - `Task.assignee` uses a simple optional FK (`assigneeId`) with `onDelete: SetNull` because a composite FK would attempt to null the required `tenantId` column on user deletion. Same-tenant active-assignee membership is enforced in `src/modules/tasks/tasks.service.ts`.
  - PostgreSQL treats `NULL` values as distinct in unique constraints (`@@unique([tenantId, email])`), so email uniqueness among `SUPER_ADMIN` users (`tenantId = null`) must be enforced in application logic.

## 5. Subscription Plans and Feature Gating

- **Data Path:** `Tenant.planId` -> `PlanFeature (planId, featureId, enabled)` -> `Feature.key`.
- **Middleware (`requireFeature(key)`):** Reads enabled feature keys for `req.tenant.planId` from `src/utils/featureCache.ts` and returns `403 FEATURE_DISABLED` if the key is not enabled.
- **In-Memory Cache (`featureCache.ts`):** Caches enabled feature keys per `planId` in a `Map` with a 60-second TTL safety net. When `SUPER_ADMIN` updates plan features (`PUT /api/admin/plans/:id/features`) or changes a tenant's plan (`PATCH /api/admin/tenants/:id`), the affected plan(s) are invalidated immediately after the database transaction commits.
- **Frontend Sync (`GET /api/me`):** Returns the authenticated user, tenant, plan, and `features: string[]` (enabled feature keys) so the frontend can show or hide navigation and actions dynamically.
- **Scaling Note:** In a multi-instance deployment, `featureCache` must be moved to Redis with pub/sub invalidation (or a short TTL).

## 6. Database Schema

```text
Plan (1) ──< PlanFeature >── (1) Feature
  │
  └──< Tenant (1) ──< User (optional tenantId; null for SUPER_ADMIN)
                │       │
                ├──< Project (createdBy -> User via [createdById, tenantId])
                │       │
                └──< Task (project -> Project via [projectId, tenantId]; assignee -> User?)
```

| Model | Table | Scope | Key Columns & Constraints | `onDelete` Behavior |
|---|---|---|---|---|
| `Plan` | `plans` | GLOBAL | `id` (UUID PK), `name` (unique), `priceCents` (Int) | — |
| `Feature` | `features` | GLOBAL | `id` (UUID PK), `key` (unique), `name` | — |
| `PlanFeature` | `plan_features` | GLOBAL | `planId`, `featureId`, `enabled` (PK: `[planId, featureId]`, index: `featureId`) | `Cascade` from `Plan` and `Feature` |
| `Tenant` | `tenants` | GLOBAL | `id` (UUID PK), `name`, `slug` (unique), `planId` (indexed), `isActive` | `Restrict` from `Plan` |
| `User` | `users` | TENANT | `id` (UUID PK), `tenantId` (nullable, indexed), `email`, `passwordHash`, `role`, `isActive`, `@@unique([tenantId, email])`, `@@unique([id, tenantId])` | `Cascade` from `Tenant` |
| `Project` | `projects` | TENANT | `id` (UUID PK), `tenantId` (indexed), `name`, `description`, `createdById` (indexed), `@@unique([id, tenantId])`, `@@index([tenantId, createdById])` | `Cascade` from `Tenant`; `Restrict` from `User` |
| `Task` | `tasks` | TENANT | `id` (UUID PK), `tenantId`, `projectId`, `title`, `status`, `assigneeId` (nullable, indexed), `@@index([tenantId, projectId])`, `@@index([tenantId, status])` | `Cascade` from `Tenant` and `Project`; `SetNull` from `User` |

## 7. Authentication and RBAC

- **Login (`POST /api/auth/login`):**
  - Tenant users provide `{ email, password, tenantSlug }`; `SUPER_ADMIN` logs in without `tenantSlug`.
  - Unknown tenant, unknown user, or wrong password all return the same `401 Invalid credentials` error.
  - Uses a constant dummy `bcrypt.compare` when the user is not found to prevent timing-based user enumeration.
  - Rate-limited to 10 requests per 15 minutes per IP (skipped when `NODE_ENV === "test"`).
- **JWT & Per-Request Reload (`authenticate`):**
  - JWT payload contains `{ sub, role, tenantId }`.
  - On every request, `authenticate` reloads the user from PostgreSQL to verify `isActive` and `user.tenantId === payload.tenantId`, ensuring deactivation or role changes take effect immediately.

### Role-Permission Matrix

| Capability | `SUPER_ADMIN` | `TENANT_ADMIN` | `TENANT_USER` |
|---|---|---|---|
| Manage plans, features, tenants (`/api/admin/*`) | Yes | No | No |
| Switch tenants via `X-Tenant-ID` | Yes | No | No |
| Manage tenant users (`/api/users/*`) | Yes (via `X-Tenant-ID`) | Yes | No |
| Read projects, tasks, stats, CSV export | Yes (via `X-Tenant-ID`) | Yes | Yes |
| Create / update projects and tasks | No (read-only) | Yes | Yes |
| Delete projects | No | Yes | No |
| Delete tasks | No | Yes | Yes |

## 8. API Overview

Interactive documentation is available at `/api/docs` (raw OpenAPI JSON at `/api/docs.json`).

| Method | Path | Roles | Feature | Purpose |
|---|---|---|---|---|
| `GET` | `/api/health` | Public | — | Server health & uptime |
| `POST` | `/api/auth/login` | Public | — | Authenticate and issue JWT |
| `GET` | `/api/me` | Any authenticated | — | Current user, tenant, plan, enabled features |
| `GET` | `/api/admin/plans` | `SUPER_ADMIN` | — | List plans with all features |
| `POST` | `/api/admin/plans` | `SUPER_ADMIN` | — | Create plan + feature matrix |
| `GET` | `/api/admin/plans/:id` | `SUPER_ADMIN` | — | Get plan details |
| `PATCH` | `/api/admin/plans/:id` | `SUPER_ADMIN` | — | Update plan name/price |
| `DELETE` | `/api/admin/plans/:id` | `SUPER_ADMIN` | — | Delete unused plan (`409` if in use) |
| `PUT` | `/api/admin/plans/:id/features` | `SUPER_ADMIN` | — | Toggle features & invalidate cache |
| `GET` | `/api/admin/features` | `SUPER_ADMIN` | — | List all platform features |
| `GET` | `/api/admin/tenants` | `SUPER_ADMIN` | — | List tenants (paginated, searchable) |
| `POST` | `/api/admin/tenants` | `SUPER_ADMIN` | — | Create tenant (+ optional initial admin) |
| `GET` | `/api/admin/tenants/:id` | `SUPER_ADMIN` | — | Get tenant details |
| `PATCH` | `/api/admin/tenants/:id` | `SUPER_ADMIN` | — | Update tenant name, plan, or `isActive` |
| `GET` | `/api/users` | `TENANT_ADMIN`, `SUPER_ADMIN` | — | List users in tenant |
| `POST` | `/api/users` | `TENANT_ADMIN`, `SUPER_ADMIN` | — | Create user in tenant |
| `PATCH` | `/api/users/:id` | `TENANT_ADMIN`, `SUPER_ADMIN` | — | Update user in tenant |
| `DELETE` | `/api/users/:id` | `TENANT_ADMIN`, `SUPER_ADMIN` | — | Delete user (`409` if owns projects) |
| `GET` | `/api/projects` | All | `projects` | List tenant projects with `taskCount` |
| `GET` | `/api/projects/stats` | All | `analytics` | Project & task counts by status |
| `GET` | `/api/projects/export` | All | `export` | Download tenant projects as CSV |
| `GET` | `/api/projects/:id` | All | `projects` | Get project by ID |
| `POST` | `/api/projects` | `TENANT_ADMIN`, `TENANT_USER` | `projects` | Create project |
| `PATCH` | `/api/projects/:id` | `TENANT_ADMIN`, `TENANT_USER` | `projects` | Update project |
| `DELETE` | `/api/projects/:id` | `TENANT_ADMIN` | `projects` | Delete project (cascades tasks) |
| `GET` | `/api/tasks` | All | `tasks` | List tasks (filterable, paginated) |
| `GET` | `/api/tasks/:id` | All | `tasks` | Get task by ID |
| `POST` | `/api/tasks` | `TENANT_ADMIN`, `TENANT_USER` | `tasks` | Create task (validates same-tenant assignee) |
| `PATCH` | `/api/tasks/:id` | `TENANT_ADMIN`, `TENANT_USER` | `tasks` | Update task |
| `DELETE` | `/api/tasks/:id` | `TENANT_ADMIN`, `TENANT_USER` | `tasks` | Delete task |

### Response Format

**Success:**
```json
{
  "success": true,
  "data": { "id": "..." },
  "meta": { "page": 1, "limit": 20, "total": 1 }
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "FEATURE_DISABLED",
    "message": "Feature \"analytics\" is not enabled for your subscription plan",
    "details": null
  }
}
```

## 9. Getting Started (Local Setup)

### Prerequisites
- Node.js (LTS)
- PostgreSQL database

### Setup Steps

```bash
git clone <repo-url>
cd multi-tenant-saas-backend
npm install
cp .env.example .env
# Update .env with your PostgreSQL URL, JWT_SECRET, and SEED_* passwords
npx prisma migrate dev
npx prisma db seed
npm run dev
```

Open Swagger UI at `http://localhost:3000/api/docs`.

### Environment Variables (`.env.example`)

| Variable | Purpose | Example |
|---|---|---|
| `PORT` | HTTP server port | `3000` |
| `NODE_ENV` | Runtime environment | `development` |
| `DATABASE_URL` | PostgreSQL connection string (pooled in production) | `postgresql://user:password@localhost:5432/multi_tenant_saas?schema=public` |
| `DIRECT_URL` | Direct PostgreSQL connection string for migrations | `postgresql://user:password@localhost:5432/multi_tenant_saas?schema=public` |
| `JWT_SECRET` | Secret key for signing JWTs (min 16 chars) | `replace-with-a-strong-random-secret` |
| `JWT_EXPIRES_IN` | JWT expiration duration | `1d` |
| `CORS_ORIGINS` | Comma-separated allowed origins | `http://localhost:3000,http://localhost:5173` |
| `SEED_SUPERADMIN_PASSWORD` | Password for seeded `SUPER_ADMIN` | `ChangeMeSuperAdmin123!` |
| `SEED_ACME_PASSWORD` | Password for seeded Acme Corp users | `ChangeMeAcme123!` |
| `SEED_GLOBEX_PASSWORD` | Password for seeded Globex Inc users | `ChangeMeGlobex123!` |

### Available npm Scripts

- `npm run dev` — start development server with `tsx watch src/server.ts`
- `npm run build` — compile TypeScript to `dist/` via `tsc`
- `npm start` — run compiled server (`node dist/server.js`)
- `npm run typecheck` — run `tsc --noEmit`
- `npm test` — placeholder test script

## 10. Test Credentials

| Role | Email | Tenant Slug | Plan | Password |
|---|---|---|---|---|
| `SUPER_ADMIN` | `superadmin@platform.test` | `—` | `—` | `<<FILL: superadmin password>>` |
| `TENANT_ADMIN` | `admin@acme.test` | `acme` | Basic | `<<FILL: acme password>>` |
| `TENANT_USER` | `user@acme.test` | `acme` | Basic | `<<FILL: acme password>>` |
| `TENANT_ADMIN` | `admin@globex.test` | `globex` | Pro | `<<FILL: globex password>>` |
| `TENANT_USER` | `user@globex.test` | `globex` | Pro | `<<FILL: globex password>>` |

**Seeded Plan Features:**
- **Basic:** `projects` (ON), `tasks` (ON), `analytics` (OFF), `export` (OFF)
- **Pro:** `projects` (ON), `tasks` (ON), `analytics` (ON), `export` (ON)

### Quick Demo (Isolation & Feature Gating)
1. Log in as `admin@acme.test` (`tenantSlug: "acme"`) and call `GET /api/projects/stats` -> returns `403 FEATURE_DISABLED`.
2. Log in as `superadmin@platform.test` (no `tenantSlug`) and toggle `analytics` ON for the Basic plan via `PUT /api/admin/plans/{id}/features`.
3. Call `GET /api/projects/stats` again with Acme's token -> returns `200` with Acme's counts.
4. Call `GET /api/projects/{globexProjectId}` with Acme's token -> returns `404 NOT_FOUND` (tenant isolation).

## 11. Testing

- **Automated tests:** planned (no test files exist in `tests/` yet).
- **Manual verification:** verified via `npm run typecheck`, `npm run build`, and interactive requests against `/api/docs` or Postman using the seeded accounts.

## 12. Deployment

Designed for deployment as a **Render Web Service** with PostgreSQL (e.g., Neon or Render Postgres):

- **Build Command:**
  ```bash
  npm install --include=dev && npx prisma generate && npm run build
  ```
- **Start Command:**
  ```bash
  npx prisma migrate deploy && npm start
  ```
- **Environment Variables:** Set all variables from Section 9 in the Render dashboard.
- **Initial Seed:** Run `npx prisma db seed` once against the production database.
- **Note:** Free-tier instances sleep after inactivity; open `/api/health` shortly before testing or demos.

## 13. Design Decisions and Trade-offs

- **Shared schema over database-per-tenant:** Simpler migrations, connection pooling, and cost efficiency at early/mid scale.
- **Prisma `$extends` (`getTenantDb`):** Enforces `tenantId` at the ORM boundary so services cannot accidentally omit tenant filters.
- **`404` over `403` for cross-tenant records:** Prevents leaking whether a record ID exists in another tenant.
- **Per-request user & tenant reload:** Ensures user deactivation, role changes, and tenant suspension take effect immediately rather than waiting for JWT expiry.
- **UUIDs for primary keys:** Avoids enumerable sequential IDs across tenants.
- **Money as integer cents (`priceCents`):** Avoids floating-point rounding errors.
- **Super Admin read-only on tenant projects/tasks:** A `SUPER_ADMIN` user has `tenantId = null`, so it cannot own tenant-scoped rows (`Project.createdBy`).
- **No tenant `DELETE` endpoint:** Soft-deactivation (`isActive = false`) prevents accidental cascade deletion of all tenant data.
- **`upsert` blocked on scoped models:** Keeps tenant-scoping logic explicit and predictable across create/update paths.

## 14. Production Scaling and Future Improvements

*(Note: The following are architectural improvements and are **not** currently implemented.)*

- **PostgreSQL Row-Level Security (RLS):** Add RLS policies as a second defense-in-depth layer beneath `getTenantDb`.
- **Redis Feature Cache:** Replace the in-memory `Map` in `featureCache.ts` with Redis + pub/sub invalidation for multi-instance deployments.
- **Connection Pooling:** Use PgBouncer (e.g., Neon pooler) or Prisma Accelerate for high concurrency.
- **Per-Tenant Rate Limiting:** Apply rate limits keyed by `tenantId` in addition to IP-based login rate limiting.
- **Audit Logs:** Record security-sensitive actions (plan toggles, tenant switches, user role changes).
- **Refresh Tokens & Revocation:** Short-lived access tokens paired with revocable refresh tokens.
- **Observability:** Structured JSON logging, request IDs, and error tracking.
