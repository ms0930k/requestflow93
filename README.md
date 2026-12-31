# RequestFlow93 (`local-demo`)

Self-contained, offline-capable local demonstration branch of **RequestFlow93** — a multi-tenant organizational request management and approval platform built with Next.js App Router, TypeScript, Prisma, embedded SQLite, and private local filesystem storage.

## Demo Video

- **Watch Demo:** [RequestFlow93 Walkthrough Video](https://drive.google.com/file/d/1Pez1RQ5ozoXyS4YKw8iPi-SoF4hoLT9e/view?usp=sharing)

> **Production Branch:** See the [`main`](../../tree/main) branch for the production-oriented implementation using Neon PostgreSQL (with Row-Level Security and restricted `rf93_app` role privilege separation), Cloudinary private attachment storage, and Vercel deployment.

---

## 1. Purpose of `local-demo` & PRD Compliance

The original assignment PRD (`Full_Stack_Assignment_PRD.pdf`) specifies that the application should *"run locally without additional infrastructure"* (with in-memory storage permitted). The `local-demo` branch fulfills that requirement with **zero cloud accounts, zero `.env` files, zero Docker, and zero external network dependencies** at runtime.

### Explicitly Required in the PRD
- Next.js (App Router) & TypeScript.
- API routes for backend logic, Zod input validation, and a centralized status transition validator.
- `Creator` (create, submit, cancel before approval) and `Reviewer` (approve or reject submitted requests) roles.
- `Draft`, `Submitted`, `Approved`, `Rejected`, and `Cancelled` workflow states with backend-enforced authorization and structured HTTP error responses.

### Optional in the PRD
- Database persistence (PRD Section 9 permits in-memory storage; `local-demo` uses embedded **SQLite** via Prisma).

### Additional Features Preserved on `local-demo`
- Multi-tenant `Organization` isolation, atomic company registration, and `COMPANY_ADMIN` role.
- Email/username + password authentication (`bcrypt` 6.0.0), database-backed HTTP-only session cookies, and Origin/Referer CSRF checks.
- Single-use, time-limited invitation links and Reviewer-to-Creator reporting hierarchy (with Reviewer snapshotting on submission).
- Organization-scoped categories, mandatory non-whitespace rejection notes, linked `DRAFT` revisions (`previousRequestId`, `revisionNumber`), and append-only `RequestHistory` audit trails.
- Atomic conditional `updateMany` concurrency protection (HTTP `409`).
- Private local attachment storage outside `public/` with authenticated streaming.
- Light and dark themes, search/filter/pagination, confirmation dialogs, Vitest tests, and Playwright E2E tests.

---

## 2. Quick Local Setup (No `.env` Required)

```bash
npm ci
npm run setup
npm run dev
```

Open `http://localhost:3000`.

### Optional Demo Seed & Reset

```bash
npm run db:seed    # Seeds 2 isolated demo organizations (Northstar Logistics & Meridian Labs)
npm run db:reset   # Resets the local SQLite database (prisma/local-demo.db)
```

**Local Demo Credentials** (offline `local-demo` database only; default password `DemoPass123!`, or set `DEMO_SEED_PASSWORD`):

| Organization | Role | Email | Username | Password |
| --- | --- | --- | --- | --- |
| Northstar Logistics | `COMPANY_ADMIN` | `admin@northstar.local` | `northstar_admin` | `DemoPass123!` |
| Northstar Logistics | `REVIEWER` | `reviewer@northstar.local` | `northstar_reviewer` | `DemoPass123!` |
| Northstar Logistics | `CREATOR` | `creator@northstar.local` | `northstar_creator` | `DemoPass123!` |
| Meridian Labs | `COMPANY_ADMIN` | `admin@meridian.local` | `meridian_admin` | `DemoPass123!` |
| Meridian Labs | `REVIEWER` | `reviewer@meridian.local` | `meridian_reviewer` | `DemoPass123!` |
| Meridian Labs | `CREATOR` | `creator@meridian.local` | `meridian_creator` | `DemoPass123!` |

---

## 3. Architecture: `local-demo` vs. `main`

| Capability | `local-demo` (Offline Demo) | `main` (Production) |
| --- | --- | --- |
| **Database** | Embedded SQLite (`prisma/local-demo.db`) | Neon PostgreSQL |
| **Tenant Isolation** | Application-level Prisma scoping + composite `(id, organizationId)` FKs | Application scoping + PostgreSQL `ENABLE` & `FORCE ROW LEVEL SECURITY` + `withTenantContext` |
| **DB Privilege Separation** | Single local SQLite file | Privileged migration role (`neondb_owner`) vs. restricted runtime role (`rf93_app`, `NOBYPASSRLS`) |
| **Attachment Storage** | Private local filesystem (`storage/attachments/<orgId>/<reqId>/<uuid>`) | Cloudinary (`type: "private"`, 5-minute signed URLs) |
| **External Dependencies** | None (system fonts, zero cloud keys) | Neon PostgreSQL, Cloudinary |

---

## 4. Application-Level Authorization & Storage

- **Tenant & Role Isolation:** SQLite does not support PostgreSQL Row-Level Security. All protected routes and services (`src/lib/requests.ts`, `src/app/api/**`) derive `organizationId`, `userId`, and `role` exclusively from verified server-side sessions and scope every Prisma query and mutation accordingly.
- **Private Local Attachments:** Uploaded files are stored in `storage/attachments/` (outside `public/` and gitignored) using server-generated UUID filenames (`src/lib/storage.ts`), preventing path traversal and unauthorized direct static access. Files are streamed via `GET /api/requests/:id/attachments` only after session, tenant, and role authorization, and are deleted from disk only when no revision references them.

---

## 5. Testing & Verified Results

Commands:
```bash
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium   # first-time browser setup
npm run test:e2e
```

Actual verified results on `local-demo`:
- `npm run typecheck`: **Passed** (0 errors)
- `npm run lint`: **Passed** (0 errors, 0 warnings)
- `npx vitest run`: **25/25 passed** across 5 files:
  - `tests/unit/workflow.test.ts`: **7 passed**
  - `tests/unit/validation-and-auth.test.ts`: **6 passed**
  - `tests/integration/routes.test.ts`: **7 passed** (mocked DB & local storage)
  - `tests/integration/database.test.ts`: **2 passed** (isolated temp SQLite DB: concurrent Approve vs Cancel `409` lock, cross-tenant isolation, revision preservation)
  - `tests/integration/security.test.ts`: **3 passed** (isolated temp SQLite DB & temp storage: tenant/role isolation, path traversal prevention, SQL injection literal handling)
- `npm run build` (`prisma generate && next build`): **Passed**
- `npx playwright test --reporter=list`: **2/2 passed** (22.8s, offline local SQLite + local storage):
  - `full multi-tenant lifecycle: register, invite, submit, reject, revise, approve, theme toggle, and isolation`: **Passed**
  - `live private attachment upload, authorized download, and unauthorized access block`: **Passed**

---

## 6. Assumptions & Known Limitations

- **Cancellation Scope:** PRD User Story 4 states *"Request can be cancelled only if not Approved."* RequestFlow93 restricts cancellation to `DRAFT` and `SUBMITTED` states only; `APPROVED`, `REJECTED`, and `CANCELLED` are terminal, and rejected requests produce new linked `DRAFT` revisions (`v2+`) without mutating the original `REJECTED` request.
- **No PostgreSQL RLS on `local-demo`:** Database-level RLS and database-role privilege separation (`rf93_app`) are production-only capabilities on `main`.
- **Manual Invitation Sharing:** Invitation links are copied and shared manually without an email provider.
