"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { UserRole } from "@prisma/client";
import { ROLE_DISPLAY, btnClass, formatDateTime } from "./ui";
import { CategoryOption, RequestTable, SummaryStats } from "./RequestTable";

interface OrgUser {
  id: string;
  name: string;
  email: string;
  username: string;
  role: UserRole;
  reviewerId: string | null;
  reviewer: { id: string; name: string } | null;
}

interface InvitationItem {
  id: string;
  email: string;
  role: UserRole;
  expiresAt: string;
  consumedAt: string | null;
  createdAt: string;
  assignedReviewer: { id: string; name: string } | null;
}

export function AdminDashboard() {
  const [tab, setTab] = useState<"requests" | "users" | "categories">(
    "requests"
  );
  const [users, setUsers] = useState<OrgUser[]>([]);
  const [invitations, setInvitations] = useState<InvitationItem[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [orgCounts, setOrgCounts] = useState<{
    users: number;
    activeCategories: number;
  } | null>(null);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"CREATOR" | "REVIEWER">(
    "CREATOR"
  );
  const [inviteReviewerId, setInviteReviewerId] = useState("");
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [newCategoryName, setNewCategoryName] = useState("");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");

  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const loadUsersAndInvites = useCallback(async () => {
    const [uRes, iRes] = await Promise.all([
      fetch("/api/users"),
      fetch("/api/invitations"),
    ]);
    if (uRes.ok) {
      const uData = await uRes.json();
      setUsers(uData.users || []);
    }
    if (iRes.ok) {
      const iData = await iRes.json();
      setInvitations(iData.invitations || []);
    }
  }, []);

  const loadCategories = useCallback(async () => {
    const res = await fetch("/api/categories?includeInactive=true");
    if (res.ok) {
      const data = await res.json();
      setCategories(data.categories || []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/users"), fetch("/api/categories")]).then(
      async ([uRes, cRes]) => {
        if (!active) return;
        const uCount = uRes.ok ? ((await uRes.json()).users?.length ?? 0) : 0;
        const cCount = cRes.ok
          ? ((await cRes.json()).categories?.length ?? 0)
          : 0;
        setOrgCounts({ users: uCount, activeCategories: cCount });
      }
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (tab === "users") {
      Promise.all([fetch("/api/users"), fetch("/api/invitations")]).then(
        async ([uRes, iRes]) => {
          if (!active) return;
          if (uRes.ok) setUsers((await uRes.json()).users || []);
          if (iRes.ok) setInvitations((await iRes.json()).invitations || []);
        }
      );
    } else if (tab === "categories") {
      fetch("/api/categories?includeInactive=true").then(async (res) => {
        if (!active) return;
        if (res.ok) setCategories((await res.json()).categories || []);
      });
    }
    return () => {
      active = false;
    };
  }, [tab]);

  const reviewers = users.filter((u) => u.role === UserRole.REVIEWER);

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setGeneratedLink(null);
    setCopied(false);

    const res = await fetch("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: inviteEmail,
        role: inviteRole,
        assignedReviewerId:
          inviteRole === "CREATOR" && inviteReviewerId
            ? inviteReviewerId
            : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error?.message || "Failed to create invitation.",
      });
      return;
    }

    setInviteEmail("");
    setGeneratedLink(data.inviteUrl);
    setFeedback({
      type: "success",
      text: "Invitation created. Share the link below with the user.",
    });
    loadUsersAndInvites();
  }

  async function handleAssignReviewer(creatorId: string, reviewerId: string) {
    setFeedback(null);
    const res = await fetch(`/api/users/${creatorId}/reviewer`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reviewerId: reviewerId || null }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error?.message || "Failed to update reviewer assignment.",
      });
      return;
    }
    setFeedback({ type: "success", text: "Reviewer assignment updated." });
    loadUsersAndInvites();
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCategoryName }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error?.message || "Failed to create category.",
      });
      return;
    }
    setNewCategoryName("");
    setFeedback({ type: "success", text: "Category created." });
    loadCategories();
  }

  async function handleRenameCategory(id: string) {
    setFeedback(null);
    const res = await fetch(`/api/categories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: editingCatName }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error?.message || "Failed to rename category.",
      });
      return;
    }
    setEditingCatId(null);
    setEditingCatName("");
    loadCategories();
  }

  async function handleToggleCategory(cat: CategoryOption) {
    setFeedback(null);
    const res = await fetch(`/api/categories/${cat.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !cat.isActive }),
    });
    if (res.ok) loadCategories();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Organization Administration
        </h1>
        <p className="mt-1 text-sm text-[var(--fg-muted)]">
          Monitor organization requests, manage team onboarding, and configure
          categories.
        </p>
      </div>

      <SummaryStats role={UserRole.COMPANY_ADMIN} />

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-[var(--shadow-sm)]">
          <p className="text-xs font-medium text-[var(--fg-muted)]">
            Organization Users
          </p>
          <p className="mt-1 text-xl font-semibold tabular-slashed">
            {orgCounts ? orgCounts.users : "—"}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-[var(--shadow-sm)]">
          <p className="text-xs font-medium text-[var(--fg-muted)]">
            Active Categories
          </p>
          <p className="mt-1 text-xl font-semibold tabular-slashed">
            {orgCounts ? orgCounts.activeCategories : "—"}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--border)]">
        {(
          [
            ["requests", "All requests"],
            ["users", "Users & invitations"],
            ["categories", "Categories"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setFeedback(null);
            }}
            className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              tab === key
                ? "border-[var(--fg)] text-[var(--fg)]"
                : "border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded border px-3 py-2 text-xs ${
            feedback.type === "error"
              ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
              : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {tab === "requests" && <RequestTable role={UserRole.COMPANY_ADMIN} />}

      {tab === "users" && (
        <div className="space-y-6">
          <form
            onSubmit={handleInvite}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4"
          >
            <h2 className="text-sm font-semibold">Invite team member</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="invite-email"
                  className="block text-xs font-medium mb-1"
                >
                  Email
                </label>
                <input
                  id="invite-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="invite-role"
                  className="block text-xs font-medium mb-1"
                >
                  Role
                </label>
                <select
                  id="invite-role"
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(e.target.value as "CREATOR" | "REVIEWER")
                  }
                  className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
                >
                  <option value="CREATOR">Creator</option>
                  <option value="REVIEWER">Reviewer</option>
                </select>
              </div>

              {inviteRole === "CREATOR" && (
                <div>
                  <label
                    htmlFor="invite-reviewer"
                    className="block text-xs font-medium mb-1"
                  >
                    Assigned reviewer
                  </label>
                  <select
                    id="invite-reviewer"
                    value={inviteReviewerId}
                    onChange={(e) => setInviteReviewerId(e.target.value)}
                    className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
                  >
                    <option value="">Unassigned</option>
                    {reviewers.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-4">
              <button
                type="submit"
                className={btnClass("primary", "sm")}
              >
                Create invitation link
              </button>
            </div>

            {generatedLink && (
              <div className="rounded border border-[var(--border)] bg-[var(--surface-muted)] p-3 flex flex-wrap items-center justify-between gap-2">
                <code className="text-xs break-all">{generatedLink}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(generatedLink);
                    setCopied(true);
                  }}
                  className="px-2.5 py-1 text-xs font-medium rounded border border-[var(--border)] bg-[var(--surface)] cursor-pointer"
                >
                  {copied ? "Copied" : "Copy link"}
                </button>
              </div>
            )}
          </form>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-x-auto">
            <div className="px-4 py-3 border-b border-[var(--border)]">
              <h2 className="text-sm font-semibold">Organization users</h2>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs text-[var(--fg-muted)]">
                <tr>
                  <th className="px-4 py-2 font-medium">Name</th>
                  <th className="px-4 py-2 font-medium">Username</th>
                  <th className="px-4 py-2 font-medium">Email</th>
                  <th className="px-4 py-2 font-medium">Role</th>
                  <th className="px-4 py-2 font-medium">Assigned reviewer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5 font-medium">{u.name}</td>
                    <td className="px-4 py-2.5 text-[var(--fg-muted)]">
                      {u.username}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--fg-muted)]">
                      {u.email}
                    </td>
                    <td className="px-4 py-2.5">{ROLE_DISPLAY[u.role]}</td>
                    <td className="px-4 py-2.5">
                      {u.role === UserRole.CREATOR ? (
                        <select
                          aria-label={`Assigned reviewer for ${u.name}`}
                          value={u.reviewerId || ""}
                          onChange={(e) =>
                            handleAssignReviewer(u.id, e.target.value)
                          }
                          className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs"
                        >
                          <option value="">Unassigned</option>
                          {reviewers.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[var(--fg-muted)]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-x-auto">
            <div className="px-4 py-3 border-b border-[var(--border)]">
              <h2 className="text-sm font-semibold">Invitations</h2>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs text-[var(--fg-muted)]">
                <tr>
                  <th className="px-4 py-2 font-medium">Email</th>
                  <th className="px-4 py-2 font-medium">Role</th>
                  <th className="px-4 py-2 font-medium">Assigned reviewer</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Expires</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {invitations.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-6 text-center text-xs text-[var(--fg-muted)]"
                    >
                      No invitations sent yet.
                    </td>
                  </tr>
                ) : (
                  invitations.map((inv) => {
                    const expired = new Date(inv.expiresAt) <= new Date();
                    const statusLabel = inv.consumedAt
                      ? "Accepted"
                      : expired
                        ? "Expired"
                        : "Pending";
                    return (
                      <tr key={inv.id}>
                        <td className="px-4 py-2.5">{inv.email}</td>
                        <td className="px-4 py-2.5">
                          {ROLE_DISPLAY[inv.role]}
                        </td>
                        <td className="px-4 py-2.5 text-[var(--fg-muted)]">
                          {inv.assignedReviewer?.name ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 text-xs">{statusLabel}</td>
                        <td className="px-4 py-2.5 text-xs text-[var(--fg-muted)]">
                          {formatDateTime(inv.expiresAt)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "categories" && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateCategory}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-wrap items-end gap-3"
          >
            <div className="flex-1 min-w-[220px]">
              <label
                htmlFor="new-category-name"
                className="block text-xs font-medium mb-1"
              >
                New category name
              </label>
              <input
                id="new-category-name"
                required
                maxLength={60}
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
              />
            </div>
            <button
              type="submit"
              className={btnClass("primary", "sm")}
            >
              Add category
            </button>
          </form>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs text-[var(--fg-muted)]">
                <tr>
                  <th className="px-4 py-2 font-medium">Name</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <td className="px-4 py-2.5">
                      {editingCatId === cat.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            aria-label="Category name"
                            value={editingCatName}
                            onChange={(e) => setEditingCatName(e.target.value)}
                            className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => handleRenameCategory(cat.id)}
                            className="text-xs font-medium underline cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="text-xs text-[var(--fg-muted)] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <span className="font-medium">{cat.name}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {cat.isActive ? "Active" : "Inactive"}
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-3 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setEditingCatName(cat.name);
                        }}
                        className="font-medium underline underline-offset-2 cursor-pointer"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCategory(cat)}
                        className="font-medium underline underline-offset-2 cursor-pointer"
                      >
                        {cat.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
