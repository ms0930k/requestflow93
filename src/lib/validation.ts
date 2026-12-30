import { RequestStatus, UserRole } from "@prisma/client";
import { z } from "zod";

export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024; // 4 MB (within Vercel 4.5 MB body limit)
export const MAX_ATTACHMENTS_PER_REQUEST = 5;

export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

export const uuidSchema = z.string().uuid("Invalid identifier format.");

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .refine(
    (val) => Buffer.byteLength(val, "utf8") <= 72,
    "Password must not exceed 72 bytes."
  );

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters.")
  .max(32, "Username must not exceed 32 characters.")
  .regex(
    /^[a-zA-Z0-9._-]+$/,
    "Username may only contain letters, numbers, dots, underscores, and hyphens."
  );

export const registerSchema = z
  .object({
    organizationName: z
      .string()
      .trim()
      .min(2, "Organization name must be at least 2 characters.")
      .max(100, "Organization name must not exceed 100 characters."),
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(80, "Name must not exceed 80 characters."),
    email: z.string().trim().email("Invalid email address.").max(255),
    username: usernameSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Email or username is required.").max(255),
  password: z
    .string()
    .min(1, "Password is required.")
    .refine(
      (val) => Buffer.byteLength(val, "utf8") <= 72,
      "Invalid credentials."
    ),
});

export const createInvitationSchema = z.object({
  email: z.string().trim().email("Invalid email address.").max(255),
  role: z.enum([UserRole.CREATOR, UserRole.REVIEWER]),
  assignedReviewerId: uuidSchema.optional().nullable(),
});

export const acceptInvitationSchema = z
  .object({
    token: z.string().trim().min(1, "Invitation token is required."),
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(80, "Name must not exceed 80 characters."),
    username: usernameSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const assignReviewerSchema = z.object({
  reviewerId: uuidSchema.nullable(),
});

export const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(60, "Category name must not exceed 60 characters."),
});

export const updateCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Category name cannot be empty.")
      .max(60, "Category name must not exceed 60 characters.")
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.name !== undefined || data.isActive !== undefined, {
    message: "Provide at least one field to update.",
  });

export const attachmentMetadataSchema = z.object({
  publicId: z.string().min(1).max(255),
  originalFilename: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(120),
  size: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
  resourceType: z.enum(["image", "raw"]),
  format: z.string().max(32).optional(),
  uploadedAt: z.string().datetime(),
  uploadedById: uuidSchema,
});

export type AttachmentMetadata = z.infer<typeof attachmentMetadataSchema>;

export const attachmentsArraySchema = z.array(attachmentMetadataSchema);

export function parseAttachments(raw: unknown): AttachmentMetadata[] {
  const result = attachmentsArraySchema.safeParse(raw);
  return result.success ? result.data : [];
}

export const createRequestSchema = z.object({
  categoryId: uuidSchema,
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(160, "Title must not exceed 160 characters."),
  description: z
    .string()
    .trim()
    .min(1, "Description is required.")
    .max(5000, "Description must not exceed 5000 characters."),
});

export const updateRequestSchema = z
  .object({
    categoryId: uuidSchema.optional(),
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters.")
      .max(160, "Title must not exceed 160 characters.")
      .optional(),
    description: z
      .string()
      .trim()
      .min(1, "Description is required.")
      .max(5000, "Description must not exceed 5000 characters.")
      .optional(),
  })
  .refine(
    (data) =>
      data.categoryId !== undefined ||
      data.title !== undefined ||
      data.description !== undefined,
    { message: "Provide at least one field to update." }
  );

export const transitionRequestSchema = z.object({
  targetStatus: z.nativeEnum(RequestStatus),
  reviewerNote: z.string().max(2000).optional().nullable(),
});

export const listRequestsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.nativeEnum(RequestStatus).optional(),
  categoryId: uuidSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
