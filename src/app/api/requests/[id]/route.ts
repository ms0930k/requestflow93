import { NextRequest } from "next/server";
import { AuditAction, RequestStatus, UserRole } from "@prisma/client";
import { withTenantContext } from "@/lib/db";
import { assertCsrf, requireAuth } from "@/lib/auth";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { getAuthorizedRequest, REQUEST_INCLUDE } from "@/lib/requests";
import { updateRequestSchema, uuidSchema } from "@/lib/validation";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const requestId = uuidSchema.parse(id);

    const req = await getAuthorizedRequest(requestId, user);
    return jsonOk({ request: req });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertCsrf(request);
    const user = await requireAuth([UserRole.CREATOR]);
    const { id } = await context.params;
    const requestId = uuidSchema.parse(id);

    const body = await request.json();
    const input = updateRequestSchema.parse(body);

    const updated = await withTenantContext(user, async (tx) => {
      const existing = await tx.request.findFirst({
        where: {
          id: requestId,
          organizationId: user.organizationId,
        },
      });

      if (!existing) {
        throw new AppError("NOT_FOUND", "Request not found.", 404);
      }

      if (existing.creatorId !== user.id) {
        throw new AppError(
          "FORBIDDEN",
          "You can only edit your own drafts.",
          403
        );
      }

      if (existing.status !== RequestStatus.DRAFT) {
        throw new AppError(
          "INVALID_STATE",
          "Only draft requests can be edited.",
          409
        );
      }

      if (input.categoryId !== undefined) {
        const category = await tx.category.findFirst({
          where: {
            id: input.categoryId,
            organizationId: user.organizationId,
            isActive: true,
          },
          select: { id: true },
        });
        if (!category) {
          throw new AppError(
            "INVALID_CATEGORY",
            "Selected category is invalid or inactive.",
            400
          );
        }
      }

      const result = await tx.request.updateMany({
        where: {
          id: existing.id,
          organizationId: user.organizationId,
          creatorId: user.id,
          status: RequestStatus.DRAFT,
        },
        data: {
          ...(input.categoryId !== undefined
            ? { categoryId: input.categoryId }
            : {}),
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
        },
      });

      if (result.count !== 1) {
        throw new AppError(
          "CONFLICT",
          "Draft could not be updated because its status changed.",
          409
        );
      }

      await tx.requestHistory.create({
        data: {
          organizationId: user.organizationId,
          requestId: existing.id,
          actorId: user.id,
          action: AuditAction.DRAFT_UPDATED,
          previousStatus: RequestStatus.DRAFT,
          newStatus: RequestStatus.DRAFT,
        },
      });

      return tx.request.findUniqueOrThrow({
        where: { id: existing.id },
        include: REQUEST_INCLUDE,
      });
    });

    return jsonOk({ request: updated });
  } catch (err) {
    return jsonError(err);
  }
}
