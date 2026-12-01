import { SQL } from "bun";

import { migrateDatabase } from "../src/db/migrate.server";

const url = Bun.env.DATABASE_DIRECT_URL;
if (url === undefined || url.length === 0) {
  throw new Error("DATABASE_DIRECT_URL is required");
}

const client = new SQL(url);
try {
  await migrateDatabase(client);
} finally {
  await client.close();
}
