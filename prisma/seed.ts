import path from "node:path";
import bcrypt from "bcrypt";
import { AuditAction, PrismaClient, RequestStatus, UserRole } from "@prisma/client";

const DEFAULT_CATEGORIES = [
  "HR",
  "IT",
  "Finance",
  "Procurement",
  "Operations",
  "General",
] as const;

const dbUrl =
  process.env.LOCAL_DEMO_DB_URL?.trim() ||
  `file:${path.resolve(process.cwd(), "prisma", "local-demo.db")}`;

const prisma = new PrismaClient({
  datasources: { db: { url: dbUrl } },
});

async function seedOrg(params: {
  orgName: string;
  domain: string;
  prefix: string;
  passwordHash: string;
}) {
  const existing = await prisma.user.findUnique({
    where: { email: `admin@${params.domain}` },
    select: { id: true },
  });
  if (existing) {
    console.log(`Skipping ${params.orgName}: already seeded.`);
    return;
  }

  await prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: { name: params.orgName },
    });

    await tx.category.createMany({
      data: DEFAULT_CATEGORIES.map((name) => ({
        organizationId: org.id,
        name,
        isActive: true,
      })),
    });

    const categories = await tx.category.findMany({
      where: { organizationId: org.id },
    });
    const catByName = Object.fromEntries(categories.map((c) => [c.name, c.id]));

    await tx.user.create({
      data: {
        organizationId: org.id,
        name: `${params.prefix} Admin`,
        email: `admin@${params.domain}`,
        username: `${params.prefix.toLowerCase()}_admin`,
        passwordHash: params.passwordHash,
        role: UserRole.COMPANY_ADMIN,
      },
    });

    const reviewer = await tx.user.create({
      data: {
        organizationId: org.id,
        name: `${params.prefix} Reviewer`,
        email: `reviewer@${params.domain}`,
        username: `${params.prefix.toLowerCase()}_reviewer`,
        passwordHash: params.passwordHash,
        role: UserRole.REVIEWER,
      },
    });

    const creator = await tx.user.create({
      data: {
        organizationId: org.id,
        name: `${params.prefix} Creator`,
        email: `creator@${params.domain}`,
        username: `${params.prefix.toLowerCase()}_creator`,
        passwordHash: params.passwordHash,
        role: UserRole.CREATOR,
        reviewerId: reviewer.id,
      },
    });

    const now = new Date();

    const draftReq = await tx.request.create({
      data: {
        organizationId: org.id,
        creatorId: creator.id,
        categoryId: catByName["IT"],
        title: "Monitor stand replacement",
        description: "Dual-arm desk mount for ergonomic workstation setup.",
        status: RequestStatus.DRAFT,
      },
    });
    await tx.requestHistory.create({
      data: {
        organizationId: org.id,
        requestId: draftReq.id,
        actorId: creator.id,
        action: AuditAction.REQUEST_CREATED,
        newStatus: RequestStatus.DRAFT,
      },
    });

    const submittedReq = await tx.request.create({
      data: {
        organizationId: org.id,
        creatorId: creator.id,
        reviewerId: reviewer.id,
        categoryId: catByName["Procurement"],
        title: "Cloud CI runner upgrade",
        description: "Increase monthly build minutes quota for release pipeline.",
        status: RequestStatus.SUBMITTED,
        submittedAt: now,
      },
    });
    await tx.requestHistory.createMany({
      data: [
        {
          organizationId: org.id,
          requestId: submittedReq.id,
          actorId: creator.id,
          action: AuditAction.REQUEST_CREATED,
          newStatus: RequestStatus.DRAFT,
        },
        {
          organizationId: org.id,
          requestId: submittedReq.id,
          actorId: creator.id,
          action: AuditAction.REQUEST_SUBMITTED,
          previousStatus: RequestStatus.DRAFT,
          newStatus: RequestStatus.SUBMITTED,
        },
      ],
    });

    const rejectedReq = await tx.request.create({
      data: {
        organizationId: org.id,
        creatorId: creator.id,
        reviewerId: reviewer.id,
        categoryId: catByName["Finance"],
        title: "Conference travel reimbursement",
        description: "Flight and hotel for annual engineering summit.",
        status: RequestStatus.REJECTED,
        reviewerNote: "Please attach itemized hotel folio before resubmitting.",
        submittedAt: now,
        reviewedAt: now,
      },
    });
    await tx.requestHistory.create({
      data: {
        organizationId: org.id,
        requestId: rejectedReq.id,
        actorId: reviewer.id,
        action: AuditAction.REQUEST_REJECTED,
        previousStatus: RequestStatus.SUBMITTED,
        newStatus: RequestStatus.REJECTED,
        note: "Please attach itemized hotel folio before resubmitting.",
      },
    });

    const approvedReq = await tx.request.create({
      data: {
        organizationId: org.id,
        creatorId: creator.id,
        reviewerId: reviewer.id,
        categoryId: catByName["Operations"],
        title: "Badge access renewal",
        description: "Quarterly lab access renewal for operations team.",
        status: RequestStatus.APPROVED,
        reviewerNote: "Approved per Q1 security policy.",
        submittedAt: now,
        reviewedAt: now,
      },
    });
    await tx.requestHistory.create({
      data: {
        organizationId: org.id,
        requestId: approvedReq.id,
        actorId: reviewer.id,
        action: AuditAction.REQUEST_APPROVED,
        previousStatus: RequestStatus.SUBMITTED,
        newStatus: RequestStatus.APPROVED,
        note: "Approved per Q1 security policy.",
      },
    });
  });

  console.log(`Seeded ${params.orgName}`);
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run demo seed in production.");
  }

  const demoPassword = process.env.DEMO_SEED_PASSWORD || "DemoPass123!";
  if (demoPassword.length < 8) {
    throw new Error("DEMO_SEED_PASSWORD must be at least 8 characters.");
  }

  const passwordHash = await bcrypt.hash(demoPassword, 12);

  await seedOrg({
    orgName: "Northstar Logistics",
    domain: "northstar.local",
    prefix: "Northstar",
    passwordHash,
  });

  await seedOrg({
    orgName: "Meridian Labs",
    domain: "meridian.local",
    prefix: "Meridian",
    passwordHash,
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
