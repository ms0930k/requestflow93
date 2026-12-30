import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { withTenantContext } from "@/lib/db";
import { assertCsrf, requireAuth } from "@/lib/auth";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { assignReviewerSchema, uuidSchema } from "@/lib/validation";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertCsrf(request);
    const admin = await requireAuth([UserRole.COMPANY_ADMIN]);
    const { id } = await context.params;
    const creatorId = uuidSchema.parse(id);

    const body = await request.json();
    const { reviewerId } = assignReviewerSchema.parse(body);

    const updated = await withTenantContext(admin, async (tx) => {
      const creator = await tx.user.findFirst({
        where: {
          id: creatorId,
          organizationId: admin.organizationId,
        },
        select: { id: true, role: true },
      });

      if (!creator) {
        throw new AppError("NOT_FOUND", "User not found.", 404);
      }

      if (creator.role !== UserRole.CREATOR) {
        throw new AppError(
          "INVALID_ROLE",
          "Reviewers can only be assigned to Creator accounts.",
          400
        );
      }

      if (reviewerId) {
        const reviewer = await tx.user.findFirst({
          where: {
            id: reviewerId,
            organizationId: admin.organizationId,
            role: UserRole.REVIEWER,
          },
          select: { id: true },
        });
        if (!reviewer) {
          throw new AppError(
            "INVALID_REVIEWER",
            "Assigned reviewer must be a Reviewer in your organization.",
            400
          );
        }
      }

      return tx.user.update({
        where: { id: creator.id },
        data: { reviewerId },
        select: {
          id: true,
          organizationId: true,
          name: true,
          email: true,
          username: true,
          role: true,
          reviewerId: true,
          reviewer: {
            select: { id: true, name: true, email: true, username: true },
          },
        },
      });
    });

    return jsonOk({ user: updated });
  } catch (err) {
    return jsonError(err);
  }
}
