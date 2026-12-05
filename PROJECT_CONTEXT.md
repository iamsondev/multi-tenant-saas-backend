# PROJECT_CONTEXT.md

> Read this file fully before every task and follow it. It is the single source of truth for this project.

---

## 1. Project identity

- **Name:** multi-tenant-saas-backend
- **Purpose:** Back-end of a Multi-Tenant SaaS Core application, built for the Softlligence Technologies Back-End Developer technical assessment.
- **Important:** the candidate must explain EVERY line in a live camera-on interview (database schema, tenant isolation middleware, feature-gating logic, edge cases, production scaling). Therefore: simple, readable, well-commented code. No cleverness, no over-engineering.
- **Scope of this repo:** back-end only. The frontend is a separate repo (`multi-tenant-saas-frontend`).

---

## 2. Assignment brief (verbatim summary of the PDF)

**Objective:** Build and deploy a functional Multi-Tenant SaaS Core Application with a production-grade Node.js / Express.js backend and a lightweight frontend. It evaluates: clean database schema design, strict tenant isolation, REST API structure, and explaining architectural decisions.

**Core technical requirements**

1. **Multi-Tenant Data Isolation:** support multiple tenants (subdomain, custom tenant header, or tenant ID scoping) with strict query-level isolation so one tenant cannot read, modify, or leak another tenant's records.
2. **Subscription Plans & Feature Gating:** Super Admin plan-management workflow where individual modules/features can be toggled on/off per subscription plan, dynamically controlling BOTH backend API authorization and frontend UI access for each tenant.
3. **Clean Database & API Design:** normalized, well-indexed schema with clear relationships, input validation, centralized error handling, clean RESTful endpoint conventions.
4. **Authentication & Role Control:** secure JWT authentication and RBAC separating Super Admin from Tenant Admin and standard Tenant User.
5. **Lightweight Frontend:** simple UI demonstrating Super Admin plan/feature toggles, tenant login/switching, tenant-scoped operations.

**AI policy:** any AI tool or open-source library may be used, but the candidate is fully accountable for code quality, security, and understanding every line.

**Deliverables (reply to the email):**
1. GitHub repos for Backend and Frontend, each with a clear README.md (schema overview + setup steps).
2. Live Frontend URL (Vercel, Render, or Netlify).
3. Live Backend API base URL (Render or Railway) + interactive API docs (Swagger/OpenAPI or Postman collection link).
4. Test credentials: 1 Super Admin + at least 2 separate Tenant accounts on DIFFERENT subscription plans.

**Deadline:** Sunday, 6 December 2026, 11:20 PM (23:20) Bangladesh Standard Time (UTC+6). Also: reply to the email to confirm receipt.

**Next stage:** live interview with camera on and screen share of the local codebase; all questions are about this project.

---

## 3. Tech stack (fixed)

| Area | Choice |
|---|---|
| Runtime | Node.js (LTS), **TypeScript** (`strict: true`, no `any` unless commented why), compiled with `tsc` to `dist/`, dev runner `tsx` |
| Framework | Express.js |
| Database | PostgreSQL |
| ORM | **Prisma 6.x** with `provider = "prisma-client-js"` |
| IDs | `String @id @default(uuid())` (no `@db.Uuid`) |
| Auth | `jsonwebtoken`, `bcryptjs` |
| Validation | `zod` |
| Security | `helmet`, `cors`, `express-rate-limit` |
| Misc | `dotenv`, `morgan` |
| Docs | `swagger-ui-express`, `swagger-jsdoc` |
| Dev/test | `typescript`, `tsx`, `@types/*` packages, `jest` + `ts-jest`, `supertest` |

**Do NOT:** use plain `.js` source files (everything in `src/`, `prisma/seed.ts`, `tests/` is `.ts`), the newer `prisma-client` generator, a custom Prisma `output` path, or any library outside this list without asking first.

---

## 4. Agent behavior rules (MOST IMPORTANT)

1. **Do NOT run any terminal command.** No installs, no `prisma` commands, no migrations, no seeding, no starting servers, no tests, no background processes. The candidate runs everything manually. Only create/edit files.
2. Do only the task requested in the current prompt, one step at a time. Do not add features beyond this brief.
3. Do not modify files outside the stated scope. In particular **never change `prisma/schema.prisma` unless the prompt says so**; if a change seems needed, say so and stop.
4. Write simple, readable code. Comments explain WHY, not what. Small files, one responsibility each.
5. Never hardcode secrets. Use `.env`; keep `.env.example` updated with placeholder values.
6. Do not claim code is tested, validated, or working. You cannot run it. Say "unverified; the candidate will run it".
7. If something is ambiguous or you are unsure, do not guess silently: state the doubt in your final answer.
8. TypeScript rules: keep types simple and readable (plain interfaces/types, Prisma-generated types, `z.infer` for Zod schemas). Avoid advanced generics and type gymnastics. Extend Express `Request` through one declaration file (`src/types/express.d.ts`) for `req.user`, `req.tenantId`, `req.tenant`, `req.db`. Do not edit `tsconfig.json` unless the prompt says so.
9. At the end of every task output: (a) files created/changed, (b) exact commands the candidate must run manually, in order, (c) anything you were unsure about or deviated from.

