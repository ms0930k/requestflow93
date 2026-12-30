import { AuditAction, Prisma, RequestStatus, UserRole } from "@prisma/client";
import { withTenantContext } from "./db";
import { AppError } from "./errors";
import { AuthenticatedUser } from "./auth";
import { validateTransition } from "./workflow";

export const DEFAULT_CATEGORIES = [
  "HR",
  "IT",
  "Finance",
  "Procurement",
  "Operations",
  "General",
] as const;

export const REQUEST_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  username: true,
  role: true,
} as const;

export const REQUEST_INCLUDE = {
  category: { select: { id: true, name: true, isActive: true } },
  creator: { select: REQUEST_USER_SELECT },
  reviewer: { select: REQUEST_USER_SELECT },
} satisfies Prisma.RequestInclude;

export async function getAuthorizedRequest(
  requestId: string,
  user: AuthenticatedUser
) {
  const request = await withTenantContext(user, (tx) =>
    tx.request.findFirst({
      where: {
        id: requestId,
        organizationId: user.organizationId,
      },
      include: REQUEST_INCLUDE,
    })
  );

  if (!request) {
    throw new AppError("NOT_FOUND", "Request not found.", 404);
  }

  if (user.role === UserRole.CREATOR && request.creatorId !== user.id) {
    throw new AppError(
      "FORBIDDEN",
      "You can only access your own requests.",
      403
    );
  }

  if (user.role === UserRole.REVIEWER) {
    if (
      request.reviewerId !== user.id ||
      request.status === RequestStatus.DRAFT
    ) {
      throw new AppError(
        "FORBIDDEN",
        "You can only access submitted or reviewed requests assigned to you.",
        403
      );
    }
  }

  return request;
}

export async function transitionRequestStatus(params: {
  requestId: string;
  targetStatus: RequestStatus;
  reviewerNote?: string | null;
  user: AuthenticatedUser;
}) {
  const { requestId, targetStatus, reviewerNote, user } = params;

  return withTenantContext(user, async (tx) => {
    const existing = await tx.request.findFirst({
      where: {
        id: requestId,
        organizationId: user.organizationId,
      },
    });

    if (!existing) {
      throw new AppError("NOT_FOUND", "Request not found.", 404);
    }

    let creatorAssignedReviewerId: string | null = null;
    if (
      user.role === UserRole.CREATOR &&
      targetStatus === RequestStatus.SUBMITTED
    ) {
      const creator = await tx.user.findFirst({
        where: {
          id: user.id,
          organizationId: user.organizationId,
        },
        select: { reviewerId: true },
      });
      creatorAssignedReviewerId = creator?.reviewerId ?? null;

      if (creatorAssignedReviewerId) {
        const assignedReviewer = await tx.user.findFirst({
          where: {
            id: creatorAssignedReviewerId,
            organizationId: user.organizationId,
            role: UserRole.REVIEWER,
          },
          select: { id: true },
        });
        if (!assignedReviewer) {
          creatorAssignedReviewerId = null;
        }
      }
    }

    const { auditAction, normalizedNote } = validateTransition({
      currentStatus: existing.status,
      targetStatus,
      actorRole: user.role,
      actorId: user.id,
      actorOrganizationId: user.organizationId,
      requestOrganizationId: existing.organizationId,
      requestCreatorId: existing.creatorId,
      requestReviewerId: existing.reviewerId,
      creatorAssignedReviewerId,
      reviewerNote,
    });

    const now = new Date();
    const updateData: Prisma.RequestUncheckedUpdateManyInput = {
      status: targetStatus,
    };

    if (targetStatus === RequestStatus.SUBMITTED) {
      updateData.reviewerId = creatorAssignedReviewerId;
      updateData.submittedAt = now;
    } else if (
      targetStatus === RequestStatus.APPROVED ||
      targetStatus === RequestStatus.REJECTED
    ) {
      updateData.reviewerNote = normalizedNote;
      updateData.reviewedAt = now;
    }

    const whereClause: Prisma.RequestWhereInput = {
      id: existing.id,
      organizationId: user.organizationId,
      status: existing.status,
    };

    if (user.role === UserRole.CREATOR) {
      whereClause.creatorId = user.id;
    } else if (user.role === UserRole.REVIEWER) {
      whereClause.reviewerId = user.id;
    }

    const updated = await tx.request.updateMany({
      where: whereClause,
      data: updateData,
    });

    if (updated.count !== 1) {
      throw new AppError(
        "CONFLICT",
        "Request status changed concurrently. Please refresh and try again.",
        409
      );
    }

    await tx.requestHistory.create({
      data: {
        organizationId: user.organizationId,
        requestId: existing.id,
        actorId: user.id,
        action: auditAction,
        previousStatus: existing.status,
        newStatus: targetStatus,
        note: normalizedNote,
      },
    });

    return tx.request.findUniqueOrThrow({
      where: { id: existing.id },
      include: REQUEST_INCLUDE,
    });
  });
}

