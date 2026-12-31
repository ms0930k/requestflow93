"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { RequestStatus, UserRole } from "@prisma/client";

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

export function btnClass(
  variant: "primary" | "secondary" | "destructive" | "success" = "secondary",
  size: "sm" | "md" = "md"
): string {
  const base =
    "inline-flex items-center justify-center gap-1.5 font-medium whitespace-nowrap rounded-md transition-colors disabled:opacity-50 disabled:pointer-events-none cursor-pointer";
  const sizing = size === "sm" ? "h-8 px-3 text-xs" : "h-9 px-3.5 text-sm";
  const styles =
    variant === "primary"
      ? "bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 shadow-[var(--shadow-sm)]"
      : variant === "destructive"
        ? "bg-rose-600 text-white hover:bg-rose-700 shadow-[var(--shadow-sm)]"
        : variant === "success"
          ? "bg-emerald-700 text-white hover:bg-emerald-800 shadow-[var(--shadow-sm)]"
          : "border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface-muted)] shadow-[var(--shadow-sm)]";
  return `${base} ${sizing} ${styles}`;
}

export function StatusBadge({ status }: { status: RequestStatus }) {
  const cfg = STATUS_DISPLAY[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap ${cfg.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} aria-hidden="true" />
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
    <span className="inline-flex items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-mono tabular-slashed text-[var(--fg)]">
      <span title={id}>{shortId}</span>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy full request UUID ${id}`}
        title="Copy full UUID"
        className="text-[11px] font-sans font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer whitespace-nowrap"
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
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={btnClass("secondary", "sm")}
    >
      {dark ? "Light" : "Dark"}
    </button>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="h-10 border-b border-[var(--border)] bg-[var(--surface-muted)]" />
      <div className="divide-y divide-[var(--border)]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="h-4 w-48 rounded bg-[var(--surface-muted)] animate-pulse" />
            <div className="h-4 w-24 rounded bg-[var(--surface-muted)] animate-pulse" />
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-md)]">
        <h2 id="confirm-dialog-title" className="text-base font-semibold">
          {title}
        </h2>
        <p className="mt-1.5 text-sm text-[var(--fg-muted)]">{description}</p>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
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
