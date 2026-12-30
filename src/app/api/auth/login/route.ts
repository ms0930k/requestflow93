import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { assertCsrf, createSession, setSessionCookie } from "@/lib/auth";
import { normalizeIdentifier, verifyPassword } from "@/lib/crypto";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { loginSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    assertCsrf(request);
    const body = await request.json();
    const input = loginSchema.parse(body);

    const identifier = normalizeIdentifier(input.identifier);
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
      include: {
        organization: { select: { name: true } },
      },
    });

    if (!user) {
      throw new AppError(
        "INVALID_CREDENTIALS",
        "Invalid email/username or password.",
        401
      );
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError(
        "INVALID_CREDENTIALS",
        "Invalid email/username or password.",
        401
      );
    }

    const session = await createSession(user.id);
    await setSessionCookie(session.token, session.expiresAt);

    return jsonOk({
      user: {
        id: user.id,
        organizationId: user.organizationId,
        organizationName: user.organization.name,
        name: user.name,
        email: user.email,
        username: user.username,
        role: user.role,
        reviewerId: user.reviewerId,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
