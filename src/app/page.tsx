import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { BrandMark, btnClass } from "@/components/brand";
import { ThemeToggle } from "@/components/ui";
import {
  HeroDashboardPreview,
  InteractiveWorkflow,
} from "@/components/LandingInteractive";

export const metadata: Metadata = {
  title: "Overview | RequestFlow93",
  description:
    "Clear requests. Controlled approvals. Multi-tenant organizational request management and approval platform.",
};

export default async function LandingPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-md transition-colors duration-300">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="inline-flex items-center gap-2 font-semibold tracking-tight text-sm whitespace-nowrap"
            >
              <BrandMark className="h-5 w-5" />
              <span>RequestFlow93</span>
            </Link>
            <nav
              aria-label="Primary"
              className="hidden md:flex items-center gap-5 text-sm text-[var(--fg-muted)]"
            >
              <a
                href="#features"
                className="hover:text-[var(--fg)] transition-colors"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                className="hover:text-[var(--fg)] transition-colors"
              >
                How It Works
              </a>
              <a
                href="#security"
                className="hover:text-[var(--fg)] transition-colors"
              >
                Security
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle />
            {user ? (
              <Link href="/dashboard" className={btnClass("primary", "sm")}>
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link href="/login" className={btnClass("secondary", "sm")}>
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className={`hidden sm:inline-flex ${btnClass("primary", "sm").replace("inline-flex ", "")}`}
                >
                  Create Organization
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="hero-atmosphere border-b border-[var(--border)] bg-[var(--surface)]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5 animate-fade-up">
              <p className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1 text-xs font-medium text-[var(--fg-muted)]">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
                Multi-Tenant Request Governance
              </p>
              <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.12]">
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
                  className={btnClass("primary", "md")}
                >
                  {user ? "Go to Dashboard" : "Create Organization"}
                </Link>
                {!user && (
                  <Link href="/login" className={btnClass("secondary", "md")}>
                    Sign In
                  </Link>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroDashboardPreview />
            </div>
          </div>
        </section>

        <section
          id="features"
          className="py-14 sm:py-18 border-b border-[var(--border)]"
        >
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

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)] space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">
                    Multi-tenant organizations
                  </h3>
                  <p className="mt-1 text-sm text-[var(--fg-muted)]">
                    Each company operates in an isolated workspace with
                    session-derived tenant boundaries, custom categories, and
                    single-use invitation links.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 flex items-center justify-between">
                    <span className="font-medium">Northstar Logistics</span>
                    <span className="font-mono tabular-slashed text-[var(--fg-muted)]">
                      Tenant A
                    </span>
                  </div>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 flex items-center justify-between">
                    <span className="font-medium">Meridian Labs</span>
                    <span className="font-mono tabular-slashed text-[var(--fg-muted)]">
                      Tenant B
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)] space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">
                    Secure role-based access
                  </h3>
                  <p className="mt-1 text-sm text-[var(--fg-muted)]">
                    Strict separation between Company Admins, Reviewers, and
                    Creators.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] font-medium">
                    Company Admin
                  </span>
                  <span className="px-2.5 py-1 rounded-md border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300 font-medium">
                    Reviewer
                  </span>
                  <span className="px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 font-medium">
                    Creator
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)] space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">
                    Revision-based resubmission
                  </h3>
                  <p className="mt-1 text-sm text-[var(--fg-muted)]">
                    Rejected requests spawn new linked Draft revisions without
                    mutating completed decisions.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono tabular-slashed">
                  <span className="px-2 py-0.5 rounded border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                    v1 Rejected
                  </span>
                  <span className="text-[var(--fg-muted)]">→</span>
                  <span className="px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--surface-muted)]">
                    v2 Draft
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)] space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">
                    Append-only audit trails
                  </h3>
                  <p className="mt-1 text-sm text-[var(--fg-muted)]">
                    Every creation, edit, submission, review note, and
                    attachment action is logged transactionally.
                  </p>
                </div>
                <div className="text-xs text-[var(--fg-muted)] border-l-2 border-[var(--border)] pl-3 space-y-1">
                  <p>REQUEST_SUBMITTED · 10:14</p>
                  <p>REQUEST_APPROVED · 10:29</p>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)] space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">
                    Private file attachments
                  </h3>
                  <p className="mt-1 text-sm text-[var(--fg-muted)]">
                    Server-validated MIME types and sizes stored outside public
                    directories with authorized access only.
                  </p>
                </div>
                <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs flex items-center justify-between">
                  <span className="truncate font-medium">vendor-quote.pdf</span>
                  <span className="tabular-slashed text-[var(--fg-muted)]">
                    Private
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="py-14 sm:py-18 border-b border-[var(--border)] bg-[var(--surface)]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight">
                Interactive workflow lifecycle
              </h2>
              <p className="mt-2 text-sm text-[var(--fg-muted)]">
                Select a stage below to inspect state transitions, ownership
                rules, and concurrency protections.
              </p>
            </div>

            <InteractiveWorkflow />
          </div>
        </section>

        <section id="security" className="py-14 sm:py-18 border-b border-[var(--border)]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-6">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 shadow-[var(--shadow-sm)] space-y-6">
              <div className="max-w-3xl space-y-2">
                <h2 className="text-xl font-semibold tracking-tight">
                  Security &amp; role hierarchy
                </h2>
                <p className="text-sm text-[var(--fg-muted)] leading-relaxed">
                  Sessions use bcrypt password hashing and opaque SHA-256
                  hashed tokens in HTTP-only cookies with Origin/Referer CSRF
                  validation. Concurrent status transitions use atomic
                  conditional updates returning HTTP 409 on conflict.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 space-y-1">
                  <p className="font-semibold text-sm">Company Admin</p>
                  <p className="text-[var(--fg-muted)]">
                    Invites users, assigns Reviewers to Creators, manages
                    categories, and monitors all org requests without approving
                    or rejecting.
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 space-y-1">
                  <p className="font-semibold text-sm">Reviewer</p>
                  <p className="text-[var(--fg-muted)]">
                    Reviews submitted requests snapshotted to them and records
                    immutable Accepted or Rejected decisions with notes.
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 space-y-1">
                  <p className="font-semibold text-sm">Creator</p>
                  <p className="text-[var(--fg-muted)]">
                    Drafts requests, uploads private attachments, submits to
                    their assigned Reviewer, cancels eligible requests, and
                    creates linked revisions.
                  </p>
                </div>
              </div>

              <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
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

        <section className="py-14 sm:py-16 bg-[var(--surface)]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">
                Ready to structure internal approvals?
              </h2>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">
                Create an isolated company workspace or sign in to an existing
                account.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href={user ? "/dashboard" : "/register"}
                className={btnClass("primary", "md")}
              >
                {user ? "Open Dashboard" : "Create Organization"}
              </Link>
              {!user && (
                <Link href="/login" className={btnClass("secondary", "md")}>
                  Sign In
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--bg)]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--fg-muted)]">
          <div className="flex items-center gap-2">
            <BrandMark className="h-4 w-4" />
            <span className="font-semibold text-[var(--fg)]">RequestFlow93</span>
            <span>· Multi-tenant request management</span>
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
