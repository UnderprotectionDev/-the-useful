import { drizzle } from "drizzle-orm/bun-sql";

import type { getDatabase } from "@/db/client.server";
import { logger } from "@/server/logger.server";

export const readSnapshot = async <T>(
  db: NonNullable<ReturnType<typeof getDatabase>>,
  read: (connection: ReturnType<typeof drizzle>) => Promise<T>
): Promise<T> => {
  const { promise, resolve, reject } = Promise.withResolvers<T>();
  let readComplete = false;
  const run = async () => {
    try {
      await db.$client.begin(
        "isolation level repeatable read read only",
        async (connection) => {
          const result = await read(drizzle(connection));
          readComplete = true;
          resolve(result);
        }
      );
    } catch (error) {
      if (readComplete) {
        logger.warn({ operation: "read_snapshot", code: "COMMIT_FAILED" });
      } else {
        reject(error);
      }
    }
  };
  void run();
  return await promise;
};
