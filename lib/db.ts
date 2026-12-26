import { PrismaClient } from "@prisma/client";
const globalDB = globalThis as unknown as { db: PrismaClient };
export const db = (globalDB.db ??= new PrismaClient(
  process.env.VITEST
    ? { datasourceUrl: "file:./test-" + process.pid + ".db" }
    : undefined,
));
