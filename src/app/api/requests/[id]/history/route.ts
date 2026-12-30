import { NextRequest } from "next/server";
import { withTenantContext } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/errors";
import { getAuthorizedRequest, REQUEST_USER_SELECT } from "@/lib/requests";
import { uuidSchema } from "@/lib/validation";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const requestId = uuidSchema.parse(id);

    await getAuthorizedRequest(requestId, user);

    const history = await withTenantContext(user, (tx) =>
      tx.requestHistory.findMany({
        where: {
          requestId,
          organizationId: user.organizationId,
        },
        include: {
          actor: { select: REQUEST_USER_SELECT },
        },
        orderBy: { createdAt: "asc" },
      })
    );

    return jsonOk({ history });
  } catch (err) {
    return jsonError(err);
  }
}
