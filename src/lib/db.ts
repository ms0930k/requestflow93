import path from "node:path";
import { Prisma, PrismaClient, UserRole } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  runtimePrisma: PrismaClient | undefined;
};

function getLocalDatabaseUrl(): string {
  const override = process.env.LOCAL_DEMO_DB_URL?.trim();
  if (override) return override;
  const dbPath = path.resolve(process.cwd(), "prisma", "local-demo.db");
  return `file:${dbPath}`;
}

export function getRuntimePrisma(): PrismaClient {
  if (!globalForPrisma.runtimePrisma) {
    globalForPrisma.runtimePrisma = new PrismaClient({
      datasources: { db: { url: getLocalDatabaseUrl() } },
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
  _user: { id: string; organizationId: string; role: UserRole },
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return getRuntimePrisma().$transaction(fn);
}
