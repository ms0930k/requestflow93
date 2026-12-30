"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { UserRole } from "@prisma/client";
import { CategoryOption, RequestTable } from "./RequestTable";

export function CreatorDashboard() {
  const router = useRouter();
  const [showNew, setShowNew] = useState(false);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((d) => {
        if (d.categories) {
          setCategories(d.categories);
          if (d.categories.length > 0) setCategoryId(d.categories[0].id);
        }
      })
      .catch(() => undefined);
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryId, title, description }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error?.message || "Failed to create draft.");
        return;
      }
      router.push(`/dashboard/requests/${data.request.id}`);
    } catch {
      setError("Network error while creating draft.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">My Requests</h1>
          <p className="text-sm text-[var(--fg-muted)]">
            Create drafts, attach supporting documents, and track approvals.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNew((v) => !v)}
          className="rounded bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 cursor-pointer"
        >
          {showNew ? "Close" : "New request"}
        </button>
      </div>

      {showNew && (
        <form
          onSubmit={handleCreate}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold">Create draft request</h2>

          {error && (
            <div
              role="alert"
              className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="new-title"
                className="block text-xs font-medium mb-1"
              >
                Title
              </label>
              <input
                id="new-title"
                required
                minLength={3}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-500"
              />
            </div>

            <div>
              <label
                htmlFor="new-category"
                className="block text-xs font-medium mb-1"
              >
                Category
              </label>
              <select
                id="new-category"
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-500"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="new-description"
              className="block text-xs font-medium mb-1"
            >
              Description
            </label>
            <textarea
              id="new-description"
              required
              rows={4}
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-500"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={submitting || !categoryId}
              className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 cursor-pointer"
            >
              {submitting ? "Creating..." : "Save as draft"}
            </button>
          </div>
        </form>
      )}

      <RequestTable role={UserRole.CREATOR} showCreator={false} />
    </div>
  );
}
