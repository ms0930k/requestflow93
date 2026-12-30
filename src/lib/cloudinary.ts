import { v2 as cloudinary } from "cloudinary";
import { getCloudinaryConfig } from "./env";
import { AppError } from "./errors";
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  AttachmentMetadata,
  MAX_ATTACHMENT_BYTES,
} from "./validation";

function configureCloudinary() {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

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
  configureCloudinary();

  const buffer = Buffer.from(await params.file.arrayBuffer());
  const resourceType: "image" | "raw" = params.file.type.startsWith("image/")
    ? "image"
    : "raw";
  const folder = `requestflow93/${params.organizationId}/${params.requestId}`;

  const result = await new Promise<{
    public_id: string;
    format?: string;
    resource_type: string;
  }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        asset_folder: folder,
        resource_type: resourceType,
        type: "private",
        use_filename: false,
        unique_filename: true,
      },
      (error, uploadResult) => {
        if (error || !uploadResult) {
          reject(error ?? new Error("Cloudinary upload failed."));
          return;
        }
        resolve(uploadResult);
      }
    );
    stream.end(buffer);
  });

  return {
    publicId: result.public_id,
    originalFilename: params.file.name.slice(0, 255) || "attachment",
    mimeType: params.file.type,
    size: params.file.size,
    resourceType,
    format: result.format || MIME_TO_EXT[params.file.type],
    uploadedAt: new Date().toISOString(),
    uploadedById: params.uploaderId,
  };
}

export function getSignedAttachmentUrl(attachment: AttachmentMetadata): string {
  configureCloudinary();
  const expiresAt = Math.floor(Date.now() / 1000) + 300; // 5-minute expiring link
  const format = attachment.format || MIME_TO_EXT[attachment.mimeType] || "";

  return cloudinary.utils.private_download_url(attachment.publicId, format, {
    resource_type: attachment.resourceType,
    type: "private",
    expires_at: expiresAt,
    attachment: false,
  });
}

export async function deletePrivateAttachment(
  publicId: string,
  resourceType: "image" | "raw"
): Promise<void> {
  configureCloudinary();
  await cloudinary.uploader.destroy(publicId, {
    resource_type: resourceType,
    type: "private",
    invalidate: true,
  });
}