export async function reviseRejectedRequest(
  requestId: string,
  user: AuthenticatedUser
) {
  if (user.role !== UserRole.CREATOR) {
    throw new AppError(
      "FORBIDDEN",
      "Only creators can create revisions of rejected requests.",
      403
    );
  }

  return withTenantContext(user, async (tx) => {
    const source = await tx.request.findFirst({
      where: {
        id: requestId,
        organizationId: user.organizationId,
      },
    });

    if (!source) {
      throw new AppError("NOT_FOUND", "Request not found.", 404);
    }

    if (source.creatorId !== user.id) {
      throw new AppError(
        "FORBIDDEN",
        "You can only revise your own requests.",
        403
      );
    }

    if (source.status !== RequestStatus.REJECTED) {
      throw new AppError(
        "INVALID_TRANSITION",
        "Only rejected requests can be revised.",
        409
      );
    }

    const created = await tx.request.create({
      data: {
        organizationId: user.organizationId,
        creatorId: user.id,
        reviewerId: null,
        categoryId: source.categoryId,
        title: source.title,
        description: source.description,
        attachments: source.attachments ?? [],
        status: RequestStatus.DRAFT,
        reviewerNote: null,
        previousRequestId: source.id,
        revisionNumber: source.revisionNumber + 1,
      },
      include: REQUEST_INCLUDE,
    });

    await tx.requestHistory.create({
      data: {
        organizationId: user.organizationId,
        requestId: created.id,
        actorId: user.id,
        action: AuditAction.REVISION_CREATED,
        previousStatus: null,
        newStatus: RequestStatus.DRAFT,
        metadata: {
          sourceRequestId: source.id,
          sourceRevisionNumber: source.revisionNumber,
        },
      },
    });

    return created;
  });
}

export async function getRevisionLineage(
  requestId: string,
  user: AuthenticatedUser
) {
  return withTenantContext(user, async (tx) => {
    const current = await tx.request.findFirst({
      where: { id: requestId, organizationId: user.organizationId },
      include: REQUEST_INCLUDE,
    });
    if (!current) {
      throw new AppError("NOT_FOUND", "Request not found.", 404);
    }
    if (user.role === UserRole.CREATOR && current.creatorId !== user.id) {
      throw new AppError("FORBIDDEN", "You can only access your own requests.", 403);
    }
    if (
      user.role === UserRole.REVIEWER &&
      (current.reviewerId !== user.id || current.status === RequestStatus.DRAFT)
    ) {
      throw new AppError(
        "FORBIDDEN",
        "You can only access submitted or reviewed requests assigned to you.",
        403
      );
    }

    const ancestors: Array<{
      id: string;
      revisionNumber: number;
      status: RequestStatus;
      title: string;
      createdAt: Date;
      reviewedAt: Date | null;
    }> = [];

    let cursorId = current.previousRequestId;
    const visited = new Set<string>([current.id]);

    while (cursorId && !visited.has(cursorId)) {
      visited.add(cursorId);
      const prev = await tx.request.findFirst({
        where: { id: cursorId, organizationId: user.organizationId },
        select: {
          id: true,
          revisionNumber: true,
          status: true,
          title: true,
          createdAt: true,
          reviewedAt: true,
          previousRequestId: true,
        },
      });
      if (!prev) break;
      ancestors.unshift({
        id: prev.id,
        revisionNumber: prev.revisionNumber,
        status: prev.status,
        title: prev.title,
        createdAt: prev.createdAt,
        reviewedAt: prev.reviewedAt,
      });
      cursorId = prev.previousRequestId;
    }

    const descendants: typeof ancestors = [];
    const queue: string[] = [current.id];

    while (queue.length > 0) {
      const parentId = queue.shift()!;
      const children = await tx.request.findMany({
        where: {
          previousRequestId: parentId,
          organizationId: user.organizationId,
          ...(user.role === UserRole.REVIEWER
            ? { reviewerId: user.id, status: { not: RequestStatus.DRAFT } }
            : {}),
        },
        select: {
          id: true,
          revisionNumber: true,
          status: true,
          title: true,
          createdAt: true,
          reviewedAt: true,
        },
        orderBy: { revisionNumber: "asc" },
      });

      for (const child of children) {
        if (!visited.has(child.id)) {
          visited.add(child.id);
          descendants.push(child);
          queue.push(child.id);
        }
      }
    }

    return [
      ...ancestors,
      {
        id: current.id,
        revisionNumber: current.revisionNumber,
        status: current.status,
        title: current.title,
        createdAt: current.createdAt,
        reviewedAt: current.reviewedAt,
      },
      ...descendants,
    ];
  });
}
