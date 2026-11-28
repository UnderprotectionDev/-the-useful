import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";

export const createDatabase = (url: string) => drizzle(new SQL(url));
