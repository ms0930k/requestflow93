import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { prisma } from "./db";
import { generateToken, hashToken } from "./crypto";
import { AppError } from "./errors";
import { getAppBaseUrl } from "./env";

export const SESSION_COOKIE_NAME = "rf93_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface AuthenticatedUser {
  id: string;
  organizationId: string;
  organizationName: string;
  name: string;
  email: string;
  username: string;
  role: UserRole;
  reviewerId: string | null;
}

export function isSessionExpired(expiresAt: Date, now = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export async function createSession(
  userId: string,
  tx: Prisma.TransactionClient | typeof prisma = prisma
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await tx.$executeRaw`
    SELECT rf93_auth_create_session(${userId}::uuid, ${tokenHash}, ${expiresAt.toISOString()}::timestamp(3))
  `;

  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function destroyCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const tokenHash = hashToken(token);
    await prisma.$executeRaw`SELECT rf93_auth_destroy_session(${tokenHash})`;
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

interface SessionLookupRow {
  session_id: string;
  expires_at: Date;
  user_id: string;
  organization_id: string;
  organization_name: string;
  name: string;
  email: string;
  username: string;
  role: UserRole;
  reviewer_id: string | null;
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const tokenHash = hashToken(token);
  const rows = await prisma.$queryRaw<SessionLookupRow[]>`
    SELECT * FROM rf93_auth_get_session(${tokenHash})
  `;
  const row = rows[0];
  if (!row) return null;

  if (isSessionExpired(row.expires_at)) {
    await prisma.$executeRaw`SELECT rf93_auth_destroy_session(${tokenHash})`;
    return null;
  }

  return {
    id: row.user_id,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    name: row.name,
    email: row.email,
    username: row.username,
    role: row.role,
    reviewerId: row.reviewer_id,
  };
}

export async function requireAuth(
  allowedRoles?: readonly UserRole[]
): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Authentication required.", 401);
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new AppError(
      "FORBIDDEN",
      "You do not have permission to perform this action.",
      403
    );
  }
  return user;
}

export function assertCsrf(request: NextRequest) {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return;
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    // Non-browser API clients (e.g. curl/tests) may omit Origin; SameSite=Lax protects browser forms.
    const referer = request.headers.get("referer");
    if (!referer) return;
    try {
      const refOrigin = new URL(referer).origin;
      if (!isAllowedOrigin(refOrigin, request)) {
        throw new AppError("CSRF_FAILED", "Invalid request origin.", 403);
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError("CSRF_FAILED", "Invalid request referer.", 403);
    }
    return;
  }

  if (!isAllowedOrigin(origin, request)) {
    throw new AppError("CSRF_FAILED", "Invalid request origin.", 403);
  }
}

function isAllowedOrigin(origin: string, request: NextRequest): boolean {
  const allowed = new Set<string>();
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "http";
  if (host) {
    allowed.add(`${proto}://${host}`);
    allowed.add(`https://${host}`);
    allowed.add(`http://${host}`);
  }
  try {
    allowed.add(new URL(getAppBaseUrl()).origin);
  } catch {
    // Ignore invalid APP_BASE_URL during origin fallback
  }
  return allowed.has(origin);
}