---

## 5. Architecture decisions (fixed)

### 5.1 Tenant isolation
- **Shared database, shared schema.** Tenant-scoped tables carry a `tenantId` column.
- The tenant identity comes **ONLY from the verified JWT** (`tenantId` claim set at login). **Never trust** a `tenantId` from request body, params, or query.
- **SUPER_ADMIN** has `tenantId = null`. Only a SUPER_ADMIN may act inside a tenant by sending header `X-Tenant-ID: <tenantId>` ("tenant switching"). For any other role this header is ignored or rejected (403).
- `src/utils/tenantDb.ts` exposes `getTenantDb(tenantId)`: a Prisma Client extension (`$extends`, `query` override) for tenant-scoped models (`Project`, `Task`) that automatically:
  - adds `tenantId` to `where` on find/count/aggregate/update/updateMany/delete/deleteMany operations;
  - injects `tenantId` into `data` on create/createMany.
  Typing note: the extended client's type is inferred; export it as `type TenantDb = ReturnType<typeof getTenantDb>` and use that for `req.db`. Comment its limits (e.g. raw queries and unique-lookups need care; for `findUnique`/`update`/`delete` by id use `findFirst`/`updateMany`/`deleteMany` patterns, or an explicit pre-check, so the tenant filter can be applied).
- `resolveTenant` middleware sets `req.tenantId`, `req.tenant`, and `req.db = getTenantDb(req.tenantId)`. Controllers/services use `req.db` for tenant data and **never the raw global prisma client**.
- Accessing a record that belongs to another tenant returns **404** (not 403) so its existence is not leaked.
- Defense in depth at DB level: `Task (projectId, tenantId)` is a composite FK to `Project (id, tenantId)`.
- Known limitation: the same-tenant check for `Task.assignee` (and `Project.createdBy` if it stayed a simple FK) is enforced in the **service layer**. Document this in the README.

### 5.2 Middleware chain (tenant routes, in this order)
`authenticate` -> `resolveTenant` -> `requireRole(...)` -> `requireFeature('<key>')` -> `validate(zodSchema)` -> controller

- `authenticate`: verify Bearer JWT, load user, reject inactive users (401).
- `resolveTenant`: see above; reject if tenant missing or `isActive = false` (403).
- `requireRole`: allowed-roles check (403).
- `requireFeature(key)`: checks that the tenant's plan has this feature enabled (403 with clear message if not).
- `validate`: Zod validation of body/query/params (400).

