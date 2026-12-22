import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";

import { account, authRelations, session, user } from "@/db/schema/auth";
import { serverEnv } from "@/env.server";

// Each connection prepares a statement the first time it runs it, which costs an
// extra round trip. A few connections warm up sooner than the default ten.
const connectionLimit = 5;

const createDatabase = (url: string) =>
  drizzle(new SQL(url, { max: connectionLimit }), {
    schema: { account, session, user, ...authRelations },
  });

export type DatabaseTransaction = Parameters<
  Parameters<ReturnType<typeof createDatabase>["transaction"]>[0]
>[0];

let database: ReturnType<typeof createDatabase> | undefined;

export const getDatabase = () => {
  if (serverEnv.DATABASE_URL === undefined) {
    return null;
  }
  database ??= createDatabase(serverEnv.DATABASE_URL);
  return database;
};
