import { NextRequest } from "next/server";
import { AuditAction, Prisma, RequestStatus, UserRole } from "@prisma/client";
import { withTenantContext } from "@/lib/db";
import { assertCsrf, requireAuth } from "@/lib/auth";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { REQUEST_INCLUDE } from "@/lib/requests";
import {
  createRequestSchema,
  listRequestsQuerySchema,
} from "@/lib/validation";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = listRequestsQuerySchema.parse(rawParams);

    const where: Prisma.RequestWhereInput = {
      organizationId: user.organizationId,
    };

    if (user.role === UserRole.CREATOR) {
      where.creatorId = user.id;
    } else if (user.role === UserRole.REVIEWER) {
      where.reviewerId = user.id;
      where.status = query.status
        ? query.status === RequestStatus.DRAFT
          ? { in: [] }
          : query.status
        : { not: RequestStatus.DRAFT };
    }

    if (query.status && user.role !== UserRole.REVIEWER) {
      where.status = query.status;
    }

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: "insensitive" } },
        { description: { contains: query.search, mode: "insensitive" } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;

    const [requests, total] = await withTenantContext(user, (tx) =>
      Promise.all([
        tx.request.findMany({
          where,
          include: REQUEST_INCLUDE,
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          skip,
          take: query.pageSize,
        }),
        tx.request.count({ where }),
      ])
    );

    return jsonOk({
      requests,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertCsrf(request);
    const user = await requireAuth([UserRole.CREATOR]);
    const body = await request.json();
    const input = createRequestSchema.parse(body);

    const created = await withTenantContext(user, async (tx) => {
      const category = await tx.category.findFirst({
        where: {
          id: input.categoryId,
          organizationId: user.organizationId,
          isActive: true,
        },
        select: { id: true },
      });

      if (!category) {
        throw new AppError(
          "INVALID_CATEGORY",
          "Selected category is invalid or inactive.",
          400
        );
      }

      const req = await tx.request.create({
        data: {
          organizationId: user.organizationId,
          creatorId: user.id,
          categoryId: category.id,
          title: input.title,
          description: input.description,
          attachments: [],
          status: RequestStatus.DRAFT,
          revisionNumber: 1,
        },
        include: REQUEST_INCLUDE,
      });

      await tx.requestHistory.create({
        data: {
          organizationId: user.organizationId,
          requestId: req.id,
          actorId: user.id,
          action: AuditAction.REQUEST_CREATED,
          previousStatus: null,
          newStatus: RequestStatus.DRAFT,
        },
      });

      return req;
    });

    return jsonOk({ request: created }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
