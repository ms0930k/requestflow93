"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { UserRole } from "@prisma/client";
import { BrandMark, ROLE_DISPLAY, ThemeToggle, btnClass } from "./ui";

export interface ClientUser {
  id: string;
  organizationId: string;
  organizationName: string;
  name: string;
  email: string;
  username: string;
  role: UserRole;
  reviewerId: string | null;
}

export function AppShell({
  user,
  children,
}: {
  user: ClientUser;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 font-semibold tracking-tight text-sm whitespace-nowrap"
            >
              <BrandMark className="h-5 w-5" />
              <span>RequestFlow93</span>
            </Link>
            <span className="text-[var(--border)] hidden xs:inline">/</span>
            <span className="text-sm text-[var(--fg-muted)] truncate">
              {user.organizationName}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-2 text-xs">
              <span className="font-medium">{user.name}</span>
              <span className="px-2 py-0.5 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--fg-muted)] whitespace-nowrap">
                {ROLE_DISPLAY[user.role]}
              </span>
            </div>
            <ThemeToggle />
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className={btnClass("secondary", "sm")}
            >
              {loggingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
