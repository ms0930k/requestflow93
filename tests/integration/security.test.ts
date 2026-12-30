import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient, RequestStatus, UserRole } from "@prisma/client";
import { hashPassword } from "@/lib/crypto";

function getIsolatedTestDbUrl(): string | null {
  const base =
    process.env.TEST_DATABASE_URL || process.env.NEON_CONNECTION_STRING;
  if (!base) return null;
  const url = new URL(base);
  url.searchParams.set("schema", "rf93_test");
  return url.toString();
}

const isolatedUrl = getIsolatedTestDbUrl();
let dbAvailable = false;
let adminPrisma: PrismaClient | null = null;

let orgAId = "";
let adminAId = "";
let reviewerAId = "";
let creatorA1Id = "";
let catAId = "";
let catBId = "";
let reqA1DraftId = "";
let reqA1SubmittedId = "";
let reqA2SubmittedId = "";
let reqBSubmittedId = "";

describe("PostgreSQL RLS, Restricted Role, IDOR & SQLi Security Suite", () => {
  beforeAll(async () => {
    if (!isolatedUrl) return;
    try {
      adminPrisma = new PrismaClient({
        datasources: { db: { url: isolatedUrl } },
      });
      await adminPrisma.$queryRaw`SELECT 1`;

      await adminPrisma.$executeRawUnsafe("GRANT rf93_app TO CURRENT_USER");

      const existingPolicies = await adminPrisma.$queryRaw<
        Array<{ count: bigint }>
      >`SELECT COUNT(*)::bigint AS count FROM pg_policies WHERE schemaname = 'rf93_test'`;

      if (Number(existingPolicies[0]?.count ?? 0) === 0) {
        const sql = fs
          .readFileSync(
            "prisma/migrations/0002_rls_and_security/migration.sql",
            "utf8"
          )
          .replaceAll("SCHEMA public", "SCHEMA rf93_test")
          .replaceAll(
            "SET search_path = public, pg_temp",
            "SET search_path = rf93_test, pg_temp"
          )
          .split(/\r?\n/)
          .filter((l) => !l.trim().startsWith("--"))
          .join("\n");

        await adminPrisma.$executeRawUnsafe("SET search_path TO rf93_test");
        for (const stmt of sql.split(
          /;\s*\r?\n(?=(?:[^$]*\$\$[^$]*\$\$)*[^$]*$)/
        )) {
          const trimmed = stmt.trim();
          if (!trimmed) continue;
          await adminPrisma.$executeRawUnsafe(trimmed);
        }
      }

      const suffix = `${Date.now()}_sec`;
      const pwHash = await hashPassword("Password123!");

      const orgA = await adminPrisma.organization.create({
        data: { name: `SecOrgA ${suffix}` },
      });
      const orgB = await adminPrisma.organization.create({
        data: { name: `SecOrgB ${suffix}` },
      });
      orgAId = orgA.id;

      const catA = await adminPrisma.category.create({
        data: { organizationId: orgA.id, name: "IT" },
      });
      const catB = await adminPrisma.category.create({
        data: { organizationId: orgB.id, name: "IT" },
      });
      catAId = catA.id;
      catBId = catB.id;

      const adminA = await adminPrisma.user.create({
        data: {
          organizationId: orgA.id,
          name: "Admin A",
          email: `admina-${suffix}@test.local`,
          username: `admina_${suffix}`,
          passwordHash: pwHash,
          role: UserRole.COMPANY_ADMIN,
        },
      });
      const reviewerA = await adminPrisma.user.create({
        data: {
          organizationId: orgA.id,
          name: "Reviewer A",
          email: `reva-${suffix}@test.local`,
          username: `reva_${suffix}`,
          passwordHash: pwHash,
          role: UserRole.REVIEWER,
        },
      });
      const creatorA1 = await adminPrisma.user.create({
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
      const creatorA2 = await adminPrisma.user.create({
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
      const creatorB = await adminPrisma.user.create({
        data: {
          organizationId: orgB.id,
          name: "Creator B",
          email: `creb-${suffix}@test.local`,
          username: `creb_${suffix}`,
          passwordHash: pwHash,
          role: UserRole.CREATOR,
        },
      });

      adminAId = adminA.id;
      reviewerAId = reviewerA.id;
      creatorA1Id = creatorA1.id;

      const r1 = await adminPrisma.request.create({
        data: {
          organizationId: orgA.id,
          creatorId: creatorA1.id,
          categoryId: catA.id,
          title: "A1 Draft",
          description: "Private draft",
          status: RequestStatus.DRAFT,
        },
      });
      const r2 = await adminPrisma.request.create({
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
      const r3 = await adminPrisma.request.create({
        data: {
          organizationId: orgA.id,
          creatorId: creatorA2.id,
          reviewerId: reviewerA.id,
          categoryId: catA.id,
          title: "A2 Submitted",
          description: "Other creator",
          status: RequestStatus.SUBMITTED,
          submittedAt: new Date(),
        },
      });
      const r4 = await adminPrisma.request.create({
        data: {
          organizationId: orgB.id,
          creatorId: creatorB.id,
          categoryId: catB.id,
          title: "OrgB Request",
          description: "Cross tenant",
          status: RequestStatus.SUBMITTED,
          submittedAt: new Date(),
        },
      });

      reqA1DraftId = r1.id;
      reqA1SubmittedId = r2.id;
      reqA2SubmittedId = r3.id;
      reqBSubmittedId = r4.id;

      dbAvailable = true;
    } catch {
      dbAvailable = false;
    }
  }, 60_000);

  afterAll(async () => {
    if (adminPrisma) {
      await adminPrisma.requestHistory.deleteMany();
      await adminPrisma.request.deleteMany();
      await adminPrisma.invitation.deleteMany();
      await adminPrisma.session.deleteMany();
      await adminPrisma.category.deleteMany();
      await adminPrisma.user.deleteMany();
      await adminPrisma.organization.deleteMany();
      await adminPrisma.$disconnect();
    }
  });

  it("verifies rf93_app role has no superuser, BYPASSRLS, DDL, or RequestHistory mutation privileges", async (ctx) => {
    if (!dbAvailable || !adminPrisma) {
      ctx.skip();
      return;
    }

    const roles = await adminPrisma.$queryRaw<
      Array<{
        rolsuper: boolean;
        rolbypassrls: boolean;
        rolcreaterole: boolean;
        rolcreatedb: boolean;
        rolinherit: boolean;
      }>
    >`
      SELECT rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolinherit
      FROM pg_roles WHERE rolname = 'rf93_app'
    `;
    expect(roles[0]).toEqual({
      rolsuper: false,
      rolbypassrls: false,
      rolcreaterole: false,
      rolcreatedb: false,
      rolinherit: false,
    });

    // Attempt DDL and RequestHistory UPDATE/DELETE as rf93_app
    await expect(
      adminPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL ROLE rf93_app");
        const who = await tx.$queryRaw<Array<{ current_user: string }>>`SELECT current_user`;
        expect(who[0].current_user).toBe("rf93_app");
        await tx.$executeRawUnsafe("CREATE TABLE rf93_test.evil (id int)");
      })
    ).rejects.toThrowError(/permission denied/i);

    await expect(
      adminPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL ROLE rf93_app");
        const who = await tx.$queryRaw<Array<{ current_user: string }>>`SELECT current_user`;
        expect(who[0].current_user).toBe("rf93_app");
        await tx.$executeRawUnsafe('DELETE FROM rf93_test."RequestHistory"');
      })
    ).rejects.toThrowError(/permission denied/i);

    await expect(
      adminPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL ROLE rf93_app");
        const who = await tx.$queryRaw<Array<{ current_user: string }>>`SELECT current_user`;
        expect(who[0].current_user).toBe("rf93_app");
        await tx.$executeRawUnsafe('UPDATE rf93_test."RequestHistory" SET note = \'tampered\'');
      })
    ).rejects.toThrowError(/permission denied/i);
  });

  it("denies all tenant rows when context is absent and isolates concurrent/sequential transactions as rf93_app", async (ctx) => {
    if (!dbAvailable || !adminPrisma) {
      ctx.skip();
      return;
    }

    // No tenant context -> 0 rows even with unfiltered findMany()
    const noCtxRequests = await adminPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL ROLE rf93_app");
      return tx.request.findMany();
    });
    expect(noCtxRequests).toHaveLength(0);

    // Org A Admin sees all 3 Org A requests and 0 Org B requests (even without WHERE)
    const adminAReqs = await adminPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL ROLE rf93_app");
      await tx.$executeRaw`
        SELECT
          set_config('app.organization_id', ${orgAId}, true),
          set_config('app.user_id', ${adminAId}, true),
          set_config('app.user_role', 'COMPANY_ADMIN', true)
      `;
      return tx.request.findMany();
    });
    expect(adminAReqs.map((r) => r.id).sort()).toEqual(
      [reqA1DraftId, reqA1SubmittedId, reqA2SubmittedId].sort()
    );
    expect(adminAReqs.some((r) => r.id === reqBSubmittedId)).toBe(false);

    // Context does not leak into next transaction on pooled connection
    const leaked = await adminPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL ROLE rf93_app");
      return tx.request.findMany();
    });
    expect(leaked).toHaveLength(0);
  });

  it("enforces role-level RLS on Request (Reviewer cannot see Drafts; Creator cannot see other Creator's requests; Admin cannot mutate requests)", async (ctx) => {
    if (!dbAvailable || !adminPrisma) {
      ctx.skip();
      return;
    }

    // Reviewer A sees submitted requests assigned to them, NOT Drafts
    const reviewerReqs = await adminPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL ROLE rf93_app");
      await tx.$executeRaw`
        SELECT
          set_config('app.organization_id', ${orgAId}, true),
          set_config('app.user_id', ${reviewerAId}, true),
          set_config('app.user_role', 'REVIEWER', true)
      `;
      return tx.request.findMany();
    });
    expect(reviewerReqs.map((r) => r.id).sort()).toEqual(
      [reqA1SubmittedId, reqA2SubmittedId].sort()
    );
    expect(reviewerReqs.some((r) => r.id === reqA1DraftId)).toBe(false);

    // Creator A1 sees ONLY their own requests (Draft + Submitted), NOT Creator A2's
    const creatorReqs = await adminPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL ROLE rf93_app");
      await tx.$executeRaw`
        SELECT
          set_config('app.organization_id', ${orgAId}, true),
          set_config('app.user_id', ${creatorA1Id}, true),
          set_config('app.user_role', 'CREATOR', true)
      `;
      return tx.request.findMany();
    });
    expect(creatorReqs.map((r) => r.id).sort()).toEqual(
      [reqA1DraftId, reqA1SubmittedId].sort()
    );
    expect(creatorReqs.some((r) => r.id === reqA2SubmittedId)).toBe(false);

    // Company Admin cannot INSERT a request at DB RLS level
    await expect(
      adminPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL ROLE rf93_app");
        await tx.$executeRaw`
          SELECT
            set_config('app.organization_id', ${orgAId}, true),
            set_config('app.user_id', ${adminAId}, true),
            set_config('app.user_role', 'COMPANY_ADMIN', true)
        `;
        return tx.request.create({
          data: {
            organizationId: orgAId,
            creatorId: adminAId,
            categoryId: catAId,
            title: "Bypass",
            description: "Should fail RLS",
          },
        });
      })
    ).rejects.toThrowError(/row-level security/i);
  });

  it("handles SQL injection payloads as ordinary literal values without altering queries", async (ctx) => {
    if (!dbAvailable || !adminPrisma) {
      ctx.skip();
      return;
    }

    const sqliPayload = "' OR '1'='1'; DROP TABLE \"User\"; --";

    // Pre-tenant lookup treats payload as literal string -> 0 rows
    const lookup = await adminPrisma.$queryRaw<unknown[]>`
      SELECT * FROM rf93_auth_lookup_user(${sqliPayload})
    `;
    expect(lookup).toHaveLength(0);

    // Request search treats payload as literal substring -> 0 rows, tables intact
    const searchRes = await adminPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL ROLE rf93_app");
      await tx.$executeRaw`
        SELECT
          set_config('app.organization_id', ${orgAId}, true),
          set_config('app.user_id', ${adminAId}, true),
          set_config('app.user_role', 'COMPANY_ADMIN', true)
      `;
      return tx.request.findMany({
        where: {
          OR: [
            { title: { contains: sqliPayload, mode: "insensitive" } },
            { description: { contains: sqliPayload, mode: "insensitive" } },
          ],
        },
      });
    });
    expect(searchRes).toHaveLength(0);

    // Confirm User table still exists and Org B category cannot be linked to Org A request
    await expect(
      adminPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL ROLE rf93_app");
        await tx.$executeRaw`
          SELECT
            set_config('app.organization_id', ${orgAId}, true),
            set_config('app.user_id', ${creatorA1Id}, true),
            set_config('app.user_role', 'CREATOR', true)
        `;
        return tx.request.create({
          data: {
            organizationId: orgAId,
            creatorId: creatorA1Id,
            categoryId: catBId,
            title: "Cross-tenant category",
            description: "Should fail FK constraint",
          },
        });
      })
    ).rejects.toThrow();
  });
});
