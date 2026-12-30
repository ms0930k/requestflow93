import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertCsrf, createSession, setSessionCookie } from "@/lib/auth";
import { hashPassword, hashToken, normalizeIdentifier } from "@/lib/crypto";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { acceptInvitationSchema } from "@/lib/validation";

export function isInvitationUsable(
  invitation: { consumedAt: Date | null; expiresAt: Date },
  now = new Date()
): boolean {
  return !invitation.consumedAt && invitation.expiresAt.getTime() > now.getTime();
}

export async function GET(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get("token")?.trim();
    if (!token) {
      throw new AppError("INVALID_INVITATION", "Invitation token is required.", 400);
    }

    const tokenHash = hashToken(token);
    const invitation = await prisma.invitation.findUnique({
      where: { tokenHash },
      include: {
        organization: { select: { id: true, name: true } },
      },
    });

    if (!invitation || !isInvitationUsable(invitation)) {
      throw new AppError(
        "INVALID_INVITATION",
        "This invitation is invalid, expired, or has already been used.",
        404
      );
    }

    return jsonOk({
      invitation: {
        email: invitation.email,
        role: invitation.role,
        organizationName: invitation.organization.name,
        expiresAt: invitation.expiresAt,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertCsrf(request);
    const body = await request.json();
    const input = acceptInvitationSchema.parse(body);

    const tokenHash = hashToken(input.token);
    const username = normalizeIdentifier(input.username);
    const now = new Date();

    const invitation = await prisma.invitation.findUnique({
      where: { tokenHash },
      include: {
        organization: { select: { id: true, name: true } },
      },
    });

    if (!invitation) {
      throw new AppError("INVALID_INVITATION", "Invitation not found.", 404);
    }

    if (invitation.consumedAt) {
      throw new AppError(
        "INVITATION_CONSUMED",
        "This invitation has already been used.",
        409
      );
    }

    if (invitation.expiresAt.getTime() <= now.getTime()) {
      throw new AppError(
        "INVITATION_EXPIRED",
        "This invitation has expired.",
        410
      );
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: invitation.email }, { username }],
      },
      select: { email: true, username: true },
    });

    if (existingUser) {
      throw new AppError(
        "DUPLICATE_USER",
        existingUser.email === invitation.email
          ? "An account with this email already exists."
          : "This username is already taken.",
        409
      );
    }

    const passwordHash = await hashPassword(input.password);

    const { user, session } = await prisma.$transaction(async (tx) => {
      const consumed = await tx.invitation.updateMany({
        where: {
          id: invitation.id,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });

      if (consumed.count !== 1) {
        throw new AppError(
          "INVITATION_UNAVAILABLE",
          "This invitation is no longer available.",
          409
        );
      }

      const createdUser = await tx.user.create({
        data: {
          organizationId: invitation.organizationId,
          name: input.name.trim(),
          email: invitation.email,
          username,
          passwordHash,
          role: invitation.role,
          reviewerId:
            invitation.role === UserRole.CREATOR
              ? invitation.assignedReviewerId
              : null,
        },
        select: {
          id: true,
          organizationId: true,
          name: true,
          email: true,
          username: true,
          role: true,
          reviewerId: true,
        },
      });

      const sess = await createSession(createdUser.id, tx);
      return { user: createdUser, session: sess };
    });

    await setSessionCookie(session.token, session.expiresAt);

    return jsonOk(
      {
        user: {
          ...user,
          organizationName: invitation.organization.name,
        },
      },
      201
    );
  } catch (err) {
    return jsonError(err);
  }
}
