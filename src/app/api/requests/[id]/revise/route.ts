import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { assertCsrf, requireAuth } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/errors";
import { reviseRejectedRequest } from "@/lib/requests";
import { uuidSchema } from "@/lib/validation";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertCsrf(request);
    const user = await requireAuth([UserRole.CREATOR]);
    const { id } = await context.params;
    const requestId = uuidSchema.parse(id);

    const revision = await reviseRejectedRequest(requestId, user);
    return jsonOk({ request: revision }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
