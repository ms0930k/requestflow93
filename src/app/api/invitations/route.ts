import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { withTenantContext } from "@/lib/db";
import { assertCsrf, requireAuth } from "@/lib/auth";
import { generateToken, hashToken, normalizeIdentifier } from "@/lib/crypto";
import { getAppBaseUrl } from "@/lib/env";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createInvitationSchema } from "@/lib/validation";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function GET() {
  try {
    const user = await requireAuth([UserRole.COMPANY_ADMIN]);
    const invitations = await withTenantContext(user, (tx) =>
      tx.invitation.findMany({
        where: { organizationId: user.organizationId },
        include: {
          assignedReviewer: { select: { id: true, name: true, email: true } },
          invitedBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
    return jsonOk({ invitations });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertCsrf(request);
    const user = await requireAuth([UserRole.COMPANY_ADMIN]);
    const body = await request.json();
    const input = createInvitationSchema.parse(body);

    const email = normalizeIdentifier(input.email);

    const invitation = await withTenantContext(user, async (tx) => {
      const existingUsers = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM rf93_auth_lookup_user(${email})
      `;
      if (existingUsers.length > 0) {
        throw new AppError(
          "DUPLICATE_USER",
          "A user with this email already exists.",
          409
        );
      }

      let assignedReviewerId: string | null = null;
      if (input.role === UserRole.CREATOR && input.assignedReviewerId) {
        const reviewer = await tx.user.findFirst({
          where: {
            id: input.assignedReviewerId,
            organizationId: user.organizationId,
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
        assignedReviewerId = reviewer.id;
      }

      const rawToken = generateToken();
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);

      const created = await tx.invitation.create({
        data: {
          organizationId: user.organizationId,
          email,
          role: input.role,
          assignedReviewerId,
          invitedById: user.id,
          tokenHash,
          expiresAt,
        },
        include: {
          assignedReviewer: { select: { id: true, name: true, email: true } },
        },
      });

      return { created, rawToken };
    });

    const inviteUrl = `${getAppBaseUrl()}/invite/${encodeURIComponent(invitation.rawToken)}`;

    return jsonOk({ invitation: invitation.created, inviteUrl }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
