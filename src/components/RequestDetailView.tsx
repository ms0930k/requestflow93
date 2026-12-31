"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChangeEvent, DragEvent, FormEvent, useCallback, useEffect, useState } from "react";
import { AuditAction, RequestStatus, UserRole } from "@prisma/client";
import type { AttachmentMetadata } from "@/lib/validation";
import type { ClientUser } from "./AppShell";
import type { CategoryOption } from "./RequestTable";
import {
  ConfirmDialog,
  RequestIdBadge,
  StatusBadge,
  btnClass,
  formatBytes,
  formatDateTime,
} from "./ui";

interface RequestDetail {
  id: string;
  title: string;
  description: string;
  status: RequestStatus;
  reviewerNote: string | null;
  revisionNumber: number;
  previousRequestId: string | null;
  attachments: AttachmentMetadata[];
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  category: { id: string; name: string; isActive: boolean };
  creator: { id: string; name: string; username: string };
  reviewer: { id: string; name: string; username: string } | null;
}

interface AuditItem {
  id: string;
  action: AuditAction;
  previousStatus: RequestStatus | null;
  newStatus: RequestStatus | null;
  note: string | null;
  createdAt: string;
  actor: { id: string; name: string; role: UserRole };
}

interface RevisionItem {
  id: string;
  revisionNumber: number;
  status: RequestStatus;
  title: string;
  createdAt: string;
}

const AUDIT_LABELS: Record<AuditAction, string> = {
  REQUEST_CREATED: "Created draft",
  DRAFT_UPDATED: "Updated draft",
  ATTACHMENT_ADDED: "Added attachment",
  ATTACHMENT_REMOVED: "Removed attachment",
  REQUEST_SUBMITTED: "Submitted for review",
  REQUEST_APPROVED: "Approved request",
  REQUEST_REJECTED: "Rejected request",
  REQUEST_CANCELLED: "Cancelled request",
  REVISION_CREATED: "Created revision",
};

