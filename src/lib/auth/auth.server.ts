import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import {
  account as accountTable,
  session as sessionTable,
  user as userTable,
  verification as verificationTable,
} from "@/db/schema/auth";
import { getAuthConfig } from "@/env.server";

const schema = {
  account: accountTable,
  session: sessionTable,
  user: userTable,
  verification: verificationTable,
};

const createAuth = (
  config: NonNullable<ReturnType<typeof getAuthConfig>>,
  db: NonNullable<ReturnType<typeof getDatabase>>
) => {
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
  const getExpectedSubject = async () =>
    (await getBoundSubject()) ?? config.OWNER_GOOGLE_SUBJECT;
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
          const expectedSubject = await getExpectedSubject();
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
            const expectedSubject = await getExpectedSubject();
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
  const config = getAuthConfig();
  const db = getDatabase();
  if (!config || !db) {
    return null;
  }
  configuredAuth ??= createAuth(config, db);
  return configuredAuth;
};
