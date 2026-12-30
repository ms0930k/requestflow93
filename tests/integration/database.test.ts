import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient, RequestStatus, UserRole } from "@prisma/client";
import { hashPassword } from "@/lib/crypto";
import { AppError } from "@/lib/errors";

const tempDbPath = path.join(os.tmpdir(), `rf93-db-test-${Date.now()}.db`);
const tempDbUrl = `file:${tempDbPath}`;
process.env.LOCAL_DEMO_DB_URL = tempDbUrl;

let testPrisma: PrismaClient;
let transitionRequestStatus: typeof import("@/lib/requests").transitionRequestStatus;
let reviseRejectedRequest: typeof import("@/lib/requests").reviseRejectedRequest;
let getAuthorizedRequest: typeof import("@/lib/requests").getAuthorizedRequest;

describe("SQLite Concurrency & Tenancy Integration", () => {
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
    transitionRequestStatus = requestsMod.transitionRequestStatus;
    reviseRejectedRequest = requestsMod.reviseRejectedRequest;
    getAuthorizedRequest = requestsMod.getAuthorizedRequest;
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
  });

  it("allows exactly one concurrent transition (Approve vs Cancel) and preserves audit consistency", async () => {
    const suffix = Date.now().toString();
    const org = await testPrisma.organization.create({
      data: { name: `Concurrency Org ${suffix}` },
    });
    const passwordHash = await hashPassword("Password123!");
    const reviewer = await testPrisma.user.create({
      data: {
        organizationId: org.id,
        name: "Rev",
        email: `rev-${suffix}@example.com`,
        username: `rev_${suffix}`,
        passwordHash,
        role: UserRole.REVIEWER,
      },
    });
    const creator = await testPrisma.user.create({
      data: {
        organizationId: org.id,
        name: "Cre",
        email: `cre-${suffix}@example.com`,
        username: `cre_${suffix}`,
        passwordHash,
        role: UserRole.CREATOR,
        reviewerId: reviewer.id,
      },
    });
    const category = await testPrisma.category.create({
      data: { organizationId: org.id, name: "IT" },
    });
    const req = await testPrisma.request.create({
      data: {
        organizationId: org.id,
        creatorId: creator.id,
        reviewerId: reviewer.id,
        categoryId: category.id,
        title: "Concurrent Test",
        description: "Testing atomic status lock",
        status: RequestStatus.SUBMITTED,
        submittedAt: new Date(),
      },
    });

    const results = await Promise.allSettled([
      transitionRequestStatus({
        requestId: req.id,
        targetStatus: RequestStatus.APPROVED,
        reviewerNote: "Looks good",
        user: {
          id: reviewer.id,
          organizationId: org.id,
          organizationName: org.name,
          name: reviewer.name,
          email: reviewer.email,
          username: reviewer.username,
          role: UserRole.REVIEWER,
          reviewerId: null,
        },
      }),
      transitionRequestStatus({
        requestId: req.id,
        targetStatus: RequestStatus.CANCELLED,
        user: {
          id: creator.id,
          organizationId: org.id,
          organizationName: org.name,
          name: creator.name,
          email: creator.email,
          username: creator.username,
          role: UserRole.CREATOR,
          reviewerId: reviewer.id,
        },
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      AppError
    );
    expect(
      ((rejected[0] as PromiseRejectedResult).reason as AppError).status
    ).toBe(409);

    const finalReq = await testPrisma.request.findUniqueOrThrow({
      where: { id: req.id },
    });
    const history = await testPrisma.requestHistory.findMany({
      where: { requestId: req.id },
    });
    expect(history).toHaveLength(1);
    expect(history[0].newStatus).toBe(finalReq.status);
  });

  it("enforces cross-tenant isolation and preserves original rejected request on revision", async () => {
    const suffix = `${Date.now()}_iso`;
    const passwordHash = await hashPassword("Password123!");
    const orgA = await testPrisma.organization.create({
      data: { name: `Org A ${suffix}` },
    });
    const orgB = await testPrisma.organization.create({
      data: { name: `Org B ${suffix}` },
    });
    const catA = await testPrisma.category.create({
      data: { organizationId: orgA.id, name: "Finance" },
    });
    const creatorA = await testPrisma.user.create({
      data: {
        organizationId: orgA.id,
        name: "Creator A",
        email: `ca-${suffix}@example.com`,
        username: `ca_${suffix}`,
        passwordHash,
        role: UserRole.CREATOR,
      },
    });
    const adminB = await testPrisma.user.create({
      data: {
        organizationId: orgB.id,
        name: "Admin B",
        email: `ab-${suffix}@example.com`,
        username: `ab_${suffix}`,
        passwordHash,
        role: UserRole.COMPANY_ADMIN,
      },
    });

    const rejectedReq = await testPrisma.request.create({
      data: {
        organizationId: orgA.id,
        creatorId: creatorA.id,
        categoryId: catA.id,
        title: "Expense",
        description: "Travel",
        status: RequestStatus.REJECTED,
        reviewerNote: "Need receipt",
      },
    });

    await expect(
      getAuthorizedRequest(rejectedReq.id, {
        id: adminB.id,
        organizationId: orgB.id,
        organizationName: orgB.name,
        name: adminB.name,
        email: adminB.email,
        username: adminB.username,
        role: UserRole.COMPANY_ADMIN,
        reviewerId: null,
      })
    ).rejects.toThrowError(/not found/i);

    const rev = await reviseRejectedRequest(rejectedReq.id, {
      id: creatorA.id,
      organizationId: orgA.id,
      organizationName: orgA.name,
      name: creatorA.name,
      email: creatorA.email,
      username: creatorA.username,
      role: UserRole.CREATOR,
      reviewerId: null,
    });

    expect(rev.status).toBe(RequestStatus.DRAFT);
    expect(rev.revisionNumber).toBe(2);
    expect(rev.previousRequestId).toBe(rejectedReq.id);

    const originalAfter = await testPrisma.request.findUniqueOrThrow({
      where: { id: rejectedReq.id },
    });
    expect(originalAfter.status).toBe(RequestStatus.REJECTED);
    expect(originalAfter.reviewerNote).toBe("Need receipt");
  });
});
