import { Prisma, PrismaClient, UserRole } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  runtimePrisma: PrismaClient | undefined;
};

function getRuntimeDatabaseUrl(): string {
  const raw = process.env.NEON_RUNTIME_CONNECTION_STRING?.trim();
  if (!raw) {
    throw new Error(
      "Missing required environment variable: NEON_RUNTIME_CONNECTION_STRING. Runtime queries must not use the privileged migration connection."
    );
  }
  try {
    const url = new URL(raw);
    if (!url.searchParams.has("connect_timeout")) {
      url.searchParams.set("connect_timeout", "15");
    }
    return url.toString();
  } catch {
    return raw;
  }
}

export function getRuntimePrisma(): PrismaClient {
  if (!globalForPrisma.runtimePrisma) {
    globalForPrisma.runtimePrisma = new PrismaClient({
      datasources: { db: { url: getRuntimeDatabaseUrl() } },
      log:
        process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });
  }
  return globalForPrisma.runtimePrisma;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getRuntimePrisma();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export async function withTenantContext<T>(
  user: { id: string; organizationId: string; role: UserRole },
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return getRuntimePrisma().$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT
        set_config('app.organization_id', ${user.organizationId}, true),
        set_config('app.user_id', ${user.id}, true),
        set_config('app.user_role', ${user.role}, true)
    `;
    return fn(tx);
  });
}
