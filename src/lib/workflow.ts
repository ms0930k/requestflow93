import { AuditAction, RequestStatus, UserRole } from "@prisma/client";
import { AppError } from "./errors";

export const STATUS_LABELS: Record<RequestStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Under Review",
  APPROVED: "Accepted",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export const TERMINAL_STATUSES: ReadonlySet<RequestStatus> = new Set([
  RequestStatus.APPROVED,
  RequestStatus.REJECTED,
  RequestStatus.CANCELLED,
]);

export interface TransitionValidationInput {
  currentStatus: RequestStatus;
  targetStatus: RequestStatus;
  actorRole: UserRole;
  actorId: string;
  actorOrganizationId: string;
  requestOrganizationId: string;
  requestCreatorId: string;
  requestReviewerId: string | null;
  creatorAssignedReviewerId?: string | null;
  reviewerNote?: string | null;
}

export interface TransitionValidationResult {
  auditAction: AuditAction;
  normalizedNote: string | null;
}

export function validateTransition(
  input: TransitionValidationInput
): TransitionValidationResult {
  const {
    currentStatus,
    targetStatus,
    actorRole,
    actorId,
    actorOrganizationId,
    requestOrganizationId,
    requestCreatorId,
    requestReviewerId,
    creatorAssignedReviewerId,
    reviewerNote,
  } = input;

  if (actorOrganizationId !== requestOrganizationId) {
    throw new AppError("FORBIDDEN", "Cross-tenant access is denied.", 403);
  }

  if (TERMINAL_STATUSES.has(currentStatus)) {
    throw new AppError(
      "INVALID_TRANSITION",
      `Requests in ${STATUS_LABELS[currentStatus]} status cannot be transitioned.`,
      409
    );
  }

  if (currentStatus === targetStatus) {
    throw new AppError(
      "INVALID_TRANSITION",
      `Request is already in ${STATUS_LABELS[currentStatus]} status.`,
      409
    );
  }

  if (
    currentStatus === RequestStatus.DRAFT &&
    targetStatus === RequestStatus.SUBMITTED
  ) {
    if (actorRole !== UserRole.CREATOR || actorId !== requestCreatorId) {
      throw new AppError(
        "FORBIDDEN",
        "Only the owning creator can submit this draft.",
        403
      );
    }
    if (!creatorAssignedReviewerId) {
      throw new AppError(
        "REVIEWER_REQUIRED",
        "You must have an assigned reviewer before submitting a request.",
        400
      );
    }
    return {
      auditAction: AuditAction.REQUEST_SUBMITTED,
      normalizedNote: null,
    };
  }

  if (
    (currentStatus === RequestStatus.DRAFT ||
      currentStatus === RequestStatus.SUBMITTED) &&
    targetStatus === RequestStatus.CANCELLED
  ) {
    if (actorRole !== UserRole.CREATOR || actorId !== requestCreatorId) {
      throw new AppError(
        "FORBIDDEN",
        "Only the owning creator can cancel this request.",
        403
      );
    }
    return {
      auditAction: AuditAction.REQUEST_CANCELLED,
      normalizedNote: null,
    };
  }

  if (
    currentStatus === RequestStatus.SUBMITTED &&
    (targetStatus === RequestStatus.APPROVED ||
      targetStatus === RequestStatus.REJECTED)
  ) {
    if (actorRole !== UserRole.REVIEWER || actorId !== requestReviewerId) {
      throw new AppError(
        "FORBIDDEN",
        "Only the assigned reviewer can review this request.",
        403
      );
    }

    const trimmedNote = reviewerNote?.trim() || null;

    if (targetStatus === RequestStatus.REJECTED && !trimmedNote) {
      throw new AppError(
        "NOTE_REQUIRED",
        "A non-empty reviewer note is required when rejecting a request.",
        400
      );
    }

    return {
      auditAction:
        targetStatus === RequestStatus.APPROVED
          ? AuditAction.REQUEST_APPROVED
          : AuditAction.REQUEST_REJECTED,
      normalizedNote: trimmedNote,
    };
  }

  throw new AppError(
    "INVALID_TRANSITION",
    `Transition from ${STATUS_LABELS[currentStatus]} to ${STATUS_LABELS[targetStatus]} is not permitted.`,
    409
  );
}
