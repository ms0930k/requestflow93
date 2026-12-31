import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { ThemeToggle } from "@/components/ui";

export const metadata: Metadata = {
  title: "Overview | RequestFlow93",
  description:
    "Clear requests. Controlled approvals. Multi-tenant organizational request management and approval platform.",
};

const PREVIEW_ROWS = [
  {
    id: "8F4A2C91B0",
    title: "Cloud CI runner quota increase",
    category: "Procurement",
    status: "Under Review",
    badgeClass:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
    dotClass: "bg-blue-600 dark:bg-blue-400",
    actor: "Carol Creator → Bob Reviewer",
  },
  {
    id: "3D91E04A72",
    title: "Q2 operations lab badge renewal",
    category: "Operations",
    status: "Accepted",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
    actor: "Approved with note",
  },
  {
    id: "7C12B85E44",
    title: "Conference travel reimbursement (v1)",
    category: "Finance",
    status: "Rejected",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
    dotClass: "bg-rose-600 dark:bg-rose-400",
    actor: "Revision v2 in Draft",
  },
];

const FEATURES = [
  {
    title: "Structured request workflows",
    body: "Enforce Draft, Under Review, Accepted, Rejected, and Cancelled transitions on the backend through a single centralized state machine.",
  },
  {
    title: "Multi-tenant organization isolation",
    body: "Scope users, categories, invitations, requests, and audit trails strictly to each company workspace derived from verified sessions.",
  },
  {
    title: "Hierarchical role-based permissions",
    body: "Separate Company Admins, Reviewers, and Creators so approvals, submissions, and administration stay cleanly divided.",
  },
  {
    title: "Request tracking & audit history",
    body: "Record every creation, edit, attachment, submission, review decision, and cancellation in an append-only chronological timeline.",
  },
  {
    title: "Revision-based resubmission",
    body: "Generate linked Draft revisions from rejected requests while preserving the original decision, reviewer note, and lineage.",
  },
  {
    title: "Private file attachments",
    body: "Validate MIME types and file sizes server-side, store files outside public static directories, and authorize every download.",
  },
];

const STEPS = [
  {
    num: "01",
    title: "Create a request",
    body: "Creators prepare a Draft with category, description, and optional supporting attachments.",
  },
  {
    num: "02",
    title: "Submit for review",
    body: "Submission locks editing and snapshots the Creator's assigned Reviewer onto the request.",
  },
  {
    num: "03",
    title: "Reviewer approves or rejects",
    body: "The assigned Reviewer accepts with an optional note or rejects with a mandatory explanation.",
  },
  {
    num: "04",
    title: "Track decision & history",
    body: "Authorized stakeholders inspect timestamps, audit events, and linked revisions if resubmitted.",
  },
];

