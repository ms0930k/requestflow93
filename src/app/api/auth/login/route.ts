import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertCsrf, createSession, setSessionCookie } from "@/lib/auth";
import { normalizeIdentifier, verifyPassword } from "@/lib/crypto";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { loginSchema } from "@/lib/validation";

interface LookupUserRow {
  id: string;
  organization_id: string;
  organization_name: string;
  name: string;
  email: string;
  username: string;
  password_hash: string;
  role: UserRole;
  reviewer_id: string | null;
}

export async function POST(request: NextRequest) {
  try {
    assertCsrf(request);
    const body = await request.json();
    const input = loginSchema.parse(body);

    const identifier = normalizeIdentifier(input.identifier);
    const rows = await prisma.$queryRaw<LookupUserRow[]>`
      SELECT * FROM rf93_auth_lookup_user(${identifier})
    `;
    const user = rows[0];

    if (!user) {
      throw new AppError(
        "INVALID_CREDENTIALS",
        "Invalid email/username or password.",
        401
      );
    }

    const valid = await verifyPassword(input.password, user.password_hash);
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
        organizationId: user.organization_id,
        organizationName: user.organization_name,
        name: user.name,
        email: user.email,
        username: user.username,
        role: user.role,
        reviewerId: user.reviewer_id,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
