import { NextRequest } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertCsrf, createSession, setSessionCookie } from "@/lib/auth";
import { hashPassword, normalizeIdentifier } from "@/lib/crypto";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { DEFAULT_CATEGORIES } from "@/lib/requests";
import { registerSchema } from "@/lib/validation";

interface RegisteredRow {
  user_id: string;
  organization_id: string;
  organization_name: string;
  name: string;
  email: string;
  username: string;
  role: UserRole;
  reviewer_id: string | null;
}

export async function POST(request: NextRequest) {
  try {
    assertCsrf(request);
    const body = await request.json();
    const input = registerSchema.parse(body);

    const email = normalizeIdentifier(input.email);
    const username = normalizeIdentifier(input.username);
    const passwordHash = await hashPassword(input.password);
    const categories = [...DEFAULT_CATEGORIES];

    const { user, session } = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<RegisteredRow[]>`
        SELECT * FROM rf93_register_company(
          ${input.organizationName.trim()},
          ${input.name.trim()},
          ${email},
          ${username},
          ${passwordHash},
          ${categories}::text[]
        )
      `;
      const created = rows[0];
      if (!created) {
        throw new AppError("INTERNAL_ERROR", "Registration failed.", 500);
      }
      const sess = await createSession(created.user_id, tx);
      return { user: created, session: sess };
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