export default async function LandingPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="font-semibold tracking-tight text-sm whitespace-nowrap"
            >
              RequestFlow93
            </Link>
            <nav
              aria-label="Primary"
              className="hidden md:flex items-center gap-5 text-sm text-[var(--fg-muted)]"
            >
              <a href="#features" className="hover:text-[var(--fg)] transition-colors">
                Features
              </a>
              <a href="#how-it-works" className="hover:text-[var(--fg)] transition-colors">
                How It Works
              </a>
              <a href="#security" className="hover:text-[var(--fg)] transition-colors">
                Security
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle />
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center h-8 px-3 text-xs font-medium rounded-md bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 whitespace-nowrap"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center h-8 px-3 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] whitespace-nowrap"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center justify-center h-8 px-3 text-xs font-medium rounded-md bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 whitespace-nowrap"
                >
                  Create Organization
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="border-b border-[var(--border)] bg-[var(--surface)]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--fg-muted)]">
                Multi-Tenant Request Governance
              </p>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
                Clear requests. Controlled approvals.
              </h1>
              <p className="text-base text-[var(--fg-muted)] max-w-xl leading-relaxed">
                RequestFlow93 gives organizations a structured workspace to
                create, review, track, and audit internal requests with
                backend-enforced role permissions and strict tenant isolation.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={user ? "/dashboard" : "/register"}
                  className="inline-flex items-center justify-center h-10 px-4 text-sm font-medium rounded-md bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 shadow-[var(--shadow-sm)] whitespace-nowrap"
                >
                  {user ? "Go to Dashboard" : "Create Organization"}
                </Link>
                {!user && (
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center h-10 px-4 text-sm font-medium rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] shadow-[var(--shadow-sm)] whitespace-nowrap"
                  >
                    Sign In
                  </Link>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div
                aria-label="Product interface preview"
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] shadow-[var(--shadow-md)] overflow-hidden"
              >
                <div className="px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between text-xs">
                  <span className="font-medium">Northstar Logistics · Review Queue</span>
                  <span className="text-[var(--fg-muted)] tabular-slashed">
                    Demo Preview
                  </span>
                </div>
                <div className="p-4 space-y-2.5">
                  {PREVIEW_ROWS.map((row) => (
                    <div
                      key={row.id}
                      className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs tabular-slashed px-1.5 py-0.5 rounded bg-[var(--surface-muted)] border border-[var(--border)]">
                            {row.id}
                          </span>
                          <span className="text-xs text-[var(--fg-muted)]">
                            {row.category}
                          </span>
                        </div>
                        <p className="text-sm font-medium truncate">{row.title}</p>
                        <p className="text-xs text-[var(--fg-muted)]">{row.actor}</p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap ${row.badgeClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${row.dotClass}`}
                          aria-hidden="true"
                        />
                        {row.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="py-14 sm:py-16 border-b border-[var(--border)]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight">
                Built for operational accountability
              </h2>
              <p className="mt-2 text-sm text-[var(--fg-muted)]">
                Every workflow rule, permission boundary, and audit event is
                enforced server-side.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {FEATURES.map((f) => (
                <div
                  key={f.title}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]"
                >
                  <h3 className="text-sm font-semibold">{f.title}</h3>
                  <p className="mt-1.5 text-sm text-[var(--fg-muted)] leading-relaxed">
                    {f.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="py-14 sm:py-16 border-b border-[var(--border)] bg-[var(--surface)]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
              <p className="mt-2 text-sm text-[var(--fg-muted)]">
                A deterministic four-stage lifecycle backed by clear role
                separation.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {STEPS.map((s) => (
                <div
                  key={s.num}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 space-y-2"
                >
                  <span className="font-mono text-xs font-semibold tabular-slashed text-[var(--fg-muted)]">
                    STEP {s.num}
                  </span>
                  <h3 className="text-sm font-semibold">{s.title}</h3>
                  <p className="text-sm text-[var(--fg-muted)] leading-relaxed">
                    {s.body}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
                <h3 className="text-sm font-semibold">Company Admin</h3>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  Registers the organization, invites team members, assigns
                  Reviewers to Creators, manages categories, and monitors audit
                  history without approving or rejecting requests.
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
                <h3 className="text-sm font-semibold">Creator</h3>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  Drafts requests, uploads private attachments, submits to their
                  assigned Reviewer, cancels eligible requests, and creates
                  linked revisions from rejected requests.
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
                <h3 className="text-sm font-semibold">Reviewer</h3>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  Evaluates submitted requests assigned to them, inspects
                  attachments, and records immutable Approved or Rejected
                  decisions with notes.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="security" className="py-14 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-4 shadow-[var(--shadow-sm)]">
              <h2 className="text-xl font-semibold tracking-tight">
                Security by architecture
              </h2>
              <p className="text-sm text-[var(--fg-muted)] max-w-3xl leading-relaxed">
                Authentication uses bcrypt password hashing and opaque SHA-256
                hashed session tokens in HTTP-only cookies with Origin/Referer
                CSRF checks. All inputs are validated with Zod, and concurrent
                status changes are guarded by atomic conditional updates
                returning HTTP 409 on conflict.
              </p>
              <p className="text-xs text-[var(--fg-muted)] max-w-3xl leading-relaxed">
                In the local offline demonstration mode, tenant and role
                isolation are enforced at the application/ORM layer with
                composite foreign keys; database-level PostgreSQL Row-Level
                Security (RLS) and restricted runtime database roles are
                enforced in the hosted PostgreSQL deployment on{" "}
                <code className="font-mono">main</code>.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--fg-muted)]">
          <div>
            <span className="font-semibold text-[var(--fg)]">RequestFlow93</span>
            <p className="mt-1">
              Multi-tenant organizational request management and approval
              platform.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a href="#features" className="hover:text-[var(--fg)]">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[var(--fg)]">
              How It Works
            </a>
            <a href="#security" className="hover:text-[var(--fg)]">
              Security
            </a>
            <Link href="/login" className="hover:text-[var(--fg)]">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-[var(--fg)]">
              Create Organization
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
