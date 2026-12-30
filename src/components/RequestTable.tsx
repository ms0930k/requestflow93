"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RequestStatus, UserRole } from "@prisma/client";
import { StatusBadge, formatDateTime } from "./ui";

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
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="search"
          aria-label="Search requests"
          placeholder="Search title or description..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="flex-1 min-w-[200px] rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-500"
        />

        {!fixedStatus && (
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-500"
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
          className="rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-500"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs text-[var(--fg-muted)]">
            <tr>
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
            {loading ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-sm text-[var(--fg-muted)]"
                >
                  Loading requests...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-sm text-[var(--fg-muted)]"
                >
                  No requests found.
                </td>
              </tr>
            ) : (
              items.map((req) => (
                <tr
                  key={req.id}
                  className="hover:bg-[var(--surface-muted)]/60 transition-colors"
                >
                  <td className="px-4 py-2.5 font-medium">
                    <Link
                      href={`/dashboard/requests/${req.id}`}
                      className="hover:underline underline-offset-2"
                    >
                      {req.title}
                    </Link>
                    {req.revisionNumber > 1 && (
                      <span className="ml-2 text-xs text-[var(--fg-muted)]">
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
                  <td className="px-4 py-2.5 text-xs text-[var(--fg-muted)] whitespace-nowrap">
                    {formatDateTime(req.updatedAt)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Link
                      href={`/dashboard/requests/${req.id}`}
                      className="text-xs font-medium underline underline-offset-2"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
        <span>
          {total} {total === 1 ? "request" : "requests"}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--surface)] disabled:opacity-40 cursor-pointer"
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
            className="px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--surface)] disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
