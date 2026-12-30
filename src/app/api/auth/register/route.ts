import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertCsrf, createSession, setSessionCookie } from "@/lib/auth";
import { hashPassword, normalizeIdentifier } from "@/lib/crypto";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { DEFAULT_CATEGORIES } from "@/lib/requests";
import { registerSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    assertCsrf(request);
    const body = await request.json();
    const input = registerSchema.parse(body);

    const email = normalizeIdentifier(input.email);
    const username = normalizeIdentifier(input.username);

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
      select: { email: true, username: true },
    });

    if (existing) {
      throw new AppError(
        "DUPLICATE_USER",
        existing.email === email
          ? "An account with this email already exists."
          : "This username is already taken.",
        409
      );
    }

    const passwordHash = await hashPassword(input.password);

    const { user, organization, session } = await prisma.$transaction(
      async (tx) => {
        const org = await tx.organization.create({
          data: { name: input.organizationName.trim() },
        });

        const admin = await tx.user.create({
          data: {
            organizationId: org.id,
            name: input.name.trim(),
            email,
            username,
            passwordHash,
            role: UserRole.COMPANY_ADMIN,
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

        await tx.category.createMany({
          data: DEFAULT_CATEGORIES.map((name) => ({
            organizationId: org.id,
            name,
            isActive: true,
          })),
        });

        const sess = await createSession(admin.id, tx);
        return { user: admin, organization: org, session: sess };
      }
    );

    await setSessionCookie(session.token, session.expiresAt);

    return jsonOk(
      {
        user: {
          ...user,
          organizationName: organization.name,
        },
      },
      201
    );
  } catch (err) {
    return jsonError(err);
  }
}
