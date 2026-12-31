"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { RequestStatus, UserRole } from "@prisma/client";
import { BrandMark, btnClass } from "./brand";

export { BrandMark, btnClass };

export const STATUS_DISPLAY: Record<
  RequestStatus,
  { label: string; dotClass: string; className: string }
> = {
  DRAFT: {
    label: "Draft",
    dotClass: "bg-zinc-500 dark:bg-zinc-400",
    className:
      "bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800/80 dark:text-zinc-300 dark:border-zinc-700",
  },
  SUBMITTED: {
    label: "Under Review",
    dotClass: "bg-blue-600 dark:bg-blue-400",
    className:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  },
  APPROVED: {
    label: "Accepted",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
    className:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  },
  REJECTED: {
    label: "Rejected",
    dotClass: "bg-rose-600 dark:bg-rose-400",
    className:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
  CANCELLED: {
    label: "Cancelled",
    dotClass: "bg-zinc-400 dark:bg-zinc-500",
    className:
      "bg-zinc-100 text-zinc-500 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-800",
  },
};

export const ROLE_DISPLAY: Record<UserRole, string> = {
  COMPANY_ADMIN: "Company Admin",
  REVIEWER: "Reviewer",
  CREATOR: "Creator",
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  const cfg = STATUS_DISPLAY[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-full border whitespace-nowrap transition-colors duration-200 ${cfg.className}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`}
        aria-hidden="true"
      />
      {cfg.label}
    </span>
  );
}

export function RequestIdBadge({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const shortId = id.replace(/-/g, "").slice(0, 10).toUpperCase();

  function handleCopy() {
    navigator.clipboard.writeText(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-mono tabular-slashed text-[var(--fg)]">
      <span title={id}>{shortId}</span>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy full request UUID ${id}`}
        title="Copy full UUID"
        className="text-[11px] font-sans font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer whitespace-nowrap"
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </span>
  );
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function subscribeTheme(callback: () => void) {
  window.addEventListener("rf93-theme-change", callback);
  return () => window.removeEventListener("rf93-theme-change", callback);
}

export function ThemeToggle() {
  const dark = useSyncExternalStore(
    subscribeTheme,
    () => document.documentElement.classList.contains("dark"),
    () => false
  );

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("rf93_theme", next ? "dark" : "light");
    window.dispatchEvent(new Event("rf93-theme-change"));
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="relative inline-flex h-7 w-13 shrink-0 items-center rounded-full border border-[var(--border)] bg-[var(--surface-muted)] p-0.5 transition-colors duration-300 hover:border-[var(--border-strong)] cursor-pointer"
    >
      <span
        className={`inline-flex h-5.5 w-5.5 items-center justify-center rounded-full bg-[var(--surface-elevated)] text-[var(--fg)] shadow-[var(--shadow-sm)] transition-transform duration-300 ease-out ${
          dark ? "translate-x-6" : "translate-x-0"
        }`}
      >
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
          className={`h-3.5 w-3.5 transition-all duration-300 ${
            dark ? "rotate-90 scale-0 opacity-0 absolute" : "rotate-0 scale-100 opacity-100"
          }`}
        >
          <path d="M10 3a.75.75 0 01.75.75v1.5a.75.75 0 01-1.5 0v-1.5A.75.75 0 0110 3zm0 11a4 4 0 100-8 4 4 0 000 8zm7-4a.75.75 0 01-.75.75h-1.5a.75.75 0 010-1.5h1.5A.75.75 0 0117 10zM5.25 10a.75.75 0 01-.75.75H3a.75.75 0 010-1.5h1.5a.75.75 0 01.75.75zm9.7-4.95a.75.75 0 010 1.06l-1.06 1.06a.75.75 0 11-1.06-1.06l1.06-1.06a.75.75 0 011.06 0zm-7.78 7.78a.75.75 0 010 1.06l-1.06 1.06a.75.75 0 11-1.06-1.06l1.06-1.06a.75.75 0 011.06 0zm7.78 1.06a.75.75 0 01-1.06 0l-1.06-1.06a.75.75 0 111.06-1.06l1.06 1.06a.75.75 0 010 1.06zM6.11 7.17a.75.75 0 01-1.06 0L3.99 6.11a.75.75 0 111.06-1.06l1.06 1.06a.75.75 0 010 1.06z" />
        </svg>
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
          className={`h-3.5 w-3.5 transition-all duration-300 ${
            dark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0 absolute"
          }`}
        >
          <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
        </svg>
      </span>
    </button>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-[var(--shadow-sm)]">
      <div className="h-10 border-b border-[var(--border)] bg-[var(--surface-muted)]" />
      <div className="divide-y divide-[var(--border)]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-5 w-24 rounded bg-[var(--surface-muted)] animate-pulse" />
              <div className="h-4 w-44 rounded bg-[var(--surface-muted)] animate-pulse" />
            </div>
            <div className="h-5 w-20 rounded-full bg-[var(--surface-muted)] animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onCancel();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="animate-dialog-in w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 shadow-[var(--shadow-md)]">
        <h2 id="confirm-dialog-title" className="text-base font-semibold">
          {title}
        </h2>
        <p className="mt-1.5 text-sm text-[var(--fg-muted)]">{description}</p>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className={btnClass("secondary", "sm")}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={btnClass(destructive ? "destructive" : "primary", "sm")}
          >
            {busy ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
