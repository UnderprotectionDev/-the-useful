import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";
import { migrate } from "drizzle-orm/bun-sql/migrator";

const url = Bun.env.DATABASE_DIRECT_URL;
if (url === undefined || url.length === 0) {
  throw new Error("DATABASE_DIRECT_URL is required");
}

const client = new SQL(url);
try {
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
} finally {
  await client.close();
}
