import { describe, expect, it } from "vitest";
import { UserRole } from "@prisma/client";
import { isSessionExpired } from "@/lib/auth";
import { generateToken, hashPassword, hashToken, normalizeIdentifier, verifyPassword } from "@/lib/crypto";
import { validateAttachmentFile } from "@/lib/cloudinary";
import { isInvitationUsable } from "@/app/api/invitations/accept/route";
import {
  MAX_ATTACHMENT_BYTES,
  createInvitationSchema,
  passwordSchema,
  registerSchema,
} from "@/lib/validation";

describe("validation, crypto, and expiration helpers", () => {
  it("enforces bcrypt 72-byte password limit and confirmation match", () => {
    const tooLong = "a".repeat(73);
    expect(passwordSchema.safeParse(tooLong).success).toBe(false);
    expect(passwordSchema.safeParse("ValidPass123!").success).toBe(true);

    const mismatch = registerSchema.safeParse({
      organizationName: "Acme Corp",
      name: "Alice Admin",
      email: "alice@acme.com",
      username: "alice",
      password: "Password123!",
      confirmPassword: "Password456!",
    });
    expect(mismatch.success).toBe(false);
  });

  it("prevents inviting COMPANY_ADMIN via invitation schema", () => {
    const invalid = createInvitationSchema.safeParse({
      email: "bob@acme.com",
      role: UserRole.COMPANY_ADMIN,
    });
    expect(invalid.success).toBe(false);
  });

  it("validates session and invitation expiration and consumption", () => {
    const now = new Date("2026-01-10T12:00:00Z");
    expect(isSessionExpired(new Date("2026-01-10T11:59:59Z"), now)).toBe(true);
    expect(isSessionExpired(new Date("2026-01-10T12:00:01Z"), now)).toBe(false);

    expect(
      isInvitationUsable(
        { consumedAt: null, expiresAt: new Date("2026-01-11T00:00:00Z") },
        now
      )
    ).toBe(true);

    expect(
      isInvitationUsable(
        {
          consumedAt: new Date("2026-01-09T00:00:00Z"),
          expiresAt: new Date("2026-01-11T00:00:00Z"),
        },
        now
      )
    ).toBe(false);

    expect(
      isInvitationUsable(
        { consumedAt: null, expiresAt: new Date("2026-01-09T00:00:00Z") },
        now
      )
    ).toBe(false);
  });

  it("validates allowed and disallowed attachment file types and sizes", () => {
    const validPdf = new File(["%PDF-1.4"], "invoice.pdf", {
      type: "application/pdf",
    });
    expect(() => validateAttachmentFile(validPdf)).not.toThrow();

    const exe = new File(["MZ"], "payload.exe", {
      type: "application/x-msdownload",
    });
    expect(() => validateAttachmentFile(exe)).toThrowError(
      /unsupported file type/i
    );

    const svg = new File(["<svg></svg>"], "xss.svg", {
      type: "image/svg+xml",
    });
    expect(() => validateAttachmentFile(svg)).toThrowError(
      /unsupported file type/i
    );

    const oversized = new File(
      [new Uint8Array(MAX_ATTACHMENT_BYTES + 1)],
      "big.pdf",
      { type: "application/pdf" }
    );
    expect(() => validateAttachmentFile(oversized)).toThrowError(
      /file size must be/i
    );
  });

  it("generates unique tokens, deterministic SHA-256 hashes, and normalizes identifiers", () => {
    const t1 = generateToken();
    const t2 = generateToken();
    expect(t1).not.toBe(t2);
    expect(hashToken(t1)).toHaveLength(64);
    expect(hashToken(t1)).toBe(hashToken(t1));
    expect(normalizeIdentifier("  Alice@Example.COM ")).toBe(
      "alice@example.com"
    );
  });

  it("verifies bcrypt 6.0.0 compatibility with $2b$12$ hashes", async () => {
    const hash = await hashPassword("Password123!");
    expect(hash.startsWith("$2b$12$")).toBe(true);
    expect(await verifyPassword("Password123!", hash)).toBe(true);
    expect(await verifyPassword("WrongPass123!", hash)).toBe(false);
  });
});
