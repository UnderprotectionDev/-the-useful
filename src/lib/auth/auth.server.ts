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

const configSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    OWNER_GOOGLE_SUBJECT: z.string().min(1).optional(),
    OWNER_GOOGLE_EMAIL: z.email().optional(),
    OWNER_ID: z.string().min(1),
  })
  .refine(
    (config) =>
      config.OWNER_GOOGLE_SUBJECT !== undefined ||
      config.OWNER_GOOGLE_EMAIL !== undefined
  );

const createAuth = (config: z.infer<typeof configSchema>) => {
  const db = createDatabase(config.DATABASE_URL);
  const getBoundSubject = async () => {
    const [account] = await db
      .select({ subject: schema.account.accountId })
      .from(schema.account)
      .where(
        and(
          eq(schema.account.userId, config.OWNER_ID),
          eq(schema.account.providerId, "google")
        )
      )
      .limit(1);
    return account?.subject;
  };
  const isOwner = async (userId: string) => {
    if (userId !== config.OWNER_ID) {
      return false;
    }
    const subject = await getBoundSubject();
    return (
      subject !== undefined &&
      (config.OWNER_GOOGLE_SUBJECT === undefined ||
        subject === config.OWNER_GOOGLE_SUBJECT)
    );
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
        prompt: "select_account",
        mapProfileToUser: async (profile) => {
          const boundSubject = await getBoundSubject();
          const expectedSubject = boundSubject ?? config.OWNER_GOOGLE_SUBJECT;
          const isAllowed =
            expectedSubject === undefined
              ? profile.email.toLowerCase() ===
                config.OWNER_GOOGLE_EMAIL?.toLowerCase()
              : profile.sub === expectedSubject;
          if (!profile.email_verified || !isAllowed) {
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
          before: async (account) => {
            const boundSubject = await getBoundSubject();
            const expectedSubject = boundSubject ?? config.OWNER_GOOGLE_SUBJECT;
            return (
              account.providerId === "google" &&
              account.userId === config.OWNER_ID &&
              (expectedSubject === undefined ||
                account.accountId === expectedSubject)
            );
          },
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