export function RequestDetailView({
  requestId,
  user,
}: {
  requestId: string;
  user: ClientUser;
}) {
  const router = useRouter();
  const [request, setRequest] = useState<RequestDetail | null>(null);
  const [history, setHistory] = useState<AuditItem[]>([]);
  const [revisions, setRevisions] = useState<RevisionItem[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [confirmAction, setConfirmAction] = useState<
    null | "SUBMIT" | "CANCEL" | "APPROVE" | "REJECT"
  >(null);
  const [reviewNote, setReviewNote] = useState("");
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [reqRes, histRes, revRes, catRes] = await Promise.all([
        fetch(`/api/requests/${requestId}`),
        fetch(`/api/requests/${requestId}/history`),
        fetch(`/api/requests/${requestId}/revisions`),
        fetch("/api/categories"),
      ]);

      const reqData = await reqRes.json();
      if (!reqRes.ok) {
        setError(reqData.error?.message || "Unable to load request.");
        return;
      }

      setRequest(reqData.request);
      setEditTitle(reqData.request.title);
      setEditDescription(reqData.request.description);
      setEditCategoryId(reqData.request.category.id);

      if (histRes.ok) {
        const hData = await histRes.json();
        setHistory(hData.history || []);
      }
      if (revRes.ok) {
        const rData = await revRes.json();
        setRevisions(rData.revisions || []);
      }
      if (catRes.ok) {
        const cData = await catRes.json();
        setCategories(cData.categories || []);
      }
    } catch {
      setError("Network error while loading request.");
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`/api/requests/${requestId}`),
      fetch(`/api/requests/${requestId}/history`),
      fetch(`/api/requests/${requestId}/revisions`),
      fetch("/api/categories"),
    ])
      .then(async ([reqRes, histRes, revRes, catRes]) => {
        const reqData = await reqRes.json();
        if (!active) return;
        if (!reqRes.ok) {
          setError(reqData.error?.message || "Unable to load request.");
          return;
        }
        setError(null);
        setRequest(reqData.request);
        setEditTitle(reqData.request.title);
        setEditDescription(reqData.request.description);
        setEditCategoryId(reqData.request.category.id);
        if (histRes.ok) setHistory((await histRes.json()).history || []);
        if (revRes.ok) setRevisions((await revRes.json()).revisions || []);
        if (catRes.ok) setCategories((await catRes.json()).categories || []);
      })
      .catch(() => {
        if (active) setError("Network error while loading request.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [requestId]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-5 w-32 rounded bg-[var(--surface-muted)] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-64 rounded-lg border border-[var(--border)] bg-[var(--surface)] animate-pulse" />
          <div className="h-64 rounded-lg border border-[var(--border)] bg-[var(--surface)] animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !request) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-rose-600">{error || "Request not found."}</p>
        <Link
          href="/dashboard"
          className="text-xs font-medium underline underline-offset-2"
        >
          Back to dashboard
        </Link>
      </div>
    );
  }

  const isOwningCreator =
    user.role === UserRole.CREATOR && request.creator.id === user.id;
  const isAssignedReviewer =
    user.role === UserRole.REVIEWER && request.reviewer?.id === user.id;

  const canEditDraft = isOwningCreator && request.status === RequestStatus.DRAFT;
  const canSubmit = isOwningCreator && request.status === RequestStatus.DRAFT;
  const canCancel =
    isOwningCreator &&
    (request.status === RequestStatus.DRAFT ||
      request.status === RequestStatus.SUBMITTED);
  const canRevise =
    isOwningCreator && request.status === RequestStatus.REJECTED;
  const canReview =
    isAssignedReviewer && request.status === RequestStatus.SUBMITTED;

  async function handleSaveDraft(e: FormEvent) {
    e.preventDefault();
    setActionError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/requests/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          description: editDescription,
          categoryId: editCategoryId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error?.message || "Failed to update draft.");
        return;
      }
      setEditing(false);
      await loadAll();
    } finally {
      setSaving(false);
    }
  }

  async function uploadFile(file: File) {
    setActionError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/requests/${requestId}/attachments`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error?.message || "Attachment upload failed.");
        return;
      }
      await loadAll();
    } finally {
      setUploading(false);
    }
  }

  async function handleUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) await uploadFile(file);
  }

  async function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file && !uploading) await uploadFile(file);
  }

  async function handleRemoveAttachment(publicId: string) {
    setActionError(null);
    const res = await fetch(
      `/api/requests/${requestId}/attachments?publicId=${encodeURIComponent(publicId)}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!res.ok) {
      setActionError(data.error?.message || "Failed to remove attachment.");
      return;
    }
    await loadAll();
  }

  async function executeTransition() {
    if (!confirmAction) return;
    setActionError(null);
    setBusy(true);
    const targetStatus: RequestStatus =
      confirmAction === "SUBMIT"
        ? RequestStatus.SUBMITTED
        : confirmAction === "CANCEL"
          ? RequestStatus.CANCELLED
          : confirmAction === "APPROVE"
            ? RequestStatus.APPROVED
            : RequestStatus.REJECTED;

    try {
      const res = await fetch(`/api/requests/${requestId}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetStatus,
          ...(confirmAction === "APPROVE" || confirmAction === "REJECT"
            ? { reviewerNote: reviewNote }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error?.message || "Action failed.");
        return;
      }
      setConfirmAction(null);
      setReviewNote("");
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleRevise() {
    setActionError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/requests/${requestId}/revise`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error?.message || "Failed to create revision.");
        return;
      }
      router.push(`/dashboard/requests/${data.request.id}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] underline underline-offset-2"
        >
          ← Back to dashboard
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {canEditDraft && !editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className={btnClass("secondary", "sm")}
            >
              Edit draft
            </button>
          )}
          {canSubmit && (
            <button
              type="button"
              onClick={() => setConfirmAction("SUBMIT")}
              className={btnClass("primary", "sm")}
            >
              Submit for review
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              onClick={() => setConfirmAction("CANCEL")}
              className={btnClass("destructive", "sm")}
            >
              Cancel request
            </button>
          )}
          {canRevise && (
            <button
              type="button"
              disabled={busy}
              onClick={handleRevise}
              className={btnClass("primary", "sm")}
            >
              Create revision
            </button>
          )}
          {canReview && (
            <>
              <button
                type="button"
                onClick={() => {
                  setReviewNote("");
                  setConfirmAction("APPROVE");
                }}
                className={btnClass("success", "sm")}
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => {
                  setReviewNote("");
                  setConfirmAction("REJECT");
                }}
                className={btnClass("destructive", "sm")}
              >
                Reject
              </button>
            </>
          )}
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            {editing ? (
              <form onSubmit={handleSaveDraft} className="space-y-4">
                <div>
                  <label
                    htmlFor="edit-title"
                    className="block text-xs font-medium mb-1"
                  >
                    Title
                  </label>
                  <input
                    id="edit-title"
                    required
                    minLength={3}
                    maxLength={160}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-category"
                    className="block text-xs font-medium mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="edit-category"
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="edit-description"
                    className="block text-xs font-medium mb-1"
                  >
                    Description
                  </label>
                  <textarea
                    id="edit-description"
                    required
                    rows={5}
                    maxLength={5000}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-3 py-1.5 text-xs rounded border border-[var(--border)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-3 py-1.5 text-xs font-medium rounded bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 cursor-pointer"
                  >
                    {saving ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <RequestIdBadge id={request.id} />
                      <StatusBadge status={request.status} />
                      <span className="text-xs tabular-slashed text-[var(--fg-muted)]">
                        {request.category.name} · Revision v
                        {request.revisionNumber}
                      </span>
                    </div>
                    <h1 className="mt-2.5 text-xl font-semibold tracking-tight">
                      {request.title}
                    </h1>
                  </div>
                </div>

                <div className="whitespace-pre-wrap text-sm leading-relaxed border-t border-[var(--border)] pt-4">
                  {request.description}
                </div>
              </>
            )}
          </section>

          {request.reviewerNote && (
            <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                Reviewer note
              </h2>
              <p className="mt-2 text-sm whitespace-pre-wrap">
                {request.reviewerNote}
              </p>
            </section>
          )}

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 shadow-[var(--shadow-sm)]">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">Attachments</h2>
              <span className="text-xs text-[var(--fg-muted)] tabular-slashed">
                {request.attachments.length} / 5 files · max 4 MB
              </span>
            </div>

            {canEditDraft && (
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-5 text-center transition-colors cursor-pointer ${
                  dragActive
                    ? "border-[var(--ring)] bg-[var(--surface-muted)]"
                    : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]"
                }`}
              >
                <span className="text-xs font-medium">
                  {uploading
                    ? "Uploading attachment..."
                    : "Drop a file here or click to browse"}
                </span>
                <span className="mt-1 text-[11px] text-[var(--fg-muted)]">
                  PDF, PNG, JPEG, WebP, GIF, TXT, CSV, DOCX, XLSX
                </span>
                <input
                  type="file"
                  disabled={uploading}
                  onChange={handleUpload}
                  className="hidden"
                />
              </label>
            )}

            {request.attachments.length === 0 ? (
              <p className="text-xs text-[var(--fg-muted)]">No attachments.</p>
            ) : (
              <ul className="space-y-2">
                {request.attachments.map((att) => (
                  <li
                    key={att.publicId}
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <a
                        href={`/api/requests/${request.id}/attachments?publicId=${encodeURIComponent(att.publicId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium hover:underline underline-offset-2 truncate block"
                      >
                        {att.originalFilename}
                      </a>
                      <span className="text-xs text-[var(--fg-muted)] tabular-slashed">
                        {att.mimeType} · {formatBytes(att.size)}
                      </span>
                    </div>
                    {canEditDraft && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAttachment(att.publicId)}
                        className="text-xs font-medium text-rose-600 hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        Remove
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3 text-sm">
            <h2 className="text-sm font-semibold">Details</h2>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--fg-muted)]">Creator</dt>
                <dd className="font-medium">{request.creator.name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--fg-muted)]">Assigned reviewer</dt>
                <dd className="font-medium">
                  {request.reviewer ? request.reviewer.name : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--fg-muted)]">Created</dt>
                <dd>{formatDateTime(request.createdAt)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--fg-muted)]">Submitted</dt>
                <dd>{formatDateTime(request.submittedAt)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--fg-muted)]">Reviewed</dt>
                <dd>{formatDateTime(request.reviewedAt)}</dd>
              </div>
            </dl>
          </section>

          {revisions.length > 1 && (
            <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <h2 className="text-sm font-semibold">Revision lineage</h2>
              <ul className="space-y-2">
                {revisions.map((rev) => (
                  <li
                    key={rev.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <Link
                      href={`/dashboard/requests/${rev.id}`}
                      className={`hover:underline underline-offset-2 ${
                        rev.id === request.id ? "font-semibold" : ""
                      }`}
                    >
                      v{rev.revisionNumber} · {rev.title}
                    </Link>
                    <StatusBadge status={rev.status} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
            <h2 className="text-sm font-semibold">Audit timeline</h2>
            <ol className="space-y-3">
              {history.map((item) => (
                <li
                  key={item.id}
                  className="border-l-2 border-[var(--border)] pl-3 text-xs space-y-0.5"
                >
                  <div className="font-medium">{AUDIT_LABELS[item.action]}</div>
                  <div className="text-[var(--fg-muted)]">
                    {item.actor.name} · {formatDateTime(item.createdAt)}
                  </div>
                  {item.note && (
                    <div className="text-[var(--fg)] pt-0.5 italic">
                      &ldquo;{item.note}&rdquo;
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction === "SUBMIT"
            ? "Submit request for review?"
            : confirmAction === "CANCEL"
              ? "Cancel this request?"
              : confirmAction === "APPROVE"
                ? "Approve request?"
                : "Reject request?"
        }
        description={
          confirmAction === "SUBMIT"
            ? "Once submitted, you can no longer edit this draft. It will be routed to your assigned reviewer."
            : confirmAction === "CANCEL"
              ? "Cancellation is permanent and cannot be undone."
              : confirmAction === "APPROVE"
                ? "Approving marks this request as Accepted and locks the decision."
                : "Rejecting marks this request as Rejected. A reviewer note is required."
        }
        confirmLabel={
          confirmAction === "SUBMIT"
            ? "Submit"
            : confirmAction === "CANCEL"
              ? "Cancel request"
              : confirmAction === "APPROVE"
                ? "Approve"
                : "Reject"
        }
        destructive={confirmAction === "CANCEL" || confirmAction === "REJECT"}
        busy={busy}
        onCancel={() => {
          setConfirmAction(null);
          setActionError(null);
        }}
        onConfirm={executeTransition}
      >
        {(confirmAction === "APPROVE" || confirmAction === "REJECT") && (
          <div>
            <label
              htmlFor="reviewer-note"
              className="block text-xs font-medium mb-1"
            >
              Reviewer note{" "}
              {confirmAction === "REJECT" ? "(required)" : "(optional)"}
            </label>
            <textarea
              id="reviewer-note"
              rows={3}
              required={confirmAction === "REJECT"}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
