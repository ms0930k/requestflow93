import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { prisma } from "./db";
import { generateToken, hashToken } from "./crypto";
import { AppError } from "./errors";
import { getAppBaseUrl } from "./env";

export const SESSION_COOKIE_NAME = "rf93_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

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

  await tx.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const cookieStore = await cookies();
  const isHttps = getAppBaseUrl().startsWith("https://");
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && isHttps,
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
    await prisma.session.deleteMany({ where: { tokenHash } });
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const tokenHash = hashToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          organization: {
            select: { id: true, name: true },
          },
        },
      },
    },
  });

  if (!session) return null;

  if (isSessionExpired(session.expiresAt)) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  return {
    id: session.user.id,
    organizationId: session.user.organizationId,
    organizationName: session.user.organization.name,
    name: session.user.name,
    email: session.user.email,
    username: session.user.username,
    role: session.user.role,
    reviewerId: session.user.reviewerId,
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
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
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
