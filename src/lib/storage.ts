import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { AppError } from "./errors";
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  AttachmentMetadata,
  MAX_ATTACHMENT_BYTES,
} from "./validation";

const SAFE_KEY_PATTERN = /^[a-f0-9-]+$/i;

function getStorageRoot(): string {
  const override = process.env.LOCAL_STORAGE_DIR?.trim();
  return override
    ? path.resolve(override)
    : path.resolve(process.cwd(), "storage", "attachments");
}

function resolveSafeAttachmentPath(publicId: string): string {
  const root = getStorageRoot();
  const segments = publicId.split("/");
  if (
    segments.length !== 3 ||
    segments.some((seg) => !SAFE_KEY_PATTERN.test(seg))
  ) {
    throw new AppError("INVALID_INPUT", "Invalid attachment identifier.", 400);
  }
  const target = path.resolve(root, ...segments);
  const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep;
  if (!target.startsWith(rootWithSep)) {
    throw new AppError("FORBIDDEN", "Invalid attachment path.", 403);
  }
  return target;
}

export function validateAttachmentFile(file: File) {
  if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(file.type)) {
    throw new AppError(
      "UNSUPPORTED_FILE_TYPE",
      "Unsupported file type. Allowed: JPEG, PNG, WebP, GIF, PDF, TXT, CSV, DOCX, XLSX.",
      400
    );
  }
  if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
    throw new AppError(
      "FILE_TOO_LARGE",
      `File size must be between 1 byte and ${Math.floor(MAX_ATTACHMENT_BYTES / (1024 * 1024))} MB.`,
      400
    );
  }
}

export async function uploadPrivateAttachment(params: {
  file: File;
  organizationId: string;
  requestId: string;
  uploaderId: string;
}): Promise<AttachmentMetadata> {
  validateAttachmentFile(params.file);

  const fileId = crypto.randomUUID();
  const publicId = `${params.organizationId}/${params.requestId}/${fileId}`;
  const targetPath = resolveSafeAttachmentPath(publicId);

  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  const buffer = Buffer.from(await params.file.arrayBuffer());
  await fs.writeFile(targetPath, buffer);

  const resourceType: "image" | "raw" = params.file.type.startsWith("image/")
    ? "image"
    : "raw";

  return {
    publicId,
    originalFilename: params.file.name.slice(0, 255) || "attachment",
    mimeType: params.file.type,
    size: params.file.size,
    resourceType,
    uploadedAt: new Date().toISOString(),
    uploadedById: params.uploaderId,
  };
}

export async function readPrivateAttachment(
  attachment: AttachmentMetadata
): Promise<Buffer> {
  const targetPath = resolveSafeAttachmentPath(attachment.publicId);
  try {
    return await fs.readFile(targetPath);
  } catch {
    throw new AppError("NOT_FOUND", "Attachment file not found.", 404);
  }
}

export async function deletePrivateAttachment(publicId: string): Promise<void> {
  const targetPath = resolveSafeAttachmentPath(publicId);
  await fs.rm(targetPath, { force: true });
}
