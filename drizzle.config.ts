import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/auth.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_DIRECT_URL ?? "" },
});
