import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";

import { getDatabase } from "@/db/client.server";
import { account, session, user, verification } from "@/db/schema/auth";
import { serverEnv } from "@/env.server";

// Called only against the disposable database prepared by the integration suite.
if (Bun.env.PRIVATE_ACCESS_TEST_DATABASE !== "1") {
  throw new Error("An isolated test database is required");
}
const db = getDatabase();
const {
  BETTER_AUTH_SECRET: secret,
  BETTER_AUTH_URL: baseURL,
  OWNER_ID: ownerId,
} = serverEnv;
if (
  !db ||
  secret === undefined ||
  baseURL === undefined ||
  ownerId === undefined
) {
  throw new Error("Configure isolated test services");
}
const fixture = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { account, session, user, verification },
  }),
  baseURL,
  secret,
  plugins: [testUtils()],
  logger: { disabled: true },
});
const { test: authTest } = await fixture.$context;
const loggedIn = await authTest.login({ userId: ownerId });
const cookie = loggedIn.headers.get("cookie");
if (cookie === null) {
  throw new Error("Missing fixture cookie");
}
// Child process stdout is captured by the Playwright fixture, not logged.
process.stdout.write(cookie);
