import { apiKey } from "@better-auth/api-key";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { and, eq } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import {
  account as accountTable,
  apikey,
  session as sessionTable,
  user as userTable,
  verification as verificationTable,
} from "@/db/schema/auth";
import { getAuthConfig } from "@/env.server";
import { connectionNameMaxLength } from "@/features/agent-access/schemas";

const deniedURL = "/login?reason=denied";
export const agentKeyConfigId = "agent-connection";
export const agentKeyStorageUnavailable = "AGENT_KEY_STORAGE_UNAVAILABLE";

const schema = {
  account: accountTable,
  apikey,
  session: sessionTable,
  user: userTable,
  verification: verificationTable,
};

// The API-key plugin preserves APIError codes but treats other storage
// exceptions as invalid credentials. Keep its credential checks authoritative.
const withAgentKeyStorageError = async <T>(
  model: string,
  operation: Promise<T>
) => {
  try {
    return await operation;
  } catch (error) {
    if (model !== "apikey") {
      throw error;
    }
    throw APIError.from("SERVICE_UNAVAILABLE", {
      code: agentKeyStorageUnavailable,
      message: "Agent connection storage temporarily unavailable.",
    });
  }
};

const createAuth = (
  config: NonNullable<ReturnType<typeof getAuthConfig>>,
  db: NonNullable<ReturnType<typeof getDatabase>>
) => {
  const createAdapter = drizzleAdapter(db, { provider: "pg", schema });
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
    database: (options) => {
      const adapter = createAdapter(options);
      return {
        ...adapter,
        findOne: async <T>(query: Parameters<typeof adapter.findOne>[0]) =>
          await withAgentKeyStorageError(
            query.model,
            adapter.findOne<T>(query)
          ),
        update: async <T>(query: Parameters<typeof adapter.update>[0]) =>
          await withAgentKeyStorageError(query.model, adapter.update<T>(query)),
        delete: async (query) => {
          await withAgentKeyStorageError(query.model, adapter.delete(query));
        },
      };
    },
    baseURL: config.BETTER_AUTH_URL,
    secret: config.BETTER_AUTH_SECRET,
    logger: { disabled: true },
    // The owner RPC surface is the only public key-management interface.
    disabledPaths: [
      "/api-key/create",
      "/api-key/get",
      "/api-key/list",
      "/api-key/update",
      "/api-key/delete",
    ],
    plugins: [
      apiKey({
        configId: agentKeyConfigId,
        requireName: true,
        maximumNameLength: connectionNameMaxLength,
        disableKeyHashing: false,
        enableSessionForAPIKeys: false,
        startingCharactersConfig: { shouldStore: false },
        // Its counter resets only after an idle window, which locks out steady
        // clients. `limitApplicationRequest` limits each connection instead.
        rateLimit: { enabled: false },
      }),
    ],
    hooks: {
      // Better Auth requires asynchronous hooks.
      // oxlint-disable-next-line eslint/require-await
      after: createAuthMiddleware(async (context) => {
        // Private images stay in the browser cache; drop them with the session.
        if (context.path === "/sign-out") {
          context.setHeader("Clear-Site-Data", '"cache"');
        }
      }),
    },
    onAPIError: { errorURL: deniedURL },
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
            // Other statuses reach the browser as a JSON body.
            throw new APIError("FOUND", undefined, { location: deniedURL });
          }
          return {};
        },
      },
    },
    account: { accountLinking: { enabled: false } },
    advanced: { database: { joins: true } },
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
  return { auth, isOwner, ownerId: config.OWNER_ID };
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
