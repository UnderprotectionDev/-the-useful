import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { createDatabase } from "@/db/client.server";
import {
  account as accountTable,
  session as sessionTable,
  user as userTable,
  verification as verificationTable,
} from "@/db/schema/auth";
import { serverEnv } from "@/env.server";

const schema = {
  account: accountTable,
  session: sessionTable,
  user: userTable,
  verification: verificationTable,
};

const configSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  OWNER_GOOGLE_SUBJECT: z.string().min(1),
  OWNER_ID: z.string().min(1),
});

const createAuth = (config: z.infer<typeof configSchema>) => {
  const db = createDatabase(config.DATABASE_URL);
  const isOwner = async (userId: string) => {
    if (userId !== config.OWNER_ID) {
      return false;
    }
    const [account] = await db
      .select({ id: schema.account.id })
      .from(schema.account)
      .where(
        and(
          eq(schema.account.userId, userId),
          eq(schema.account.providerId, "google"),
          eq(schema.account.accountId, config.OWNER_GOOGLE_SUBJECT)
        )
      )
      .limit(1);
    return Boolean(account);
  };
  const auth = betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema }),
    baseURL: config.BETTER_AUTH_URL,
    secret: config.BETTER_AUTH_SECRET,
    logger: { disabled: true },
    onAPIError: { errorURL: "/login?reason=denied" },
    socialProviders: {
      google: {
        clientId: config.GOOGLE_CLIENT_ID,
        clientSecret: config.GOOGLE_CLIENT_SECRET,
        mapProfileToUser: (profile) => {
          if (
            profile.sub !== config.OWNER_GOOGLE_SUBJECT ||
            !profile.email_verified
          ) {
            throw new APIError("FORBIDDEN", { message: "Access denied" });
          }
          return {};
        },
      },
    },
    account: { accountLinking: { enabled: false } },
    session: { cookieCache: { enabled: false } },
    databaseHooks: {
      user: {
        create: {
          // Better Auth requires asynchronous database hooks.
          // oxlint-disable-next-line eslint/require-await
          before: async (user) => ({ data: { ...user, id: config.OWNER_ID } }),
        },
      },
      account: {
        create: {
          // Better Auth requires asynchronous database hooks.
          // oxlint-disable-next-line eslint/require-await
          before: async (account) =>
            account.providerId === "google" &&
            account.accountId === config.OWNER_GOOGLE_SUBJECT &&
            account.userId === config.OWNER_ID,
        },
      },
      session: {
        create: { before: async (session) => await isOwner(session.userId) },
      },
    },
  });
  return { auth, isOwner };
};

let configuredAuth: ReturnType<typeof createAuth> | undefined;

export const getAuth = () => {
  const config = configSchema.safeParse(serverEnv);
  if (!config.success) {
    return null;
  }
  configuredAuth ??= createAuth(config.data);
  return configuredAuth;
};