### 5.3 Feature gating
- Data path: `Tenant.planId` -> `PlanFeature(planId, featureId, enabled)` -> `Feature.key`.
- `src/utils/featureCache.ts`: in-memory `Map` keyed by `planId` holding the set of enabled feature keys. Loaded lazily from DB.
- When Super Admin changes plan features (or a tenant's plan changes), **invalidate the cache** for the affected plan so the change is immediate.
- Comment: with multiple server instances this cache must move to Redis (with pub/sub or short TTL for invalidation).
- `GET /api/me` returns the user, tenant, plan name, and the list of ENABLED feature keys, which the frontend uses to show/hide menus.

### 5.4 Auth
- `POST /api/auth/login` body `{ email, password, tenantSlug? }`. Tenant users must send `tenantSlug` (emails are unique per tenant, not globally). Super Admin logs in without it.
- Same generic error message for "user not found" and "wrong password". Reject inactive user or inactive tenant.
- JWT payload: `{ sub: userId, role, tenantId }`. Expiry from env (default `1d`). Secret from env.
- bcryptjs cost 10-12.

### 5.5 Security basics
`helmet`, `cors` (allowed origins from env), `express-rate-limit` (stricter on login), `morgan`, JSON body limit 1mb, parameterized access only (Prisma), no stack traces in production responses.

---

## 6. Database schema summary

The schema file **already exists at `prisma/schema.prisma`**. Do not recreate or change it unless told to.

| Model | Table | Scope | Notes |
|---|---|---|---|
| Plan | plans | GLOBAL | name unique, priceCents (Int) |
| Feature | features | GLOBAL | key unique (`projects`, `tasks`, `analytics`, `export`) |
| PlanFeature | plan_features | GLOBAL | composite PK (planId, featureId), `enabled` Boolean |
| Tenant | tenants | GLOBAL | slug unique, planId (Restrict), isActive |
| User | users | TENANT | tenantId nullable (SUPER_ADMIN), `@@unique([tenantId, email])`, `@@unique([id, tenantId])` |
| Project | projects | TENANT | tenantId required, createdById, `@@unique([id, tenantId])` |
| Task | tasks | TENANT | composite FK (projectId, tenantId) -> Project, assigneeId optional (SetNull), status enum |

Enums: `Role` = SUPER_ADMIN, TENANT_ADMIN, TENANT_USER. `TaskStatus` = TODO, IN_PROGRESS, DONE.

Known limitations to document in the README:
- Postgres treats NULLs as distinct, so email uniqueness among SUPER_ADMIN users (`tenantId = null`) is enforced in application logic.
- Same-tenant membership of `Task.assignee` is enforced in the service layer (a composite FK cannot SetNull without nulling the required `tenantId`).

---

## 7. Roles and permissions

| Capability | SUPER_ADMIN | TENANT_ADMIN | TENANT_USER |
|---|---|---|---|
| Manage plans, features, tenants (`/api/admin/*`) | Yes | No | No |
| Use `X-Tenant-ID` to act inside a tenant | Yes | No | No |
| Manage users of own tenant (`/api/users`) | No (uses X-Tenant-ID) | Yes | No |
| Projects/Tasks CRUD in own tenant (if feature enabled) | Yes (via X-Tenant-ID) | Yes | Yes |
| Delete projects | Yes | Yes | No |
| Analytics / Export (if feature enabled) | Yes | Yes | Yes |

---

## 8. API endpoints (prefix `/api`)

**Auth**
- `POST /api/auth/login`
- `GET /api/me`

**Super Admin only**
- `GET, POST /api/admin/plans`
- `GET, PATCH, DELETE /api/admin/plans/:id` (delete blocked if a tenant uses it -> 409)
- `GET /api/admin/features`
- `PUT /api/admin/plans/:id/features` body: `[{ featureKey, enabled }]` (invalidates feature cache)
- `GET, POST /api/admin/tenants`
- `PATCH /api/admin/tenants/:id` (change plan, activate/deactivate; invalidates cache when plan changes)

**Tenant Admin**
- `GET, POST /api/users`
- `PATCH, DELETE /api/users/:id` (always scoped to own tenant)

**Tenant-scoped, feature-gated**
- `/api/projects` CRUD (feature `projects`)
- `/api/tasks` CRUD (feature `tasks`), filters `?projectId`, `?status`, pagination `?page`, `?limit`
- `GET /api/projects/stats` (feature `analytics`): counts of projects and tasks by status
- `GET /api/projects/export` (feature `export`): CSV of the tenant's projects

Other: `GET /api/health`, Swagger UI at `/api/docs`, raw OpenAPI JSON at `/api/docs.json`.

---

## 9. Response and error format

Success: `{ "success": true, "data": ... }` (lists add `"meta": { page, limit, total }`).

Error (always this shape, from ONE centralized error handler):
```json
{ "success": false, "error": { "code": "FEATURE_DISABLED", "message": "Human readable text", "details": null } }
```

| Status | When |
|---|---|
| 400 | Zod validation failure |
| 401 | Missing/invalid/expired token, bad credentials |
| 403 | Role not allowed, feature disabled, inactive tenant, `X-Tenant-ID` by non-super-admin |
| 404 | Not found, including records of another tenant |
| 409 | Unique violation (Prisma P2002), plan in use |
| 500 | Unexpected (no stack trace in production) |

Use an `AppError` class, an `asyncHandler` wrapper, and map Prisma errors (P2002 -> 409, P2025 -> 404) and JWT errors (-> 401) in the handler.

---

## 10. Folder structure

```
multi-tenant-saas-backend/
  prisma/
    schema.prisma        (exists, do not edit unless told)
    seed.ts
  src/
    config/              env.ts, prisma.ts
    types/               express.d.ts
    middleware/          authenticate.ts, resolveTenant.ts, requireRole.ts,
                         requireFeature.ts, validate.ts, errorHandler.ts, notFound.ts
    modules/
      auth/              routes, controller, service, schema
      admin/             plans, features, tenants (routes, controller, service, schema)
      users/
      projects/
      tasks/
    utils/               AppError.ts, asyncHandler.ts, tenantDb.ts, featureCache.ts
    docs/                swagger.ts
    app.ts               (builds the Express app, exported for tests)
    server.ts            (starts listening)
  tests/                 isolation.test.ts, featureGating.test.ts, rbac.test.ts
  tsconfig.json, jest.config.ts
  PROJECT_CONTEXT.md
  README.md
  .env.example
  .gitignore
```

Conventions: files `camelCase.ts`; each module has `*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.schema.ts`. Controllers are thin (parse request, call service, send response). Services hold the logic and Prisma calls.

---

## 11. Seed data and test accounts

`prisma/seed.ts` (run via `tsx`, configured in `package.json` as `"prisma": { "seed": "tsx prisma/seed.ts" }`) must be **idempotent** (`upsert`). Passwords are read from env variables (names below), never hardcoded in code; `.env.example` holds placeholder demo values. The real test credentials for submission go in the README only.

- Features: `projects`, `tasks`, `analytics`, `export`
- Plans: **Basic** (projects, tasks ON; analytics, export OFF), **Pro** (all ON)
- Tenants: **Acme Corp** (slug `acme`, Basic), **Globex Inc** (slug `globex`, Pro)
- Users:
  - `superadmin@platform.test` (SUPER_ADMIN, no tenant) -> `SEED_SUPERADMIN_PASSWORD`
  - `admin@acme.test` (TENANT_ADMIN, acme), `user@acme.test` (TENANT_USER, acme) -> `SEED_ACME_PASSWORD`
  - `admin@globex.test` (TENANT_ADMIN, globex), `user@globex.test` (TENANT_USER, globex) -> `SEED_GLOBEX_PASSWORD`
- A few sample projects and tasks per tenant; every `assignee` and `createdBy` must belong to the same tenant.

---

## 12. Environment variables

| Name | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | JWT signing secret |
| `JWT_EXPIRES_IN` | e.g. `1d` |
| `PORT` | default `3000` |
| `NODE_ENV` | `development` / `production` / `test` |
| `CORS_ORIGINS` | comma-separated allowed origins |
| `SEED_SUPERADMIN_PASSWORD`, `SEED_ACME_PASSWORD`, `SEED_GLOBEX_PASSWORD` | seed demo passwords |

Tests use a separate database via `DATABASE_URL` (e.g. `saas_test`).

---

## 13. Tests to write (not run by the agent)

Jest + supertest:
1. Tenant A's token cannot GET/PATCH/DELETE Tenant B's project or task (expect 404).
2. A request body containing a different `tenantId` is ignored on create.
3. Turning a feature off for a plan makes that route return 403 for tenants on that plan; turning it on restores access.
4. TENANT_USER gets 403 on `/api/users` and `/api/admin/*`; TENANT_ADMIN gets 403 on `/api/admin/*`.
5. Only SUPER_ADMIN can use `X-Tenant-ID`.
6. Assigning a task to a user of another tenant is rejected.

---

## 14. Deployment notes

- Back-end -> **Render** (Web Service). Database -> Render Postgres or Neon.
- Build command: `npm install --include=dev && npx prisma generate && npm run build` (`build` = `tsc`; `typescript` and `@types/*` must be available at build time)
- Start command: `npx prisma migrate deploy && npm start` (`start` = `node dist/server.js`)
- npm scripts expected: `dev` (`tsx watch src/server.ts`), `build`, `start`, `test`, `typecheck` (`tsc --noEmit`)
- Set all env vars from section 12 in the host dashboard. Run the seed once against the production DB.
- Free instances sleep when idle: open the live URL once shortly before submitting/interview.
- Front-end -> Vercel (separate repo). Add the frontend URL to `CORS_ORIGINS`.

---

## 15. Progress checklist (update after each step)

- [x] Runtime dependencies installed
- [x] TypeScript setup (typescript, tsx, @types/*, tsconfig.json, npm scripts, ts-jest)
- [x] `prisma/schema.prisma` created and validated by the candidate
- [ ] Tenant-integrity hardening migration (User `@@unique([id, tenantId])`, Project.createdBy)
- [x] Seed script
- [ ] Config, utils (AppError, asyncHandler, featureCache, tenantDb)
- [ ] Auth module (login, /me) + authenticate middleware
- [ ] resolveTenant, requireRole, requireFeature, validate, errorHandler
- [ ] Super Admin API (plans, features, tenants)
- [ ] Users API
- [ ] Projects and Tasks API (+ stats, export)
- [ ] Swagger docs
- [ ] Tests written and run by the candidate
- [ ] README (schema overview, setup, credentials, design decisions, scaling)
- [ ] Deployed (backend, DB), Swagger link verified
- [ ] Submission email sent before the deadline

---

## 16. Interview talking points (keep code easy to explain)

- Why tenant comes from the JWT and never from the client.
- How `getTenantDb` forces the tenant filter, and its limits.
- Why the Task -> Project composite FK exists (DB-level guarantee).
- Why 404 instead of 403 for other tenants' records.
- How feature toggles propagate (DB -> cache invalidation -> middleware -> `/api/me` -> UI).
- Scaling: indexes on `tenantId`, pagination, Redis for the feature cache, connection pooling, optional Postgres Row-Level Security as a second defense, per-tenant rate limits.