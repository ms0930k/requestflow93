import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient, RequestStatus, UserRole } from "@prisma/client";
import { hashPassword } from "@/lib/crypto";
import { AppError } from "@/lib/errors";

function getIsolatedTestDbUrl(): string | null {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const base = process.env.NEON_CONNECTION_STRING;
  if (!base) return null;
  const url = new URL(base);
  url.searchParams.set("schema", "rf93_test");
  return url.toString();
}

const isolatedUrl = getIsolatedTestDbUrl();
if (isolatedUrl) {
  process.env.NEON_CONNECTION_STRING = isolatedUrl;
  process.env.NEON_RUNTIME_CONNECTION_STRING = isolatedUrl;
}

let dbAvailable = false;
let testPrisma: PrismaClient | null = null;
let transitionRequestStatus: typeof import("@/lib/requests").transitionRequestStatus;
let reviseRejectedRequest: typeof import("@/lib/requests").reviseRejectedRequest;
let getAuthorizedRequest: typeof import("@/lib/requests").getAuthorizedRequest;

describe("PostgreSQL Concurrency & Tenancy Integration (isolated schema)", () => {
  beforeAll(async () => {
    if (!isolatedUrl) return;
    try {
      execSync("npx prisma db push --skip-generate --accept-data-loss", {
        env: { ...process.env, NEON_CONNECTION_STRING: isolatedUrl },
        stdio: "pipe",
      });
      testPrisma = new PrismaClient({
        datasources: { db: { url: isolatedUrl } },
      });
      await testPrisma.$queryRaw`SELECT 1`;
      const requestsMod = await import("@/lib/requests");
      transitionRequestStatus = requestsMod.transitionRequestStatus;
      reviseRejectedRequest = requestsMod.reviseRejectedRequest;
      getAuthorizedRequest = requestsMod.getAuthorizedRequest;
      dbAvailable = true;
    } catch {
      dbAvailable = false;
    }
  }, 60_000);

  afterAll(async () => {
    if (testPrisma) {
      await testPrisma.requestHistory.deleteMany();
      await testPrisma.request.deleteMany();
      await testPrisma.invitation.deleteMany();
      await testPrisma.session.deleteMany();
      await testPrisma.category.deleteMany();
      await testPrisma.user.deleteMany();
      await testPrisma.organization.deleteMany();
      await testPrisma.$disconnect();
    }
  });

  it("allows exactly one concurrent transition (Approve vs Cancel) and preserves audit consistency", async (ctx) => {
    if (!dbAvailable || !testPrisma) {
      ctx.skip();
      return;
    }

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

  it("enforces cross-tenant isolation and preserves original rejected request on revision", async (ctx) => {
    if (!dbAvailable || !testPrisma) {
      ctx.skip();
      return;
    }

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

    // Cross-tenant admin cannot view Org A's request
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

    // Creator A creates revision -> new Draft v2, original remains REJECTED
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
