import { UserRole } from "@prisma/client";
import { withTenantContext } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireAuth([UserRole.COMPANY_ADMIN, UserRole.REVIEWER]);

    const users = await withTenantContext(user, (tx) =>
      tx.user.findMany({
        where: {
          organizationId: user.organizationId,
          ...(user.role === UserRole.REVIEWER ? { reviewerId: user.id } : {}),
        },
        select: {
          id: true,
          organizationId: true,
          name: true,
          email: true,
          username: true,
          role: true,
          reviewerId: true,
          createdAt: true,
          reviewer: {
            select: { id: true, name: true, email: true, username: true },
          },
        },
        orderBy: [{ role: "asc" }, { name: "asc" }],
      })
    );

    return jsonOk({ users });
  } catch (err) {
    return jsonError(err);
  }
}
