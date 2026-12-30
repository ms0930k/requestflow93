import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { RequestStatus, UserRole } from "@prisma/client";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const USER_ADMIN = "33333333-3333-4333-8333-333333333333";
const USER_CREATOR = "44444444-4444-4444-8444-444444444444";
const USER_REVIEWER = "55555555-5555-4555-8555-555555555555";
const CAT_ID = "66666666-6666-4666-8666-666666666666";
const REQ_ID = "77777777-7777-4777-8777-777777777777";

const mockCookieStore = {
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
};

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => mockCookieStore),
}));

const mockPrisma = {
  $queryRaw: vi.fn(),
  $executeRaw: vi.fn(),
  $transaction: vi.fn(),
  user: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  invitation: { findMany: vi.fn(), create: vi.fn() },
  category: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  request: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn(),
  },
  requestHistory: { findMany: vi.fn(), create: vi.fn() },
};

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
  withTenantContext: vi.fn(async (_user, fn) => fn(mockPrisma)),
}));

vi.mock("@/lib/cloudinary", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cloudinary")>();
  return {
    ...actual,
    uploadPrivateAttachment: vi.fn(async ({ file, uploaderId }) => ({
      publicId: `requestflow93/${ORG_A}/${REQ_ID}/file1`,
      originalFilename: file.name,
      mimeType: file.type,
      size: file.size,
      resourceType: "raw" as const,
      format: "pdf",
      uploadedAt: new Date().toISOString(),
      uploadedById: uploaderId,
    })),
    getSignedAttachmentUrl: vi.fn(
      () => "https://api.cloudinary.com/v1_1/demo/raw/download?signature=mock"
    ),
    deletePrivateAttachment: vi.fn(async () => undefined),
  };
});

function setAuthUser(role: UserRole, orgId = ORG_A) {
  const id =
    role === UserRole.COMPANY_ADMIN
      ? USER_ADMIN
      : role === UserRole.REVIEWER
        ? USER_REVIEWER
        : USER_CREATOR;
  mockCookieStore.get.mockReturnValue({ value: "valid-session-token" });
  mockPrisma.$queryRaw.mockResolvedValueOnce([
    {
      session_id: "sess-1",
      expires_at: new Date(Date.now() + 60_000),
      user_id: id,
      organization_id: orgId,
      organization_name: "Acme",
      name: "Test User",
      email: "test@acme.com",
      username: "testuser",
      role,
      reviewer_id: role === UserRole.CREATOR ? USER_REVIEWER : null,
    },
  ]);
}

