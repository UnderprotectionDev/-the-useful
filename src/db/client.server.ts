import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";

import { serverEnv } from "@/env.server";

const createDatabase = (url: string) => drizzle(new SQL(url));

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
