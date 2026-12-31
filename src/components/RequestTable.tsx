"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RequestStatus, UserRole } from "@prisma/client";
import {
  RequestIdBadge,
  StatusBadge,
  TableSkeleton,
  btnClass,
  formatDateTime,
} from "./ui";

export interface RequestListItem {
  id: string;
  title: string;
  description: string;
  status: RequestStatus;
  revisionNumber: number;
  updatedAt: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  category: { id: string; name: string };
  creator: { id: string; name: string; username: string };
  reviewer: { id: string; name: string; username: string } | null;
}

export interface CategoryOption {
  id: string;
  name: string;
  isActive: boolean;
}

export function SummaryStats({
  role,
  fixedStatus,
  refreshKey = 0,
}: {
  role: UserRole;
  fixedStatus?: RequestStatus;
  refreshKey?: number;
}) {
  const [counts, setCounts] = useState<{
    total: number;
    submitted: number;
    approved: number;
    rejected: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const statuses =
      role === UserRole.REVIEWER
        ? [RequestStatus.SUBMITTED, RequestStatus.APPROVED, RequestStatus.REJECTED]
        : [
            RequestStatus.DRAFT,
            RequestStatus.SUBMITTED,
            RequestStatus.APPROVED,
            RequestStatus.REJECTED,
          ];

    Promise.all([
      fetch("/api/requests?page=1&pageSize=1").then((r) => r.json()),
      ...statuses.map((s) =>
        fetch(`/api/requests?status=${s}&page=1&pageSize=1`).then((r) => r.json())
      ),
    ])
      .then(([allRes, ...statusRes]) => {
        if (!active) return;
        const byStatus: Record<string, number> = {};
        statuses.forEach((s, i) => {
          byStatus[s] = statusRes[i]?.pagination?.total ?? 0;
        });
        setCounts({
          total: allRes?.pagination?.total ?? 0,
          submitted: byStatus[RequestStatus.SUBMITTED] ?? 0,
          approved: byStatus[RequestStatus.APPROVED] ?? 0,
          rejected: byStatus[RequestStatus.REJECTED] ?? 0,
        });
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [role, fixedStatus, refreshKey]);

  const cards = [
    { label: "Total Requests", value: counts?.total },
    { label: "Under Review", value: counts?.submitted },
    { label: "Accepted", value: counts?.approved },
    { label: "Rejected", value: counts?.rejected },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {cards.map((c) => (
        <div
          key={c.label}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-[var(--shadow-sm)]"
        >
          <p className="text-xs font-medium text-[var(--fg-muted)]">{c.label}</p>
          <p className="mt-1 text-xl font-semibold tabular-slashed">
            {c.value !== undefined ? (
              c.value
            ) : (
              <span className="inline-block h-6 w-8 rounded bg-[var(--surface-muted)] animate-pulse align-middle" />
            )}
          </p>
        </div>
      ))}
    </div>
  );
}

export function RequestTable({
  role,
  fixedStatus,
  showCreator = true,
  showReviewer = true,
  refreshKey = 0,
}: {
  role: UserRole;
  fixedStatus?: RequestStatus;
  showCreator?: boolean;
  showReviewer?: boolean;
  refreshKey?: number;
}) {
  const [items, setItems] = useState<RequestListItem[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>(fixedStatus ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((d) => {
        if (d.categories) setCategories(d.categories);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    const effectiveStatus = fixedStatus ?? status;
    if (effectiveStatus) params.set("status", effectiveStatus);
    if (categoryId) params.set("categoryId", categoryId);
    params.set("page", String(page));
    params.set("pageSize", "15");

    fetch(`/api/requests?${params.toString()}`)
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(data.error?.message || "Failed to load requests.");
          return;
        }
        setError(null);
        setItems(data.requests);
        setTotalPages(data.pagination.totalPages);
        setTotal(data.pagination.total);
      })
      .catch(() => {
        if (active) setError("Network error while loading requests.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, status, fixedStatus, categoryId, page, refreshKey]);

  const statusOptions: RequestStatus[] =
    role === UserRole.REVIEWER
      ? [RequestStatus.SUBMITTED, RequestStatus.APPROVED, RequestStatus.REJECTED]
      : [
          RequestStatus.DRAFT,
          RequestStatus.SUBMITTED,
          RequestStatus.APPROVED,
          RequestStatus.REJECTED,
          RequestStatus.CANCELLED,
        ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <input
          type="search"
          aria-label="Search requests"
          placeholder="Search title or description..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="flex-1 min-w-0 h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
        />

        <div className="flex flex-wrap items-center gap-2.5">
          {!fixedStatus && (
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
            >
              <option value="">All statuses</option>
              {statusOptions.map((s) => (
                <option key={s} value={s}>
                  {s === "DRAFT"
                    ? "Draft"
                    : s === "SUBMITTED"
                      ? "Under Review"
                      : s === "APPROVED"
                        ? "Accepted"
                        : s === "REJECTED"
                          ? "Rejected"
                          : "Cancelled"}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by category"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={5} />
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-10 text-center text-sm text-[var(--fg-muted)]">
          No requests found.
        </div>
      ) : (
        <>
          <div className="md:hidden space-y-2.5">
            {items.map((req) => (
              <div
                key={req.id}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5 shadow-[var(--shadow-sm)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <RequestIdBadge id={req.id} />
                  <StatusBadge status={req.status} />
                </div>
                <div>
                  <Link
                    href={`/dashboard/requests/${req.id}`}
                    className="font-medium text-sm hover:underline underline-offset-2"
                  >
                    {req.title}
                  </Link>
                  {req.revisionNumber > 1 && (
                    <span className="ml-1.5 text-xs tabular-slashed text-[var(--fg-muted)]">
                      v{req.revisionNumber}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--fg-muted)]">
                  <span>{req.category.name}</span>
                  <span className="tabular-slashed">
                    {formatDateTime(req.updatedAt)}
                  </span>
                </div>
                <div className="pt-1 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--fg-muted)] truncate">
                    {showCreator ? req.creator.name : ""}
                    {showCreator && showReviewer && req.reviewer ? " · " : ""}
                    {showReviewer && req.reviewer ? `Rev: ${req.reviewer.name}` : ""}
                  </span>
                  <Link
                    href={`/dashboard/requests/${req.id}`}
                    className="font-medium underline underline-offset-2 shrink-0"
                  >
                    View
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs text-[var(--fg-muted)]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">ID</th>
                  <th className="px-4 py-2.5 font-medium">Title</th>
                  <th className="px-4 py-2.5 font-medium">Category</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  {showCreator && (
                    <th className="px-4 py-2.5 font-medium">Creator</th>
                  )}
                  {showReviewer && (
                    <th className="px-4 py-2.5 font-medium">Reviewer</th>
                  )}
                  <th className="px-4 py-2.5 font-medium">Updated</th>
                  <th className="px-4 py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {items.map((req) => (
                  <tr
                    key={req.id}
                    className="hover:bg-[var(--surface-muted)]/60 transition-colors"
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <RequestIdBadge id={req.id} />
                    </td>
                    <td className="px-4 py-2.5 font-medium">
                      <Link
                        href={`/dashboard/requests/${req.id}`}
                        className="hover:underline underline-offset-2"
                      >
                        {req.title}
                      </Link>
                      {req.revisionNumber > 1 && (
                        <span className="ml-2 text-xs tabular-slashed text-[var(--fg-muted)]">
                          v{req.revisionNumber}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--fg-muted)]">
                      {req.category.name}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={req.status} />
                    </td>
                    {showCreator && (
                      <td className="px-4 py-2.5 text-[var(--fg-muted)]">
                        {req.creator.name}
                      </td>
                    )}
                    {showReviewer && (
                      <td className="px-4 py-2.5 text-[var(--fg-muted)]">
                        {req.reviewer ? req.reviewer.name : "—"}
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-xs tabular-slashed text-[var(--fg-muted)] whitespace-nowrap">
                      {formatDateTime(req.updatedAt)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Link
                        href={`/dashboard/requests/${req.id}`}
                        className="text-xs font-medium underline underline-offset-2 whitespace-nowrap"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--fg-muted)] tabular-slashed">
        <span>
          {total} {total === 1 ? "request" : "requests"}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className={btnClass("secondary", "sm")}
          >
            Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className={btnClass("secondary", "sm")}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
