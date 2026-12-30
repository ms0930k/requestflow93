import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { withTenantContext } from "@/lib/db";
import { assertCsrf, requireAuth } from "@/lib/auth";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { updateCategorySchema, uuidSchema } from "@/lib/validation";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertCsrf(request);
    const admin = await requireAuth([UserRole.COMPANY_ADMIN]);
    const { id } = await context.params;
    const categoryId = uuidSchema.parse(id);

    const body = await request.json();
    const input = updateCategorySchema.parse(body);

    const category = await withTenantContext(admin, async (tx) => {
      const existing = await tx.category.findFirst({
        where: {
          id: categoryId,
          organizationId: admin.organizationId,
        },
      });

      if (!existing) {
        throw new AppError("NOT_FOUND", "Category not found.", 404);
      }

      if (
        input.name &&
        input.name.toLowerCase() !== existing.name.toLowerCase()
      ) {
        const orgCats = await tx.category.findMany({
          where: {
            organizationId: admin.organizationId,
            id: { not: categoryId },
          },
          select: { name: true },
        });
        if (
          orgCats.some(
            (c) => c.name.toLowerCase() === input.name!.toLowerCase()
          )
        ) {
          throw new AppError(
            "DUPLICATE_CATEGORY",
            "A category with this name already exists.",
            409
          );
        }
      }

      return tx.category.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
    });

    return jsonOk({ category });
  } catch (err) {
    return jsonError(err);
  }
}
