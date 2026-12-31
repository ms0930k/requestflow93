# RequestFlow93

Multi-tenant organizational request management and approval platform with hierarchical role-based access control, PostgreSQL Row-Level Security (RLS), atomic concurrency protection, and private attachment delivery.

- **Live Deployment:** [https://requestflow93.vercel.app/](https://requestflow93.vercel.app/)

## Demo Video

- **Watch Demo:** [RequestFlow93 Walkthrough Video](https://drive.google.com/file/d/1Pez1RQ5ozoXyS4YKw8iPi-SoF4hoLT9e/view?usp=sharing)

---

## 1. Project Overview

RequestFlow93 enables independent organizations (tenants) to manage internal requests through a strict backend-enforced approval lifecycle (`DRAFT` → `SUBMITTED` → `APPROVED` / `REJECTED` / `CANCELLED`), with invitation-based onboarding, Reviewer-to-Creator reporting hierarchies, revision-based resubmissions, append-only audit trails, and defense-in-depth tenant isolation.

## 2. PRD Requirements vs. Implemented Features

### 2.1 Explicitly Required in `Full_Stack_Assignment_PRD.pdf`
- **Stack & Architecture:** Next.js (App Router), TypeScript, API routes for backend logic, Zod input validation, modular separation between API handlers and business logic, and a centralized status transition validator.
- **Core Roles (2):** `Creator` (create, submit, cancel before approval) and `Reviewer` (approve or reject submitted requests).
- **Core Entities:** `User` (`id`, `role`) and `Request` (`id`, `title`, `description`, `status`, `createdBy`).
- **5-State Workflow:** `Draft`, `Submitted`, `Approved`, `Rejected`, `Cancelled` with backend-enforced role and transition rules, proper HTTP status codes, and structured error responses.

### 2.2 Optional Features Mentioned in the PRD
- **Database Persistence:** Section 9 of the PRD permits in-memory storage and marks database persistence as optional. RequestFlow93 implements full PostgreSQL persistence via Prisma.

### 2.3 Additional Features Implemented Beyond the PRD
- **Multi-Tenant Organizations & `COMPANY_ADMIN` Role:** Independent `Organization` tenants, atomic company registration, invitation-based onboarding (`CREATOR`/`REVIEWER`), and a `COMPANY_ADMIN` role managing users, Reviewer-to-Creator assignments, and categories.
- **Authentication, Sessions & CSRF:** Email/username + password authentication (`bcrypt` 6.0.0), database-backed HTTP-only session cookies, and Origin/Referer CSRF protection.
- **PostgreSQL RLS & Privilege Separation:** `ENABLE` + `FORCE ROW LEVEL SECURITY` on all 7 tables, transaction-local `set_config` context (`withTenantContext`), `SECURITY DEFINER` pre-tenant functions, and restricted `rf93_app` runtime role (`NOBYPASSRLS`, no DDL, append-only `RequestHistory`).
- **Categories, Reviewer Notes & Revisions:** Organization-scoped request categories, mandatory non-whitespace rejection notes, Reviewer snapshotting on submission, linked `DRAFT` revisions (`previousRequestId`, `revisionNumber`), and append-only `RequestHistory` audit trails.
- **Concurrency & Private Attachments:** Atomic conditional `updateMany` returning HTTP `409` on concurrent transitions, and Cloudinary `type: "private"` attachments under `requestflow93/<orgId>/<reqId>` with 5-minute signed download URLs.
- **UI & Automated Testing:** Monochromatic light/dark theme UI, search/filter/pagination, confirmation dialogs, 26 Vitest tests, and 2 Playwright E2E journeys.

## 3. Technology Stack

- **Framework:** Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript `^5` (strict mode)
- **Styling:** Tailwind CSS `4.3.3`
- **Backend:** Next.js Route Handlers
- **Database & ORM:** Neon PostgreSQL + Prisma `6.19.3`
- **Validation:** Zod `4.6.7`
- **Authentication:** `bcrypt` `6.0.0` + PostgreSQL-backed HTTP-only session cookies
- **File Storage:** Cloudinary `2.5.1` (`type: "private"`)
- **Testing:** Vitest `3.2.7` + Playwright `1.66.1`
- **Deployment Target:** Vercel

## 4. Role & Permission Matrix

| Capability | `COMPANY_ADMIN` | `REVIEWER` | `CREATOR` |
| --- | :---: | :---: | :---: |
| View organization-wide requests & audit history | Yes | Assigned non-draft only | Own requests only |
| Invite `CREATOR` and `REVIEWER` accounts | Yes | No | No |
| Assign / reassign a Creator's Reviewer | Yes | No | No |
| Create, rename, activate/deactivate categories | Yes | No | No |
| Create, edit, submit, cancel, and revise requests | No | No | Own requests only |
| Upload / remove attachments on owned `DRAFT` | No | No | Own `DRAFT` only |
| Approve / reject assigned `SUBMITTED` requests | No | Assigned only | No |
| Access private `DRAFT` requests of others | Yes (read-only) | No | No |

## 5. Architecture, Database Schema & Lifecycle

### Architecture Overview

```mermaid
flowchart LR
  Client["Browser / Next.js UI"] -->|HTTPS + HTTP-only Cookie| Routes["Next.js Route Handlers"]
  Routes -->|Zod Validation| Validation["src/lib/validation.ts"]
  Routes -->|Session & CSRF| Auth["src/lib/auth.ts"]
  Routes -->|State Machine| Workflow["src/lib/workflow.ts"]
  Routes -->|withTenantContext| DB["Prisma Client (rf93_app)"]
  DB -->|SET LOCAL app.* + RLS| Neon["Neon PostgreSQL"]
  Routes -->|Private Upload / Signed URL| Cloud["Cloudinary (requestflow93/)"]
```

### Database ER Diagram

```mermaid
erDiagram
  Organization ||--o{ User : has
  Organization ||--o{ Category : owns
  Organization ||--o{ Invitation : issues
  Organization ||--o{ Request : scopes
  Organization ||--o{ RequestHistory : logs
  User ||--o{ Session : holds
  User ||--o{ User : "reviews (reviewerId)"
  User ||--o{ Request : "creates (creatorId)"
  User ||--o{ Request : "reviews (reviewerId)"
  Category ||--o{ Request : categorizes
  Request ||--o| Request : "revises (previousRequestId)"
  Request ||--o{ RequestHistory : records
```

### Request Lifecycle

```mermaid
stateDiagram-v2
  [*] --> DRAFT: Creator creates draft
  DRAFT --> SUBMITTED: Creator submits (assigned Reviewer snapshotted)
  DRAFT --> CANCELLED: Creator cancels
  SUBMITTED --> APPROVED: Assigned Reviewer approves (optional note)
  SUBMITTED --> REJECTED: Assigned Reviewer rejects (mandatory note)
  SUBMITTED --> CANCELLED: Creator cancels
  APPROVED --> [*]
  REJECTED --> [*]
  CANCELLED --> [*]
  note right of REJECTED
    Create Revision spawns a new linked
    DRAFT (v2+) without mutating the original
  end note
```

## 6. Security Architecture

### Multi-Tenant Isolation & PostgreSQL RLS
- Migrations `0002_rls_and_security` and `0003_fix_accept_invitation` enable and force Row-Level Security (`ENABLE` + `FORCE ROW LEVEL SECURITY`) on `Organization`, `User`, `Session`, `Invitation`, `Category`, `Request`, and `RequestHistory`.
- Every protected request executes inside `withTenantContext(user, fn)` (`src/lib/db.ts`), which sets transaction-local settings via `set_config('app.organization_id' | 'app.user_id' | 'app.user_role', ..., true)`. Settings are automatically cleared on commit/rollback so connection pooling cannot leak context.
- When `app.organization_id` is absent, RLS policies default-deny all rows.
- Pre-tenant operations (login, session lookup, company registration, invitation lookup/acceptance) execute through 7 narrow `SECURITY DEFINER` PostgreSQL functions with `SET search_path = public, pg_temp`, `REVOKE ALL FROM PUBLIC`, and `GRANT EXECUTE ... TO rf93_app`. No permissive `USING (true)` policies exist.

### Restricted Runtime Role & Privilege Separation
- `NEON_CONNECTION_STRING` (privileged `neondb_owner`) is used **only** for Prisma CLI migrations.
- `NEON_RUNTIME_CONNECTION_STRING` connects as `rf93_app` (`NOSUPERUSER`, `NOBYPASSRLS`, `NOCREATEDB`, `NOCREATEROLE`, `NOINHERIT`, no DDL privileges, and `SELECT`/`INSERT` only on `RequestHistory` with no `UPDATE`, `DELETE`, or `TRUNCATE`).
- `src/lib/db.ts` strictly requires `NEON_RUNTIME_CONNECTION_STRING` and never falls back to `NEON_CONNECTION_STRING`.

### Authentication, Sessions & Invitations
- Passwords hashed with `bcrypt` (`12` rounds, 72-byte limit validated by Zod).
- Session tokens are 256-bit cryptographically random opaque values; only SHA-256 hashes are stored in `Session`, with raw tokens stored in `httpOnly`, `SameSite=Lax`, `Secure` (in production) cookies.
- State-changing requests validate `Origin`/`Referer` headers (`assertCsrf`).
- Invitations store SHA-256 token hashes, are single-use (`consumedAt` atomic check) and time-limited (7 days), and bind `organizationId`, `role`, and `assignedReviewerId` server-side.

### Concurrency Protection, Revisions, Audit & Attachments
- **Concurrency:** `transitionRequestStatus` (`src/lib/requests.ts`) executes an atomic `tx.request.updateMany` conditioned on `id`, `organizationId`, current `status`, and actor ownership inside a transaction, returning HTTP `409` if `count !== 1`.
- **Revisions:** Only `REJECTED` requests can spawn a new `DRAFT` revision (`previousRequestId`, `revisionNumber + 1`), leaving the original `REJECTED` record immutable.
- **Audit Trail:** `RequestHistory` records every lifecycle and attachment event transactionally.
- **Attachments:** Validated on the server (max 4 MB, max 5 per request, allowlisted document/image MIME types), uploaded to Cloudinary under `requestflow93/<organizationId>/<requestId>` with `type: "private"`, downloaded via 5-minute signed URLs after authorization, and never deleted from Cloudinary while referenced by any revision.

## 7. API Endpoint Reference

| Method & Path | Access | Purpose |
| --- | --- | --- |
| `POST /api/auth/register` | Public | Atomically create organization, `COMPANY_ADMIN`, default categories, and session |
| `POST /api/auth/login` | Public | Authenticate via email or username + password |
| `POST /api/auth/logout` | Authenticated | Invalidate current session and clear cookie |
| `GET /api/auth/me` | Authenticated | Return current authenticated user and organization |
| `GET /api/invitations` | `COMPANY_ADMIN` | List organization invitations |
| `POST /api/invitations` | `COMPANY_ADMIN` | Create invitation for `CREATOR` or `REVIEWER` and return shareable link |
| `GET /api/invitations/accept` | Public (token) | Validate invitation token metadata for onboarding UI |
| `POST /api/invitations/accept` | Public (token) | Consume invitation, create user, and start session |
| `GET /api/users` | `COMPANY_ADMIN`, `REVIEWER` | List org users (Admin) or assigned Creators (Reviewer) |
| `PATCH /api/users/:id/reviewer` | `COMPANY_ADMIN` | Assign or reassign a Creator's Reviewer |
| `GET /api/categories` | Authenticated | List active categories (`?includeInactive=true` for Admin) |
| `POST /api/categories` | `COMPANY_ADMIN` | Create organization category |
| `PATCH /api/categories/:id` | `COMPANY_ADMIN` | Rename or activate/deactivate category |
| `GET /api/requests` | Authenticated | Role-scoped listing with `search`, `status`, `categoryId`, `page`, `pageSize` |
| `POST /api/requests` | `CREATOR` | Create new `DRAFT` request |
| `GET /api/requests/:id` | Authorized | Fetch single request detail |
| `PATCH /api/requests/:id` | Owning `CREATOR` | Edit owned `DRAFT` request |
| `POST /api/requests/:id/transition` | Authorized Actor | Transition status via centralized state machine with concurrency lock |
| `POST /api/requests/:id/revise` | Owning `CREATOR` | Create linked `DRAFT` revision from `REJECTED` request |
| `GET /api/requests/:id/history` | Authorized | Retrieve chronological audit trail |
| `GET /api/requests/:id/revisions` | Authorized | Retrieve ordered revision lineage |
| `POST /api/requests/:id/attachments` | Owning `CREATOR` | Upload private attachment to owned `DRAFT` |
| `GET /api/requests/:id/attachments` | Authorized | Redirect (`302`) or return (`?mode=json`) 5-minute signed download URL |
| `DELETE /api/requests/:id/attachments` | Owning `CREATOR` | Remove attachment from owned `DRAFT` (reference-safe Cloudinary delete) |

## 8. Environment Variables

Copy `.env.example` to `.env` and populate:

```env
NEON_CONNECTION_STRING=          # Privileged Neon connection (Prisma CLI migrations only)
NEON_RUNTIME_CONNECTION_STRING=  # Restricted rf93_app connection (runtime queries)
CLOUDINARY_CLOUD_NAME=           # Cloudinary cloud name
CLOUDINARY_API_KEY=              # Folder-scoped RequestFlow93 API key
CLOUDINARY_API_SECRET=           # RequestFlow93 API secret
APP_BASE_URL=                    # Base URL for invitation links & CSRF origin check (e.g. http://localhost:3000)
```

Optional variables:
- `TEST_DATABASE_URL`: Dedicated test database URL for Vitest integration tests (defaults to `NEON_CONNECTION_STRING` with `?schema=rf93_test`).
- `DEMO_SEED_PASSWORD`: Required (min 8 chars) when running `npm run db:seed`.

## 9. Local Setup, Migrations & Provider Configuration

1. **Install dependencies & generate Prisma Client:**
   ```bash
   npm install
   npx prisma generate
   ```
2. **Apply database migrations (using `NEON_CONNECTION_STRING`):**
   ```bash
   npx prisma migrate deploy
   ```
3. **Configure restricted `rf93_app` login password in Neon SQL Editor:**
   ```sql
   ALTER ROLE rf93_app WITH LOGIN PASSWORD '<strong-generated-password>';
   ```
   Set `NEON_RUNTIME_CONNECTION_STRING` in `.env` using the `rf93_app` credentials.
4. **Configure folder-scoped Cloudinary permissions (`requestflow93` folder only):**
   ```powershell
   .\scripts\setup-cloudinary-folder-role.ps1 -FolderId "<requestflow93-folder-id>"
   ```
   The script securely prompts for root Cloudinary credentials without storing them and assigns `cld::role::folder::manager` on the `requestflow93` folder only.
5. **Optional demo seed (non-production only):**
   ```bash
   npm run db:seed
   ```
6. **Start development server:**
   ```bash
   npm run dev
   ```

## 10. Testing & Verified Results

Commands:
```bash
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium   # first-time browser setup
npm run test:e2e
```

Actual verified results after the final code/dependency changes:
- `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors)
- `npm run lint` (`eslint`): **Passed** (0 errors, 0 warnings)
- `npx vitest run`: **26/26 passed** across 5 test files:
  - `tests/unit/workflow.test.ts`: **7 passed** (state transitions, roles, ownership, notes, cross-tenant)
  - `tests/unit/validation-and-auth.test.ts`: **6 passed** (Zod schemas, `bcrypt` 6.0.0 `$2b$12$` compatibility, expiration, attachment validation)
  - `tests/integration/routes.test.ts`: **7 passed** (Route Handler HTTP contracts with mocked DB & Cloudinary)
  - `tests/integration/database.test.ts`: **2 passed** (live Neon `rf93_test` schema: concurrent Approve vs Cancel `409` lock, cross-tenant isolation, revision preservation)
  - `tests/integration/security.test.ts`: **4 passed** (live Neon `rf93_test` schema as `rf93_app`: role privilege limits, RLS default-deny & pool isolation, role-level RLS, SQL injection literal handling)
- `npm run build` (`prisma generate && next build`): **Passed**
- `npx playwright test --reporter=list`: **2/2 passed** (against production `next start`, `rf93_app` Neon connection, and live Cloudinary):
  - `full multi-tenant lifecycle: register, invite, submit, reject, revise, approve, theme toggle, and isolation`: **Passed** (42.6s)
  - `live private attachment upload, authorized download, and unauthorized access block`: **Passed** (14.6s)

## 11. Vercel Deployment

1. Add `NEON_RUNTIME_CONNECTION_STRING`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, and `APP_BASE_URL` to Vercel Project Settings (do not set `NEON_CONNECTION_STRING` in runtime env unless running migrations in CI).
2. Run `npx prisma migrate deploy` against your production Neon database using `NEON_CONNECTION_STRING`.
3. Deploy with Vercel's default Next.js build (`npm run build` runs `prisma generate && next build`).

## 12. Assumptions, Deviations & Known Limitations

- **Cancellation Scope Deviation:** PRD User Story 4 states *"Request can be cancelled only if not Approved."* RequestFlow93 restricts cancellation to `DRAFT` and `SUBMITTED` states only; `REJECTED`, `APPROVED`, and `CANCELLED` are terminal, and rejected requests are addressed via new linked `DRAFT` revisions rather than cancelling a completed review.
- **Local Infrastructure Deviation:** PRD Section 8 states *"Application should run locally without additional infrastructure"* (with in-memory storage permitted). Because RequestFlow93 implements PostgreSQL persistence, RLS, and private file storage, **Neon PostgreSQL** (`NEON_CONNECTION_STRING` and `NEON_RUNTIME_CONNECTION_STRING`) and **Cloudinary** credentials are required for local execution.
- **Frontend Status Labels:** Backend enum values remain `DRAFT`, `SUBMITTED`, `APPROVED`, `REJECTED`, and `CANCELLED`; the UI displays `Draft`, `Under Review`, `Accepted`, `Rejected`, and `Cancelled`.
- **One Organization per User & Role Separation:** Each user belongs to exactly one organization; `COMPANY_ADMIN` cannot approve, reject, or create employee requests.
- **Reviewer Assignment & Snapshotting:** Creators must have an assigned Reviewer before submission; submitted requests retain their original Reviewer even if the Creator is later reassigned.
- **Manual Invitation Sharing:** Invitation links are copied and shared manually by the Company Admin without an external email delivery provider.
- **Attachment Size Limit:** Capped at 4 MB per file (max 5 files per request) to stay within Vercel's 4.5 MB serverless function request body limit.

## 13. Remaining Dependency Advisories & Assessed Impact

- **`npm audit --omit=dev`:** **4 high, 0 critical, 0 moderate, 0 low** (`prisma`, `@prisma/config`, `effect`, `deepmerge-ts` — tied to `prisma@6.19.3`, SemVer-major fix in `prisma@8.0.1`).
  - *Assessed impact:* Low — `prisma` is a `devDependency` CLI used only at build/migration time, not in runtime request handlers.
- **`npm audit` (all dependencies):** **7 total** (same 4 `prisma@6.19.3` advisories + 3 dev-only `vitest@3.x` / `tinypool` / `@vitest/mocker` advisories, SemVer-major fix in `vitest@5.1.2`).
  - *Assessed impact:* None on production runtime — `vitest` is never bundled or deployed.
