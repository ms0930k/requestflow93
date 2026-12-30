import { describe, expect, it } from "vitest";
import { AuditAction, RequestStatus, UserRole } from "@prisma/client";
import { validateTransition } from "@/lib/workflow";
import { AppError } from "@/lib/errors";

const ORG_A = "11111111-1111-1111-1111-111111111111";
const ORG_B = "22222222-2222-2222-2222-222222222222";
const CREATOR_1 = "33333333-3333-3333-3333-333333333333";
const CREATOR_2 = "44444444-4444-4444-4444-444444444444";
const REVIEWER_1 = "55555555-5555-5555-5555-555555555555";
const REVIEWER_2 = "66666666-6666-6666-6666-666666666666";
const ADMIN_1 = "77777777-7777-7777-7777-777777777777";

describe("validateTransition", () => {
  it("allows owning creator with assigned reviewer to submit a draft", () => {
    const res = validateTransition({
      currentStatus: RequestStatus.DRAFT,
      targetStatus: RequestStatus.SUBMITTED,
      actorRole: UserRole.CREATOR,
      actorId: CREATOR_1,
      actorOrganizationId: ORG_A,
      requestOrganizationId: ORG_A,
      requestCreatorId: CREATOR_1,
      requestReviewerId: null,
      creatorAssignedReviewerId: REVIEWER_1,
    });
    expect(res).toEqual({
      auditAction: AuditAction.REQUEST_SUBMITTED,
      normalizedNote: null,
    });
  });

  it("blocks draft submission when creator has no assigned reviewer", () => {
    expect(() =>
      validateTransition({
        currentStatus: RequestStatus.DRAFT,
        targetStatus: RequestStatus.SUBMITTED,
        actorRole: UserRole.CREATOR,
        actorId: CREATOR_1,
        actorOrganizationId: ORG_A,
        requestOrganizationId: ORG_A,
        requestCreatorId: CREATOR_1,
        requestReviewerId: null,
        creatorAssignedReviewerId: null,
      })
    ).toThrowError(AppError);
  });

  it("allows owning creator to cancel a draft or submitted request", () => {
    for (const status of [RequestStatus.DRAFT, RequestStatus.SUBMITTED]) {
      const res = validateTransition({
        currentStatus: status,
        targetStatus: RequestStatus.CANCELLED,
        actorRole: UserRole.CREATOR,
        actorId: CREATOR_1,
        actorOrganizationId: ORG_A,
        requestOrganizationId: ORG_A,
        requestCreatorId: CREATOR_1,
        requestReviewerId: REVIEWER_1,
      });
      expect(res.auditAction).toBe(AuditAction.REQUEST_CANCELLED);
    }
  });

  it("allows assigned reviewer to approve submitted request with optional note", () => {
    const res = validateTransition({
      currentStatus: RequestStatus.SUBMITTED,
      targetStatus: RequestStatus.APPROVED,
      actorRole: UserRole.REVIEWER,
      actorId: REVIEWER_1,
      actorOrganizationId: ORG_A,
      requestOrganizationId: ORG_A,
      requestCreatorId: CREATOR_1,
      requestReviewerId: REVIEWER_1,
      reviewerNote: "   ",
    });
    expect(res).toEqual({
      auditAction: AuditAction.REQUEST_APPROVED,
      normalizedNote: null,
    });
  });

  it("requires a non-whitespace reviewer note when rejecting", () => {
    expect(() =>
      validateTransition({
        currentStatus: RequestStatus.SUBMITTED,
        targetStatus: RequestStatus.REJECTED,
        actorRole: UserRole.REVIEWER,
        actorId: REVIEWER_1,
        actorOrganizationId: ORG_A,
        requestOrganizationId: ORG_A,
        requestCreatorId: CREATOR_1,
        requestReviewerId: REVIEWER_1,
        reviewerNote: "   ",
      })
    ).toThrowError(/reviewer note is required/i);

    const ok = validateTransition({
      currentStatus: RequestStatus.SUBMITTED,
      targetStatus: RequestStatus.REJECTED,
      actorRole: UserRole.REVIEWER,
      actorId: REVIEWER_1,
      actorOrganizationId: ORG_A,
      requestOrganizationId: ORG_A,
      requestCreatorId: CREATOR_1,
      requestReviewerId: REVIEWER_1,
      reviewerNote: "  Missing cost breakdown  ",
    });
    expect(ok).toEqual({
      auditAction: AuditAction.REQUEST_REJECTED,
      normalizedNote: "Missing cost breakdown",
    });
  });

  it("blocks terminal state transitions", () => {
    for (const terminal of [
      RequestStatus.APPROVED,
      RequestStatus.REJECTED,
      RequestStatus.CANCELLED,
    ]) {
      expect(() =>
        validateTransition({
          currentStatus: terminal,
          targetStatus: RequestStatus.SUBMITTED,
          actorRole: UserRole.CREATOR,
          actorId: CREATOR_1,
          actorOrganizationId: ORG_A,
          requestOrganizationId: ORG_A,
          requestCreatorId: CREATOR_1,
          requestReviewerId: REVIEWER_1,
          creatorAssignedReviewerId: REVIEWER_1,
        })
      ).toThrowError(AppError);
    }
  });

  it("blocks prohibited role and ownership transitions", () => {
    // Company Admin cannot approve
    expect(() =>
      validateTransition({
        currentStatus: RequestStatus.SUBMITTED,
        targetStatus: RequestStatus.APPROVED,
        actorRole: UserRole.COMPANY_ADMIN,
        actorId: ADMIN_1,
        actorOrganizationId: ORG_A,
        requestOrganizationId: ORG_A,
        requestCreatorId: CREATOR_1,
        requestReviewerId: REVIEWER_1,
      })
    ).toThrowError(AppError);

    // Unassigned reviewer cannot approve
    expect(() =>
      validateTransition({
        currentStatus: RequestStatus.SUBMITTED,
        targetStatus: RequestStatus.APPROVED,
        actorRole: UserRole.REVIEWER,
        actorId: REVIEWER_2,
        actorOrganizationId: ORG_A,
        requestOrganizationId: ORG_A,
        requestCreatorId: CREATOR_1,
        requestReviewerId: REVIEWER_1,
      })
    ).toThrowError(AppError);

    // Other creator cannot cancel
    expect(() =>
      validateTransition({
        currentStatus: RequestStatus.DRAFT,
        targetStatus: RequestStatus.CANCELLED,
        actorRole: UserRole.CREATOR,
        actorId: CREATOR_2,
        actorOrganizationId: ORG_A,
        requestOrganizationId: ORG_A,
        requestCreatorId: CREATOR_1,
        requestReviewerId: null,
      })
    ).toThrowError(AppError);

    // Cross-tenant access denied
    expect(() =>
      validateTransition({
        currentStatus: RequestStatus.SUBMITTED,
        targetStatus: RequestStatus.APPROVED,
        actorRole: UserRole.REVIEWER,
        actorId: REVIEWER_1,
        actorOrganizationId: ORG_B,
        requestOrganizationId: ORG_A,
        requestCreatorId: CREATOR_1,
        requestReviewerId: REVIEWER_1,
      })
    ).toThrowError(/cross-tenant/i);
  });
});
