import { NextRequest, NextResponse } from "next/server";
import { AuditAction, RequestStatus, UserRole } from "@prisma/client";
import { withTenantContext } from "@/lib/db";
import { assertCsrf, requireAuth } from "@/lib/auth";
import {
  deletePrivateAttachment,
  readPrivateAttachment,
  uploadPrivateAttachment,
} from "@/lib/storage";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { getAuthorizedRequest, REQUEST_INCLUDE } from "@/lib/requests";
import {
  MAX_ATTACHMENTS_PER_REQUEST,
  parseAttachments,
  uuidSchema,
} from "@/lib/validation";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const requestId = uuidSchema.parse(id);

    const publicId = request.nextUrl.searchParams.get("publicId")?.trim();
    if (!publicId) {
      throw new AppError(
        "INVALID_INPUT",
        "Attachment publicId is required.",
        400
      );
    }

    const req = await getAuthorizedRequest(requestId, user);
    const attachments = parseAttachments(req.attachments);
    const attachment = attachments.find((a) => a.publicId === publicId);

    if (!attachment) {
      throw new AppError("NOT_FOUND", "Attachment not found.", 404);
    }

    const buffer = await readPrivateAttachment(attachment);
    const safeFilename = attachment.originalFilename.replace(/["\r\n\\]/g, "_");

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Length": String(buffer.byteLength),
        "Content-Disposition": `inline; filename="${safeFilename}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertCsrf(request);
    const user = await requireAuth([UserRole.CREATOR]);
    const { id } = await context.params;
    const requestId = uuidSchema.parse(id);

    const existing = await withTenantContext(user, (tx) =>
      tx.request.findFirst({
        where: { id: requestId, organizationId: user.organizationId },
      })
    );

    if (!existing) {
      throw new AppError("NOT_FOUND", "Request not found.", 404);
    }
    if (existing.creatorId !== user.id) {
      throw new AppError(
        "FORBIDDEN",
        "You can only attach files to your own drafts.",
        403
      );
    }
    if (existing.status !== RequestStatus.DRAFT) {
      throw new AppError(
        "INVALID_STATE",
        "Attachments can only be added to Draft requests.",
        409
      );
    }

    const currentAttachments = parseAttachments(existing.attachments);
    if (currentAttachments.length >= MAX_ATTACHMENTS_PER_REQUEST) {
      throw new AppError(
        "ATTACHMENT_LIMIT",
        `A maximum of ${MAX_ATTACHMENTS_PER_REQUEST} attachments per request is allowed.`,
        400
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new AppError("INVALID_INPUT", "File upload is required.", 400);
    }

    const metadata = await uploadPrivateAttachment({
      file,
      organizationId: user.organizationId,
      requestId: existing.id,
      uploaderId: user.id,
    });

    try {
      const updated = await withTenantContext(user, async (tx) => {
        const fresh = await tx.request.findFirst({
          where: {
            id: existing.id,
            organizationId: user.organizationId,
            creatorId: user.id,
            status: RequestStatus.DRAFT,
          },
        });

        if (!fresh) {
          throw new AppError("CONFLICT", "Draft is no longer editable.", 409);
        }

        const freshAttachments = parseAttachments(fresh.attachments);
        if (freshAttachments.length >= MAX_ATTACHMENTS_PER_REQUEST) {
          throw new AppError(
            "ATTACHMENT_LIMIT",
            `A maximum of ${MAX_ATTACHMENTS_PER_REQUEST} attachments per request is allowed.`,
            400
          );
        }

        const nextAttachments = [...freshAttachments, metadata];
        const res = await tx.request.updateMany({
          where: {
            id: fresh.id,
            organizationId: user.organizationId,
            creatorId: user.id,
            status: RequestStatus.DRAFT,
          },
          data: { attachments: nextAttachments },
        });

        if (res.count !== 1) {
          throw new AppError("CONFLICT", "Draft changed concurrently.", 409);
        }

        await tx.requestHistory.create({
          data: {
            organizationId: user.organizationId,
            requestId: fresh.id,
            actorId: user.id,
            action: AuditAction.ATTACHMENT_ADDED,
            previousStatus: RequestStatus.DRAFT,
            newStatus: RequestStatus.DRAFT,
            metadata: {
              publicId: metadata.publicId,
              originalFilename: metadata.originalFilename,
              size: metadata.size,
            },
          },
        });

        return tx.request.findUniqueOrThrow({
          where: { id: fresh.id },
          include: REQUEST_INCLUDE,
        });
      });

      return jsonOk({ request: updated, attachment: metadata }, 201);
    } catch (txError) {
      await deletePrivateAttachment(metadata.publicId).catch(() => undefined);
      throw txError;
    }
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertCsrf(request);
    const user = await requireAuth([UserRole.CREATOR]);
    const { id } = await context.params;
    const requestId = uuidSchema.parse(id);

    const publicId = request.nextUrl.searchParams.get("publicId")?.trim();
    if (!publicId) {
      throw new AppError(
        "INVALID_INPUT",
        "Attachment publicId is required.",
        400
      );
    }

    const { updated, removed } = await withTenantContext(user, async (tx) => {
      const existing = await tx.request.findFirst({
        where: {
          id: requestId,
          organizationId: user.organizationId,
        },
      });

      if (!existing) {
        throw new AppError("NOT_FOUND", "Request not found.", 404);
      }
      if (existing.creatorId !== user.id) {
        throw new AppError(
          "FORBIDDEN",
          "You can only modify your own drafts.",
          403
        );
      }
      if (existing.status !== RequestStatus.DRAFT) {
        throw new AppError(
          "INVALID_STATE",
          "Attachments can only be removed from Draft requests.",
          409
        );
      }

      const attachments = parseAttachments(existing.attachments);
      const target = attachments.find((a) => a.publicId === publicId);
      if (!target) {
        throw new AppError("NOT_FOUND", "Attachment not found.", 404);
      }

      const remaining = attachments.filter((a) => a.publicId !== publicId);
      const res = await tx.request.updateMany({
        where: {
          id: existing.id,
          organizationId: user.organizationId,
          creatorId: user.id,
          status: RequestStatus.DRAFT,
        },
        data: { attachments: remaining },
      });

      if (res.count !== 1) {
        throw new AppError("CONFLICT", "Draft changed concurrently.", 409);
      }

      await tx.requestHistory.create({
        data: {
          organizationId: user.organizationId,
          requestId: existing.id,
          actorId: user.id,
          action: AuditAction.ATTACHMENT_REMOVED,
          previousStatus: RequestStatus.DRAFT,
          newStatus: RequestStatus.DRAFT,
          metadata: {
            publicId: target.publicId,
            originalFilename: target.originalFilename,
          },
        },
      });

      const refreshed = await tx.request.findUniqueOrThrow({
        where: { id: existing.id },
        include: REQUEST_INCLUDE,
      });

      return { updated: refreshed, removed: target };
    });

    const orgRequests = await withTenantContext(user, (tx) =>
      tx.request.findMany({
        where: { organizationId: user.organizationId },
        select: { attachments: true },
      })
    );
    const stillReferenced = orgRequests.some((r) =>
      parseAttachments(r.attachments).some(
        (a) => a.publicId === removed.publicId
      )
    );
    if (!stillReferenced) {
      await deletePrivateAttachment(removed.publicId).catch(() => undefined);
    }

    return jsonOk({ request: updated });
  } catch (err) {
    return jsonError(err);
  }
}
