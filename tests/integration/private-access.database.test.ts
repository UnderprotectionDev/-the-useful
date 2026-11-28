import { expect, test } from "bun:test";
import path from "node:path";

import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { createRouterClient } from "@orpc/server";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { migrate } from "drizzle-orm/bun-sql/migrator";

import { getDatabase } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { account, session, user, verification } from "@/db/schema/auth";
import { serverEnv } from "@/env.server";
import { downloadAsset } from "@/features/assets/public.server";
import { getAuth } from "@/lib/auth/auth.server";
import { rpcRouter } from "@/server/orpc/router.server";
import { createRpcContext } from "@/server/request-context.server";

// This test requires a freshly created, isolated database and storage directory.
test.if(Bun.env.PRIVATE_ACCESS_TEST_DATABASE === "1")(
  "independent owner sessions open the same Library, retrieve original files, and sign out independently",
  async () => {
    const db = getDatabase();
    const configured = getAuth();
    const {
      BETTER_AUTH_SECRET: secret,
      BETTER_AUTH_URL: baseURL,
      OWNER_ID: ownerId,
      OWNER_GOOGLE_SUBJECT: subject,
      PRIVATE_STORAGE_DIR: directory,
    } = serverEnv;
    if (
      !db ||
      !configured ||
      secret === undefined ||
      baseURL === undefined ||
      ownerId === undefined ||
      subject === undefined ||
      directory === undefined
    ) {
      throw new Error("Configure isolated private-access test services");
    }
    await migrate(db, { migrationsFolder: "./drizzle" });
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
    const owner = await authTest.saveUser(
      authTest.createUser({
        id: ownerId,
        email: "owner@example.test",
        emailVerified: true,
      })
    );
    await db.insert(account).values({
      id: crypto.randomUUID(),
      userId: owner.id,
      accountId: subject,
      providerId: "google",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const assetId = crypto.randomUUID();
    const original = Uint8Array.of(0, 255, 65, 13, 10);
    await db
      .insert(asset)
      .values({ id: assetId, ownerId: owner.id, filename: "original.bin" });
    await Bun.write(path.join(directory, assetId), original);
    const first = await authTest.login({ userId: owner.id });
    const second = await authTest.login({ userId: owner.id });
    const other = await authTest.saveUser(
      authTest.createUser({ email: "other@example.test" })
    );
    const otherSession = await authTest.login({ userId: other.id });
    const libraryClient = (headers: Headers) =>
      createRouterClient(rpcRouter, {
        context: createRpcContext(
          new Request(new URL("/api/rpc", baseURL), { headers })
        ),
      });
    const fileRequest = (headers: Headers) =>
      new Request(new URL(`/api/assets/${assetId}`, baseURL), { headers });
    expect(await libraryClient(first.headers).library.open()).toEqual({
      id: ownerId,
    });
    expect(await libraryClient(second.headers).library.open()).toEqual({
      id: ownerId,
    });
    const response = await downloadAsset(fileRequest(first.headers), assetId);
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(original);
    expect(
      libraryClient(otherSession.headers).library.open()
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const otherResponse = await downloadAsset(
      fileRequest(otherSession.headers),
      assetId
    );
    expect(otherResponse.status).toBe(401);
    const anonymousResponse = await downloadAsset(
      fileRequest(new Headers()),
      assetId
    );
    expect(anonymousResponse.status).toBe(401);
    const signOut = await configured.auth.api.signOut({
      headers: first.headers,
    });
    expect(signOut.success).toBe(true);
    expect(libraryClient(first.headers).library.open()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    const signedOutResponse = await downloadAsset(
      fileRequest(first.headers),
      assetId
    );
    expect(signedOutResponse.status).toBe(401);
    expect(await libraryClient(second.headers).library.open()).toEqual({
      id: ownerId,
    });
  }
);
