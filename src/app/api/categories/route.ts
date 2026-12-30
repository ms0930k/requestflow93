import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { withTenantContext } from "@/lib/db";
import { assertCsrf, requireAuth } from "@/lib/auth";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createCategorySchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const includeInactive =
      request.nextUrl.searchParams.get("includeInactive") === "true" &&
      user.role === UserRole.COMPANY_ADMIN;

    const categories = await withTenantContext(user, (tx) =>
      tx.category.findMany({
        where: {
          organizationId: user.organizationId,
          ...(includeInactive ? {} : { isActive: true }),
        },
        orderBy: { name: "asc" },
      })
    );

    return jsonOk({ categories });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertCsrf(request);
    const admin = await requireAuth([UserRole.COMPANY_ADMIN]);
    const body = await request.json();
    const input = createCategorySchema.parse(body);

    const category = await withTenantContext(admin, async (tx) => {
      const existingCats = await tx.category.findMany({
        where: { organizationId: admin.organizationId },
        select: { name: true },
      });

      if (
        existingCats.some(
          (c) => c.name.toLowerCase() === input.name.toLowerCase()
        )
      ) {
        throw new AppError(
          "DUPLICATE_CATEGORY",
          "A category with this name already exists.",
          409
        );
      }

      return tx.category.create({
        data: {
          organizationId: admin.organizationId,
          name: input.name,
          isActive: true,
        },
      });
    });

    return jsonOk({ category }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
