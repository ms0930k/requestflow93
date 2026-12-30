import { NextRequest } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertCsrf, createSession, setSessionCookie } from "@/lib/auth";
import { hashPassword, hashToken, normalizeIdentifier } from "@/lib/crypto";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { acceptInvitationSchema } from "@/lib/validation";

interface InvitationLookupRow {
  id: string;
  organization_id: string;
  organization_name: string;
  email: string;
  role: UserRole;
  assigned_reviewer_id: string | null;
  expires_at: Date;
  consumed_at: Date | null;
}

interface AcceptedUserRow {
  user_id: string;
  organization_id: string;
  organization_name: string;
  name: string;
  email: string;
  username: string;
  role: UserRole;
  reviewer_id: string | null;
}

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
    const rows = await prisma.$queryRaw<InvitationLookupRow[]>`
      SELECT * FROM rf93_lookup_invitation(${tokenHash})
    `;
    const invitation = rows[0];

    if (
      !invitation ||
      !isInvitationUsable({
        consumedAt: invitation.consumed_at,
        expiresAt: invitation.expires_at,
      })
    ) {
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
        organizationName: invitation.organization_name,
        expiresAt: invitation.expires_at,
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

    const rows = await prisma.$queryRaw<InvitationLookupRow[]>`
      SELECT * FROM rf93_lookup_invitation(${tokenHash})
    `;
    const invitation = rows[0];

    if (!invitation) {
      throw new AppError("INVALID_INVITATION", "Invitation not found.", 404);
    }

    if (invitation.consumed_at) {
      throw new AppError(
        "INVITATION_CONSUMED",
        "This invitation has already been used.",
        409
      );
    }

    if (invitation.expires_at.getTime() <= now.getTime()) {
      throw new AppError(
        "INVITATION_EXPIRED",
        "This invitation has expired.",
        410
      );
    }

    const passwordHash = await hashPassword(input.password);

    const { user, session } = await prisma.$transaction(async (tx) => {
      const acceptedRows = await tx.$queryRaw<AcceptedUserRow[]>`
        SELECT * FROM rf93_accept_invitation(
          ${tokenHash},
          ${input.name.trim()},
          ${username},
          ${passwordHash}
        )
      `;
      const createdUser = acceptedRows[0];
      if (!createdUser) {
        throw new AppError(
          "INVITATION_UNAVAILABLE",
          "This invitation is no longer available.",
          409
        );
      }

      const sess = await createSession(createdUser.user_id, tx);
      return { user: createdUser, session: sess };
    });

    await setSessionCookie(session.token, session.expiresAt);

    return jsonOk(
      {
        user: {
          id: user.user_id,
          organizationId: user.organization_id,
          organizationName: user.organization_name,
          name: user.name,
          email: user.email,
          username: user.username,
          role: user.role,
          reviewerId: user.reviewer_id,
        },
      },
      201
    );
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2010" &&
      (err.meta as { code?: string } | undefined)?.code === "23505"
    ) {
      return jsonError(
        new AppError(
          "DUPLICATE_USER",
          "An account with this email or username already exists.",
          409
        )
      );
    }
    return jsonError(err);
  }
}
