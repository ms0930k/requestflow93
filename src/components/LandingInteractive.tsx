"use client";

import { useState } from "react";
import { btnClass } from "./ui";

const HERO_ROWS = [
  {
    id: "8F4A2C91B0",
    title: "Cloud CI runner quota increase",
    category: "Procurement",
    status: "Under Review",
    badgeClass:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
    dotClass: "bg-blue-600 dark:bg-blue-400",
    meta: "Carol Creator → Bob Reviewer",
  },
  {
    id: "3D91E04A72",
    title: "Q2 operations lab badge renewal",
    category: "Operations",
    status: "Accepted",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
    meta: "Approved · Note recorded",
  },
  {
    id: "7C12B85E44",
    title: "Conference travel reimbursement",
    category: "Finance",
    status: "Rejected",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
    dotClass: "bg-rose-600 dark:bg-rose-400",
    meta: "Revision v2 spawned in Draft",
  },
];

export function HeroDashboardPreview() {
  const [view, setView] = useState<"queue" | "audit">("queue");

  return (
    <div
      aria-label="Product interface preview"
      className="animate-fade-up rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] shadow-[var(--shadow-md)] overflow-hidden"
      style={{ animationDelay: "120ms" }}
    >
      <div className="px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface-muted)] flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
          <span className="font-medium truncate">Northstar Logistics</span>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5">
          <button
            type="button"
            onClick={() => setView("queue")}
            className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              view === "queue"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
            }`}
          >
            Queue
          </button>
          <button
            type="button"
            onClick={() => setView("audit")}
            className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              view === "audit"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
            }`}
          >
            Audit Trail
          </button>
        </div>
      </div>

      {view === "queue" ? (
        <div className="p-4 space-y-2.5">
          {HERO_ROWS.map((row, idx) => (
            <div
              key={row.id}
              style={{ animationDelay: `${160 + idx * 70}ms` }}
              className="animate-fade-up rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 flex flex-wrap items-center justify-between gap-2 transition-all duration-200 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-sm)]"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] tabular-slashed px-1.5 py-0.5 rounded bg-[var(--surface-muted)] border border-[var(--border)]">
                    {row.id}
                  </span>
                  <span className="text-xs text-[var(--fg-muted)]">
                    {row.category}
                  </span>
                </div>
                <p className="text-sm font-medium truncate">{row.title}</p>
                <p className="text-xs text-[var(--fg-muted)]">{row.meta}</p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-full border whitespace-nowrap ${row.badgeClass}`}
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
      ) : (
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono tabular-slashed px-1.5 py-0.5 rounded bg-[var(--surface-muted)] border border-[var(--border)]">
              7C12B85E44
            </span>
            <span className="text-[var(--fg-muted)]">Chronological Events</span>
          </div>
          <ol className="space-y-2.5 border-l-2 border-[var(--border)] ml-2 pl-3.5 text-xs">
            <li>
              <p className="font-medium">Created draft · v1</p>
              <p className="text-[var(--fg-muted)]">Carol Creator</p>
            </li>
            <li>
              <p className="font-medium">Submitted for review</p>
              <p className="text-[var(--fg-muted)]">Assigned Bob Reviewer</p>
            </li>
            <li>
              <p className="font-medium text-rose-600 dark:text-rose-400">
                Rejected request
              </p>
              <p className="text-[var(--fg-muted)]">
                &ldquo;Attach itemized hotel folio before resubmitting.&rdquo;
              </p>
            </li>
            <li>
              <p className="font-medium">Created linked revision · v2 (Draft)</p>
              <p className="text-[var(--fg-muted)]">Original v1 remains terminal</p>
            </li>
          </ol>
        </div>
      )}
    </div>
  );
}

const WORKFLOW_STAGES = [
  {
    key: "DRAFT",
    label: "Draft",
    actor: "Owning Creator",
    summary:
      "Creator prepares title, description, category, and optional private attachments. Editable only by the owner.",
    badgeClass:
      "bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
  },
  {
    key: "SUBMITTED",
    label: "Under Review",
    actor: "Assigned Reviewer",
    summary:
      "Submission locks draft editing and snapshots the Creator's assigned Reviewer. Concurrent transitions are guarded with HTTP 409.",
    badgeClass:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  },
  {
    key: "APPROVED",
    label: "Accepted",
    actor: "Terminal Decision",
    summary:
      "Reviewer approves with an optional note. The decision, timestamp, and audit event are committed atomically and locked.",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  },
  {
    key: "REJECTED_REVISED",
    label: "Rejected → v2 Draft",
    actor: "Linked Revision",
    summary:
      "Rejection requires a non-whitespace reviewer note. Original v1 stays terminal while Creator spawns a new linked v2 Draft.",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
];

export function InteractiveWorkflow() {
  const [active, setActive] = useState(0);
  const stage = WORKFLOW_STAGES[active];

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-5 sm:p-6 space-y-5 shadow-[var(--shadow-sm)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Request lifecycle stages">
          {WORKFLOW_STAGES.map((s, idx) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={active === idx}
              onClick={() => setActive(idx)}
              className={
                active === idx
                  ? btnClass("primary", "sm")
                  : btnClass("secondary", "sm")
              }
            >
              <span className="font-mono tabular-slashed">0{idx + 1}</span>
              <span>{s.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="h-1.5 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden">
        <div
          className="h-full bg-[var(--accent)] transition-all duration-300 ease-out"
          style={{ width: `${((active + 1) / WORKFLOW_STAGES.length) * 100}%` }}
        />
      </div>

      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all duration-200">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs tabular-slashed px-2 py-0.5 rounded bg-[var(--surface-muted)] border border-[var(--border)]">
              8F4A2C91B0
            </span>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded-full border ${stage.badgeClass}`}
            >
              {stage.label}
            </span>
            <span className="text-xs text-[var(--fg-muted)]">· {stage.actor}</span>
          </div>
          <p className="text-sm text-[var(--fg-muted)] leading-relaxed max-w-2xl">
            {stage.summary}
          </p>
        </div>
      </div>
    </div>
  );
}
