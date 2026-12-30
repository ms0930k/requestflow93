import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient, RequestStatus, UserRole } from "@prisma/client";
import { hashPassword } from "@/lib/crypto";
import {
  deletePrivateAttachment,
  readPrivateAttachment,
  uploadPrivateAttachment,
} from "@/lib/storage";

const tempDbPath = path.join(os.tmpdir(), `rf93-sec-test-${Date.now()}.db`);
const tempStorageDir = path.join(
  os.tmpdir(),
  `rf93-sec-storage-${Date.now()}`
);
const tempDbUrl = `file:${tempDbPath}`;
process.env.LOCAL_DEMO_DB_URL = tempDbUrl;
process.env.LOCAL_STORAGE_DIR = tempStorageDir;

let testPrisma: PrismaClient;
let getAuthorizedRequest: typeof import("@/lib/requests").getAuthorizedRequest;
let transitionRequestStatus: typeof import("@/lib/requests").transitionRequestStatus;

let orgAId = "";
let orgAName = "";
let orgBId = "";
let orgBName = "";
let adminAId = "";
let adminBId = "";
let reviewerAId = "";
let creatorA1Id = "";
let creatorA2Id = "";
let catBId = "";
let reqA1DraftId = "";
let reqA1SubmittedId = "";

describe("Local Authorization, Tenant Isolation, Storage & SQLi Security Suite", () => {
  beforeAll(async () => {
    const baseDb = path.resolve(process.cwd(), "prisma", "local-demo.db");
    fs.copyFileSync(baseDb, tempDbPath);
    testPrisma = new PrismaClient({
      datasources: { db: { url: tempDbUrl } },
    });
    await testPrisma.requestHistory.deleteMany();
    await testPrisma.request.deleteMany();
    await testPrisma.invitation.deleteMany();
    await testPrisma.session.deleteMany();
    await testPrisma.category.deleteMany();
    await testPrisma.user.deleteMany();
    await testPrisma.organization.deleteMany();

    const requestsMod = await import("@/lib/requests");
    getAuthorizedRequest = requestsMod.getAuthorizedRequest;
    transitionRequestStatus = requestsMod.transitionRequestStatus;

    const suffix = `${Date.now()}_local_sec`;
    const pwHash = await hashPassword("Password123!");

    const orgA = await testPrisma.organization.create({
      data: { name: `LocalOrgA ${suffix}` },
    });
    const orgB = await testPrisma.organization.create({
      data: { name: `LocalOrgB ${suffix}` },
    });
    orgAId = orgA.id;
    orgAName = orgA.name;
    orgBId = orgB.id;
    orgBName = orgB.name;

    const catA = await testPrisma.category.create({
      data: { organizationId: orgA.id, name: "IT" },
    });
    const catB = await testPrisma.category.create({
      data: { organizationId: orgB.id, name: "IT" },
    });
    catBId = catB.id;

    const adminA = await testPrisma.user.create({
      data: {
        organizationId: orgA.id,
        name: "Admin A",
        email: `admina-${suffix}@test.local`,
        username: `admina_${suffix}`,
        passwordHash: pwHash,
        role: UserRole.COMPANY_ADMIN,
      },
    });
    const adminB = await testPrisma.user.create({
      data: {
        organizationId: orgB.id,
        name: "Admin B",
        email: `adminb-${suffix}@test.local`,
        username: `adminb_${suffix}`,
        passwordHash: pwHash,
        role: UserRole.COMPANY_ADMIN,
      },
    });
    const reviewerA = await testPrisma.user.create({
      data: {
        organizationId: orgA.id,
        name: "Reviewer A",
        email: `reva-${suffix}@test.local`,
        username: `reva_${suffix}`,
        passwordHash: pwHash,
        role: UserRole.REVIEWER,
      },
    });
    const creatorA1 = await testPrisma.user.create({
      data: {
        organizationId: orgA.id,
        name: "Creator A1",
        email: `crea1-${suffix}@test.local`,
        username: `crea1_${suffix}`,
        passwordHash: pwHash,
        role: UserRole.CREATOR,
        reviewerId: reviewerA.id,
      },
    });
    const creatorA2 = await testPrisma.user.create({
      data: {
        organizationId: orgA.id,
        name: "Creator A2",
        email: `crea2-${suffix}@test.local`,
        username: `crea2_${suffix}`,
        passwordHash: pwHash,
        role: UserRole.CREATOR,
        reviewerId: reviewerA.id,
      },
    });

    adminAId = adminA.id;
    adminBId = adminB.id;
    reviewerAId = reviewerA.id;
    creatorA1Id = creatorA1.id;
    creatorA2Id = creatorA2.id;

    const r1 = await testPrisma.request.create({
      data: {
        organizationId: orgA.id,
        creatorId: creatorA1.id,
        categoryId: catA.id,
        title: "A1 Draft",
        description: "Private draft",
        status: RequestStatus.DRAFT,
      },
    });
    const r2 = await testPrisma.request.create({
      data: {
        organizationId: orgA.id,
        creatorId: creatorA1.id,
        reviewerId: reviewerA.id,
        categoryId: catA.id,
        title: "A1 Submitted",
        description: "Submitted",
        status: RequestStatus.SUBMITTED,
        submittedAt: new Date(),
      },
    });

    reqA1DraftId = r1.id;
    reqA1SubmittedId = r2.id;
  });

  afterAll(async () => {
    await testPrisma?.$disconnect();
    const { prisma } = await import("@/lib/db");
    await prisma.$disconnect();
    try {
      fs.rmSync(tempDbPath, { force: true });
    } catch {
      // Windows SQLite file handle release may lag briefly
    }
    fs.rmSync(tempStorageDir, { recursive: true, force: true });
  });

  it("enforces tenant isolation, role visibility, and cross-tenant FK constraints", async () => {
    // Org B admin cannot access Org A request
    await expect(
      getAuthorizedRequest(reqA1SubmittedId, {
        id: adminBId,
        organizationId: orgBId,
        organizationName: orgBName,
        name: "Admin B",
        email: "adminb@test.local",
        username: "adminb",
        role: UserRole.COMPANY_ADMIN,
        reviewerId: null,
      })
    ).rejects.toThrowError(/not found/i);

    // Reviewer cannot access private Draft
    await expect(
      getAuthorizedRequest(reqA1DraftId, {
        id: reviewerAId,
        organizationId: orgAId,
        organizationName: orgAName,
        name: "Reviewer A",
        email: "reva@test.local",
        username: "reva",
        role: UserRole.REVIEWER,
        reviewerId: null,
      })
    ).rejects.toThrowError(/submitted or reviewed/i);

    // Creator A2 cannot access Creator A1 request
    await expect(
      getAuthorizedRequest(reqA1SubmittedId, {
        id: creatorA2Id,
        organizationId: orgAId,
        organizationName: orgAName,
        name: "Creator A2",
        email: "crea2@test.local",
        username: "crea2",
        role: UserRole.CREATOR,
        reviewerId: reviewerAId,
      })
    ).rejects.toThrowError(/own requests/i);

    // Company Admin cannot approve submitted request
    await expect(
      transitionRequestStatus({
        requestId: reqA1SubmittedId,
        targetStatus: RequestStatus.APPROVED,
        user: {
          id: adminAId,
          organizationId: orgAId,
          organizationName: orgAName,
          name: "Admin A",
          email: "admina@test.local",
          username: "admina",
          role: UserRole.COMPANY_ADMIN,
          reviewerId: null,
        },
      })
    ).rejects.toThrowError(/assigned reviewer/i);

    // Composite FK prevents linking Org B category to Org A request
    await expect(
      testPrisma.request.create({
        data: {
          organizationId: orgAId,
          creatorId: creatorA1Id,
          categoryId: catBId,
          title: "Cross-tenant category",
          description: "Should fail FK constraint",
        },
      })
    ).rejects.toThrow();
  });

  it("prevents path traversal and stores/reads/deletes local private attachments safely", async () => {
    const file = new File(["Quote $123"], "../../etc/passwd.txt", {
      type: "text/plain",
    });
    const meta = await uploadPrivateAttachment({
      file,
      organizationId: orgAId,
      requestId: reqA1DraftId,
      uploaderId: creatorA1Id,
    });

    // Safe UUID key used on disk instead of untrusted filename
    expect(meta.publicId).toMatch(
      new RegExp(`^${orgAId}/${reqA1DraftId}/[a-f0-9-]+$`)
    );
    const content = await readPrivateAttachment(meta);
    expect(content.toString("utf8")).toBe("Quote $123");

    await expect(
      readPrivateAttachment({
        ...meta,
        publicId: "../outside/secret.txt",
      })
    ).rejects.toThrowError(/invalid attachment/i);

    await deletePrivateAttachment(meta.publicId);
    await expect(readPrivateAttachment(meta)).rejects.toThrowError(/not found/i);
  });

  it("handles SQL injection payloads as ordinary literal values in Prisma queries", async () => {
    const sqliPayload = "' OR '1'='1'; DROP TABLE \"User\"; --";

    const userMatch = await testPrisma.user.findFirst({
      where: {
        OR: [{ email: sqliPayload }, { username: sqliPayload }],
      },
    });
    expect(userMatch).toBeNull();

    const searchRes = await testPrisma.request.findMany({
      where: {
        organizationId: orgAId,
        OR: [
          { title: { contains: sqliPayload } },
          { description: { contains: sqliPayload } },
        ],
      },
    });
    expect(searchRes).toHaveLength(0);
  });
});