function jsonRequest(url: string, method: string, body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

describe("API Route Handler Integration (mocked DB & Cloudinary)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (fn) => fn(mockPrisma));
  });

  it("registers an organization atomically and returns 201", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      {
        user_id: USER_ADMIN,
        organization_id: ORG_A,
        organization_name: "Acme",
        name: "Alice",
        email: "alice@acme.com",
        username: "alice",
        role: UserRole.COMPANY_ADMIN,
        reviewer_id: null,
      },
    ]);
    mockPrisma.$executeRaw.mockResolvedValueOnce(1);

    const res = await POST(
      jsonRequest("http://localhost:3000/api/auth/register", "POST", {
        organizationName: "Acme",
        name: "Alice",
        email: "alice@acme.com",
        username: "alice",
        password: "Password123!",
        confirmPassword: "Password123!",
      })
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.user.role).toBe(UserRole.COMPANY_ADMIN);
    expect(mockCookieStore.set).toHaveBeenCalledTimes(1);
  });

  it("rejects unauthenticated requests to /api/auth/me with 401", async () => {
    const { GET } = await import("@/app/api/auth/me/route");
    mockCookieStore.get.mockReturnValue(undefined);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("prevents Company Admin from creating a request (403)", async () => {
    const { POST } = await import("@/app/api/requests/route");
    setAuthUser(UserRole.COMPANY_ADMIN);
    const res = await POST(
      jsonRequest("http://localhost:3000/api/requests", "POST", {
        categoryId: CAT_ID,
        title: "Laptop",
        description: "Need laptop",
      })
    );
    expect(res.status).toBe(403);
  });

  it("prevents cross-tenant request access (404)", async () => {
    const { GET } = await import("@/app/api/requests/[id]/route");
    setAuthUser(UserRole.COMPANY_ADMIN, ORG_B);
    mockPrisma.request.findFirst.mockResolvedValue(null);

    const res = await GET(
      new NextRequest(`http://localhost:3000/api/requests/${REQ_ID}`),
      { params: Promise.resolve({ id: REQ_ID }) }
    );
    expect(res.status).toBe(404);
  });

  it("returns 409 when concurrent transition updates 0 rows", async () => {
    const { POST } = await import("@/app/api/requests/[id]/transition/route");
    setAuthUser(UserRole.REVIEWER, ORG_A);
    mockPrisma.request.findFirst.mockResolvedValue({
      id: REQ_ID,
      organizationId: ORG_A,
      creatorId: USER_CREATOR,
      reviewerId: USER_REVIEWER,
      status: RequestStatus.SUBMITTED,
    });
    mockPrisma.request.updateMany.mockResolvedValue({ count: 0 });

    const res = await POST(
      jsonRequest(
        `http://localhost:3000/api/requests/${REQ_ID}/transition`,
        "POST",
        { targetStatus: RequestStatus.APPROVED }
      ),
      { params: Promise.resolve({ id: REQ_ID }) }
    );
    expect(res.status).toBe(409);
  });

  it("creates a Draft revision from a Rejected request and returns 201", async () => {
    const { POST } = await import("@/app/api/requests/[id]/revise/route");
    setAuthUser(UserRole.CREATOR, ORG_A);
    mockPrisma.request.findFirst.mockResolvedValue({
      id: REQ_ID,
      organizationId: ORG_A,
      creatorId: USER_CREATOR,
      categoryId: CAT_ID,
      title: "Travel",
      description: "Flight",
      attachments: [],
      status: RequestStatus.REJECTED,
      revisionNumber: 1,
    });
    mockPrisma.request.create.mockResolvedValue({
      id: "88888888-8888-8888-8888-888888888888",
      status: RequestStatus.DRAFT,
      revisionNumber: 2,
      previousRequestId: REQ_ID,
    });

    const res = await POST(
      jsonRequest(`http://localhost:3000/api/requests/${REQ_ID}/revise`, "POST"),
      { params: Promise.resolve({ id: REQ_ID }) }
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.request.revisionNumber).toBe(2);
    expect(data.request.status).toBe(RequestStatus.DRAFT);
  });

  it("enforces attachment authorization and redirects to signed URL on GET", async () => {
    const { GET } = await import("@/app/api/requests/[id]/attachments/route");
    setAuthUser(UserRole.REVIEWER, ORG_A);
    mockPrisma.request.findFirst.mockResolvedValue({
      id: REQ_ID,
      organizationId: ORG_A,
      creatorId: USER_CREATOR,
      reviewerId: USER_REVIEWER,
      status: RequestStatus.SUBMITTED,
      attachments: [
        {
          publicId: `requestflow93/${ORG_A}/${REQ_ID}/file1`,
          originalFilename: "quote.pdf",
          mimeType: "application/pdf",
          size: 1024,
          resourceType: "raw",
          format: "pdf",
          uploadedAt: new Date().toISOString(),
          uploadedById: USER_CREATOR,
        },
      ],
    });

    const url = `http://localhost:3000/api/requests/${REQ_ID}/attachments?publicId=${encodeURIComponent(
      `requestflow93/${ORG_A}/${REQ_ID}/file1`
    )}`;
    const res = await GET(new NextRequest(url), {
      params: Promise.resolve({ id: REQ_ID }),
    });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("cloudinary.com");
  });
});
