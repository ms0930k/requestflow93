"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import type { UserRole } from "@prisma/client";
import { ROLE_DISPLAY, ThemeToggle, btnClass } from "@/components/ui";

interface InvitationInfo {
  email: string;
  role: UserRole;
  organizationName: string;
  expiresAt: string;
}

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = decodeURIComponent(params.token || "");

  const [invite, setInvite] = useState<InvitationInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(
          `/api/invitations/accept?token=${encodeURIComponent(token)}`
        );
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setLoadError(data.error?.message || "Invalid invitation.");
        } else {
          setInvite(data.invitation);
        }
      } catch {
        if (!cancelled) setLoadError("Unable to verify invitation.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          name,
          username,
          password,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error?.message || "Failed to accept invitation.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setSubmitError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="px-4 sm:px-6 h-14 flex items-center justify-between max-w-6xl w-full mx-auto">
          <Link href="/" className="font-semibold text-sm tracking-tight">
            RequestFlow93
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 pb-12">
        <div className="w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
          {loading ? (
            <p className="text-sm text-[var(--fg-muted)]">
              Verifying invitation...
            </p>
          ) : loadError || !invite ? (
            <div>
              <h1 className="text-lg font-semibold">Invitation unavailable</h1>
              <p className="mt-2 text-sm text-[var(--fg-muted)]">
                {loadError || "This invitation link is no longer valid."}
              </p>
              <Link
                href="/login"
                className="mt-4 inline-block text-xs font-medium underline underline-offset-2"
              >
                Return to sign in
              </Link>
            </div>
          ) : (
            <div>
              <h1 className="text-lg font-semibold">Complete account setup</h1>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">
                You were invited to{" "}
                <span className="font-medium text-[var(--fg)]">
                  {invite.organizationName}
                </span>{" "}
                as{" "}
                <span className="font-medium text-[var(--fg)]">
                  {ROLE_DISPLAY[invite.role]}
                </span>{" "}
                ({invite.email}).
              </p>

              {submitError && (
                <div
                  role="alert"
                  className="mt-4 rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  {submitError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                <div>
                  <label
                    htmlFor="name"
                    className="block text-xs font-medium mb-1"
                  >
                    Full name
                  </label>
                  <input
                    id="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="username"
                    className="block text-xs font-medium mb-1"
                  >
                    Username
                  </label>
                  <input
                    id="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="password"
                    className="block text-xs font-medium mb-1"
                  >
                    Password
                  </label>
                  <input
                    id="password"
                    type="password"
                    required
                    minLength={8}
                    maxLength={72}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="confirmPassword"
                    className="block text-xs font-medium mb-1"
                  >
                    Confirm password
                  </label>
                  <input
                    id="confirmPassword"
                    type="password"
                    required
                    minLength={8}
                    maxLength={72}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full ${btnClass("primary", "md")}`}
                >
                  {submitting ? "Creating account..." : "Complete setup"}
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
