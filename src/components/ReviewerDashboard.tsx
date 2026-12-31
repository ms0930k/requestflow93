"use client";

import { useState } from "react";
import { RequestStatus, UserRole } from "@prisma/client";
import { RequestTable, SummaryStats } from "./RequestTable";

export function ReviewerDashboard() {
  const [tab, setTab] = useState<"queue" | "history">("queue");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Review Workspace</h1>
        <p className="mt-1 text-sm text-[var(--fg-muted)]">
          Evaluate submitted requests assigned to you and inspect past decisions.
        </p>
      </div>

      <SummaryStats role={UserRole.REVIEWER} />

      <div className="flex gap-2 border-b border-[var(--border)]">
        <button
          type="button"
          onClick={() => setTab("queue")}
          className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
            tab === "queue"
              ? "border-[var(--fg)] text-[var(--fg)]"
              : "border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)]"
          }`}
        >
          Review queue
        </button>
        <button
          type="button"
          onClick={() => setTab("history")}
          className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
            tab === "history"
              ? "border-[var(--fg)] text-[var(--fg)]"
              : "border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)]"
          }`}
        >
          All assigned requests
        </button>
      </div>

      {tab === "queue" ? (
        <RequestTable
          role={UserRole.REVIEWER}
          fixedStatus={RequestStatus.SUBMITTED}
          showReviewer={false}
        />
      ) : (
        <RequestTable role={UserRole.REVIEWER} showReviewer={false} />
      )}
    </div>
  );
}
