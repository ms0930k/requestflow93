import { NextRequest } from "next/server";
import { assertCsrf, requireAuth } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/errors";
import { transitionRequestStatus } from "@/lib/requests";
import { transitionRequestSchema, uuidSchema } from "@/lib/validation";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertCsrf(request);
    const user = await requireAuth();
    const { id } = await context.params;
    const requestId = uuidSchema.parse(id);

    const body = await request.json();
    const input = transitionRequestSchema.parse(body);

    const updated = await transitionRequestStatus({
      requestId,
      targetStatus: input.targetStatus,
      reviewerNote: input.reviewerNote,
      user,
    });

    return jsonOk({ request: updated });
  } catch (err) {
    return jsonError(err);
  }
}
