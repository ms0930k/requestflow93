import { NextRequest } from "next/server";
import { assertCsrf, destroyCurrentSession } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/errors";

export async function POST(request: NextRequest) {
  try {
    assertCsrf(request);
    await destroyCurrentSession();
    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
