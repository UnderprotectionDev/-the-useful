import { beforeAll, describe, expect, spyOn, test } from "bun:test";
import { tmpdir } from "node:os";
import path from "node:path";

import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createRouterClient, isDefinedError, safe } from "@orpc/server";
import { TextWriter, Uint8ArrayReader, ZipReader } from "@zip.js/zip.js";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { S3Client } from "bun";
import { eq, getTableColumns, sql } from "drizzle-orm";
import sharp from "sharp";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { migrateDatabase } from "@/db/migrate.server";
import { asset } from "@/db/schema/assets";
import { account, apikey, session, user, verification } from "@/db/schema/auth";
import { collection, collectionInitialization } from "@/db/schema/collections";
import { item, itemAsset } from "@/db/schema/items";
import { serverEnv } from "@/env.server";
import {
  downloadAsset,
  handleAgentUpload,
} from "@/features/assets/public.server";
import {
  downloadCollectionPackage,
  downloadLibraryExport,
} from "@/features/export/public.server";
import { assetReferences } from "@/features/items/content/serialization";
import {
  handleAgentAssetDownload,
  listItemSuccessors,
} from "@/features/items/public.server";
import type {
  BrowseItemSummary,
  ContentDocument,
  WorkbenchPosition,
} from "@/features/items/schemas";
import { agentKeyConfigId, getAuth } from "@/lib/auth/auth.server";
import { handleMcpRequest } from "@/server/mcp/handler.server";
import { rpcRouter } from "@/server/orpc/router.server";
import { createRpcContext } from "@/server/request-context.server";

import {
  legacyEntries,
  legacyFileBytes,
  legacyFileId,
  legacyImageBytes,
  legacyImageId,
  legacyItemId,
  migrateThrough,
  seedLegacyContent,
} from "./fixtures/legacy-content";
import { seedRichContent } from "./fixtures/rich-content";

const encodeJwtPart = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const cookieHeader = (headers: Headers) =>
  headers
    .getSetCookie()
    .map((cookie) => cookie.split(";", 1)[0])
    .join("; ");

// Requires a freshly created, isolated database and an empty storage bucket.
const setupFixture = async () => {
  const db = getDatabase();
  const configured = getAuth();
  const {
    BETTER_AUTH_SECRET: secret,
    BETTER_AUTH_URL: baseURL,
    OWNER_ID: ownerId,
    S3_ENDPOINT: endpoint,
    S3_BUCKET: bucket,
    S3_ACCESS_KEY_ID: accessKeyId,
    S3_SECRET_ACCESS_KEY: secretAccessKey,
  } = serverEnv;
  if (
    !db ||
    !configured ||
    secret === undefined ||
    baseURL === undefined ||
    ownerId === undefined ||
    endpoint === undefined ||
    bucket === undefined ||
    accessKeyId === undefined ||
    secretAccessKey === undefined
  ) {
    throw new Error("Configure isolated private-access test services");
  }
  await migrateThrough(db, 6);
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
    accountId: "test-owner-subject",
    providerId: "google",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const assetId = crypto.randomUUID();
  const original = Uint8Array.of(0, 255, 65, 13, 10);
  await db
    .insert(asset)
    .values({ id: assetId, ownerId: owner.id, filename: "original.bin" });
  const storage = new S3Client({
    endpoint,
    bucket,
    accessKeyId,
    secretAccessKey,
    region: "auto",
  });
  await storage.write(assetId, original);
  const storedKeys = async () => {
    const { contents = [] } = await storage.list();
    return new Set(contents.map(({ key }) => key));
  };
  const other = await authTest.saveUser(
    authTest.createUser({ email: "other@example.test" })
  );
  const otherSession = await authTest.login({ userId: other.id });
  // RPC calls are POST; Start loaders call the router with the page's GET.
  const libraryClient = (headers: Headers, method = "POST") =>
    createRouterClient(rpcRouter, {
      context: createRpcContext(
        new Request(new URL("/api/rpc", baseURL), { headers, method })
      ),
    });
  const fileRequest = (headers: Headers) =>
    new Request(new URL(`/api/assets/${assetId}`, baseURL), { headers });
  const sessions = async () => ({
    first: await authTest.login({ userId: owner.id }),
    second: await authTest.login({ userId: owner.id }),
  });
  const { first, second } = await sessions();
  // Seed a legacy Collection against its old schema; current application
  // writers must not run before the full migration has completed.
  const legacyCollectionId = crypto.randomUUID();
  await db.execute(sql`INSERT INTO collection (id, owner_id, name)
    VALUES (${legacyCollectionId}, ${owner.id}, 'Legacy fixture')`);
  await seedLegacyContent(db, owner.id, legacyCollectionId);
  await storage.write(legacyImageId, legacyImageBytes);
  await storage.write(legacyFileId, legacyFileBytes);
  // A malformed legacy record must stop migration without discarding valid records.
  const invalidId = crypto.randomUUID();
  await db.execute(sql`INSERT INTO item_content (id, item_id, position, content)
    VALUES (${invalidId}, ${legacyItemId}, 5, '{"kind":"text","text":"Example","unexpected":true}'::jsonb)`);
  const [failedMigration] = await Promise.allSettled([
    migrateDatabase(db.$client),
  ]);
  expect(failedMigration).toMatchObject({ status: "rejected" });
  const [unchanged] = await db.execute(
    sql`SELECT count(*)::int AS count FROM item_content WHERE item_id = ${legacyItemId}`
  );
  expect(unchanged).toMatchObject({ count: 6 });
  await db.execute(
    sql`UPDATE item_content SET content = '{"kind":"link","url":"https://example.test:99999/"}'::jsonb WHERE id = ${invalidId}`
  );
  const [invalidUrlMigration] = await Promise.allSettled([
    migrateDatabase(db.$client),
  ]);
  expect(invalidUrlMigration?.status).toBe("rejected");
  if (invalidUrlMigration?.status === "rejected") {
    const reason: unknown = invalidUrlMigration.reason;
    expect(reason).toBeInstanceOf(Error);
    expect(reason instanceof Error && reason.message).toBe(
      "Invalid legacy Item Content URL; migration aborted"
    );
  }
  const [stillUnchanged] = await db.execute(
    sql`SELECT count(*)::int AS count FROM item_content WHERE item_id = ${legacyItemId}`
  );
  expect(stillUnchanged).toMatchObject({ count: 6 });
  await db.execute(sql`DELETE FROM item_content WHERE id = ${invalidId}`);
  await migrateThrough(db, 19);
  // The historical Agent fixture needs Spaces from the old schema before the
  // current Collection writer can run.
  await db.execute(
    sql`INSERT INTO collection_initialization (owner_id) VALUES (${owner.id})`
  );
  await db.execute(sql`INSERT INTO collection (id, owner_id, name)
    SELECT gen_random_uuid(), ${owner.id}, name
    FROM unnest(ARRAY['Design', 'Engineering', 'Product', 'AI & Workflows']) AS name`);
  const history = await libraryClient(first.headers).agentAccess.create({
    name: "Historical Revision Agent",
    create: true,
    read: false,
  });
  const historicalItems = {
    untouched: crypto.randomUUID(),
    revisedByOwner: crypto.randomUUID(),
    nonDefaultState: crypto.randomUUID(),
    absentConnection: crypto.randomUUID(),
  };
  const historicalDocument = sql`'{"version":1,"doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Initial steps"}]}]}}'::jsonb`;
  const historicalOrigin = "agent:Historical Revision Agent";
  await db.execute(sql`INSERT INTO item (id, owner_id, title, content, origin, created_by_connection_id, revision, stance, updated_at)
    VALUES
      (${historicalItems.untouched}, ${owner.id}, 'Historical recipe', ${historicalDocument}, ${historicalOrigin}, ${history.connection.id}, 0, 'unspecified', now()),
      (${historicalItems.revisedByOwner}, ${owner.id}, 'Restored historical recipe', ${historicalDocument}, ${historicalOrigin}, ${history.connection.id}, 2, 'unspecified', now()),
      (${historicalItems.nonDefaultState}, ${owner.id}, 'Historical Rule', ${historicalDocument}, ${historicalOrigin}, ${history.connection.id}, 0, 'rule', now()),
      (${historicalItems.absentConnection}, ${owner.id}, 'Historical recipe without a persisted connection', ${historicalDocument}, ${historicalOrigin}, null, 0, 'unspecified', now())`);
  await migrateDatabase(db.$client);
  const [roots, simultaneousRoots] = await Promise.all([
    libraryClient(first.headers).collections.list(),
    libraryClient(second.headers).collections.list(),
  ]);
  expect(simultaneousRoots).toEqual(roots);
  const initialDesign = roots.find(({ name }) => name === "Design");
  if (!initialDesign) {
    throw new Error("Missing Design Space");
  }
  const client = libraryClient(first.headers);
  const migratedDetail = await client.items.detail({ id: legacyItemId });
  expect(migratedDetail.memberships).toEqual([
    { collectionId: legacyCollectionId, path: "Legacy fixture" },
  ]);
  const legacyBrowse = await client.collections.listItems({
    id: legacyCollectionId,
  });
  expect(legacyBrowse.defaultView).toBe("list");
  const legacyGuidance = await client.collections.getGuidance({
    id: legacyCollectionId,
  });
  expect(legacyGuidance.createdAt).toBeNull();
  // Relocate the fixture without writing to the Item (preserving its legacy
  // Revision and timestamps for the migration assertions below).
  await db.execute(sql`UPDATE membership SET collection_id = ${initialDesign.id}
    WHERE collection_id = ${legacyCollectionId}`);
  await db.delete(collection).where(eq(collection.id, legacyCollectionId));
  await seedRichContent(db, owner.id);

  const captureTargets = async (headers: Headers, name: string) => {
    const { collections } = libraryClient(headers);
    const entries = await collections.list();
    const design = entries.find(
      (entry) => entry.name === "Design" && entry.parentId === null
    );
    if (!design) {
      throw new Error("Missing Design Space");
    }
    const child = await collections.create({ name, parentId: design.id });
    return { design, child };
  };
  return {
    db,
    configured,
    ownerId,
    storage,
    storedKeys,
    assetId,
    original,
    otherSession,
    otherId: other.id,
    libraryClient,
    fileRequest,
    sessions,
    captureTargets,
    history,
    historicalItems,
  };
};

// Older Membership and Lifecycle cases still assert all direct Items,
// traversing the same paginated owner procedure.
const packageManifest = z.looseObject({
  rootCollectionId: z.uuid(),
  collections: z.array(
    z.looseObject({
      id: z.uuid(),
      parentId: z.uuid().nullable(),
      readmePath: z.string(),
    })
  ),
  items: z.array(
    z.looseObject({
      id: z.uuid(),
      lifecycle: z.string(),
      markdownPath: z.string(),
      packagePaths: z.array(z.string()),
    })
  ),
  memberships: z.array(z.object({ collectionId: z.uuid(), itemId: z.uuid() })),
});

const requestPackage = async (headers: Headers, id: string, query = "") =>
  await downloadCollectionPackage(
    new Request(
      new URL(`/api/collections/${id}/package${query}`, "http://127.0.0.1"),
      { headers }
    ),
    id
  );

const libraryManifest = z.looseObject({
  collections: z.array(z.looseObject({ id: z.uuid() })),
  items: z.array(z.looseObject({ lifecycle: z.string() })),
  assets: z.array(z.looseObject({ id: z.uuid() })),
});

const readZipManifest = async (response: Response) => {
  expect(response.status).toBe(200);
  const zip = new ZipReader(
    new Uint8ArrayReader(new Uint8Array(await response.arrayBuffer()))
  );
  try {
    const entries = await zip.getEntries();
    const manifestEntry = entries.find(({ filename }) =>
      /(?:^|\/)manifest\.json$/u.test(filename)
    );
    if (!manifestEntry || manifestEntry.directory) {
      throw new Error("Missing package manifest");
    }
    return {
      entryNames: entries.map(({ filename }) => filename),
      manifest: z
        .unknown()
        .parse(JSON.parse(await manifestEntry.getData(new TextWriter()))),
    };
  } finally {
    await zip.close();
  }
};

// Lists page by number or continue from the place a page names.
const everyPage = async <T extends { id: string }>(
  read: (input: {
    page: number;
    after?: WorkbenchPosition;
  }) => Promise<
    { items: T[] } & (
      | { hasNext: boolean; next?: undefined }
      | { next: WorkbenchPosition | null }
    )
  >,
  page = 0,
  after?: WorkbenchPosition
): Promise<T[]> => {
  const result = await read({ page, after });
  const more = "hasNext" in result ? result.hasNext : result.next !== null;
  return more
    ? [
        ...result.items,
        ...(await everyPage(read, page + 1, result.next ?? undefined)),
      ]
    : result.items;
};

const readPackageManifest = async (response: Response) => {
  const { entryNames, manifest } = await readZipManifest(response);
  return { entryNames, manifest: packageManifest.parse(manifest) };
};

const listCollectionItems = async (
  client: ReturnType<Awaited<ReturnType<typeof setupFixture>>["libraryClient"]>,
  id: string,
  page = 0
): Promise<BrowseItemSummary[]> => {
  const result = await client.collections.listItems({ id, page });
  if (!result.hasNext) {
    return result.items;
  }
  return [
    ...result.items,
    ...(await listCollectionItems(client, id, page + 1)),
  ];
};

const checkMcpPermission = async (
  client: Client,
  name: string,
  allowed: boolean
) => {
  const result = await client.callTool({ name, arguments: {} });
  if (allowed) {
    expect(result.structuredContent).toEqual({ allowed: true });
    expect(result.isError).not.toBe(true);
  } else {
    expect(result.isError).toBe(true);
  }
};

const readMcpToolError = (result: unknown) => {
  const { content } = z
    .object({
      isError: z.literal(true),
      content: z.tuple([
        z.object({ type: z.literal("text"), text: z.string() }),
      ]),
    })
    .parse(result);
  return z
    .object({ code: z.string(), data: z.unknown().optional() })
    .parse(JSON.parse(content[0].text));
};

const expectMcpToolError = (result: unknown, code: string) => {
  expect(readMcpToolError(result).code).toBe(code);
};

const requestAgentUpload = async (
  origin: URL,
  credential: string,
  paths: string[],
  files: File[]
) => {
  const body = new FormData();
  body.set("paths", JSON.stringify(paths));
  for (const file of files) {
    body.append("files", file);
  }
  return await fetch(new URL("/api/agent/uploads", origin), {
    method: "POST",
    headers: { Authorization: `Bearer ${credential}` },
    body,
  });
};

const uploadedBatch = z.object({
  uploadBatchId: z.uuid(),
  attachments: z.array(
    z.object({ assetId: z.uuid(), relativePath: z.string() })
  ),
});

const serveAgentMedia = () =>
  Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    routes: {
      "/api/mcp": handleMcpRequest,
      "/api/agent/uploads": { POST: handleAgentUpload },
      "/api/agent/items/:itemId/assets/:assetId": async (request) =>
        await handleAgentAssetDownload(request, request.params),
      "/api/assets/:assetId": async (request) =>
        await downloadAsset(request, request.params.assetId),
    },
    fetch: () => new Response("Not found", { status: 404 }),
  });

const withAgentClient = async (
  credential: string,
  run: (agent: Client, origin: URL) => Promise<void>
) => {
  const server = serveAgentMedia();
  const agent = new Client({ name: "agent-item-integration", version: "1" });
  try {
    await agent.connect(
      new StreamableHTTPClientTransport(new URL("/api/mcp", server.url), {
        requestInit: { headers: { Authorization: `Bearer ${credential}` } },
      })
    );
    await run(agent, server.url);
  } finally {
    await agent.close();
    await server.stop(true);
  }
};

describe.if(Bun.env.PRIVATE_ACCESS_TEST_DATABASE === "1")(
  "Owner Library",
  () => {
    let fixture: Awaited<ReturnType<typeof setupFixture>>;
    beforeAll(async () => {
      fixture = await setupFixture();
    });
    test("owner creates separate Agent connections and sees only saved metadata", async () => {
      const { first, second } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const codex = await client.agentAccess.create({
        name: "Contract Codex",
        read: true,
        create: false,
      });
      const claude = await client.agentAccess.create({
        name: "Contract Claude Code",
        read: false,
        create: true,
      });
      expect(codex.connection.id).not.toBe(claude.connection.id);
      expect(codex.credential !== claude.credential).toBe(true);
      expect(codex.credential.length).toBeGreaterThan(32);
      const connections = await fixture
        .libraryClient(second.headers)
        .agentAccess.list();
      expect(connections.find(({ id }) => id === codex.connection.id)).toEqual(
        codex.connection
      );
      expect(connections.find(({ id }) => id === claude.connection.id)).toEqual(
        claude.connection
      );
      expect(JSON.stringify(connections).includes(codex.credential)).toBe(
        false
      );
      expect(JSON.stringify(connections).includes(claude.credential)).toBe(
        false
      );
      // Hash-only storage is a persistence invariant, not visible to an owner client.
      const [stored] = await fixture.db
        .select({
          hash: apikey.key,
          start: apikey.start,
        })
        .from(apikey)
        .where(eq(apikey.id, codex.connection.id));
      const digest = new Bun.CryptoHasher("sha256")
        .update(codex.credential)
        .digest("base64url");
      expect(stored?.hash === digest).toBe(true);
      expect(stored?.start).toBeNull();
    });
    test("an Agent connection name belongs to one active connection", async () => {
      const { first } = await fixture.sessions();
      const { agentAccess } = fixture.libraryClient(first.headers);
      const input = { name: "Single name", read: true, create: false };
      const { connection } = await agentAccess.create(input);
      expect(
        await safe(agentAccess.create({ ...input, name: " Single name " }))
      ).toMatchObject({ error: { code: "CONFLICT" } });
      const entries = await agentAccess.list();
      expect(entries.filter(({ name }) => name === input.name)).toHaveLength(1);
      await agentAccess.revoke({ id: connection.id });
      const reused = await agentAccess.create(input);
      expect(reused.connection.name).toBe(input.name);
    });
    test("owner can manage active Agent connections after more than 100 retained revocations", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers).agentAccess;
      const reader = fixture.libraryClient(second.headers).agentAccess;
      const historicalKey = (index: number) => ({
        id: crypto.randomUUID(),
        configId: "agent-connection",
        name: `Historical connection ${index}`,
        referenceId: fixture.ownerId,
        key: crypto.randomUUID(),
        enabled: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const retained = Array.from({ length: 101 }, (_, index) =>
        historicalKey(index)
      );
      const outsideScope = [
        { ...historicalKey(101), referenceId: fixture.otherId, enabled: true },
        { ...historicalKey(102), configId: "other-config", enabled: true },
      ];
      await fixture.db.insert(apikey).values([...retained, ...outsideScope]);
      const active = await writer.create({
        name: "Active after revocations",
        read: true,
        create: false,
      });
      const entries = await reader.list();
      expect(entries.find(({ id }) => id === active.connection.id)).toEqual(
        active.connection
      );
      const excluded = new Set<string>(
        [...retained, ...outsideScope].map(({ id }) => id)
      );
      expect(entries.some(({ id }) => excluded.has(id))).toBe(false);
      const updated = await writer.update({
        id: active.connection.id,
        read: false,
        create: true,
      });
      const afterUpdate = await reader.list();
      expect(afterUpdate.find(({ id }) => id === active.connection.id)).toEqual(
        updated
      );
      await writer.revoke({ id: active.connection.id });
      const afterRevoke = await reader.list();
      expect(afterRevoke.some(({ id }) => id === active.connection.id)).toBe(
        false
      );
    });
    test("connected MCP clients use only current independent permissions", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const codex = await owner.agentAccess.create({
        name: "MCP Codex",
        read: true,
        create: false,
      });
      const claude = await owner.agentAccess.create({
        name: "MCP Claude",
        read: false,
        create: true,
      });
      const server = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch: handleMcpRequest,
      });
      const connect = async (client: Client, credential: string) => {
        await client.connect(
          new StreamableHTTPClientTransport(new URL("/api/mcp", server.url), {
            requestInit: { headers: { Authorization: `Bearer ${credential}` } },
          })
        );
      };
      const reader = new Client({ name: "codex-contract", version: "1" });
      const creator = new Client({ name: "claude-contract", version: "1" });
      const readItem = { name: "read_item", arguments: { id: legacyItemId } };
      const readForbidden = {
        isError: true,
        content: [
          {
            type: "text",
            text: JSON.stringify({
              defined: false,
              code: "FORBIDDEN",
              message: "read permission required",
            }),
          },
        ],
      };
      try {
        await connect(reader, codex.credential);
        await connect(creator, claude.credential);
        const instructions = reader.getInstructions();
        expect(instructions).toContain("only when the user explicitly asks");
        expect(instructions).toContain("open_collection");
        expect(instructions).toContain("match the full returned path");
        expect(instructions).toContain("open the matching Collection by ID");
        expect(instructions).toContain("verification scope");
        expect(instructions).toContain("STALE_REVISION");
        expect(instructions).toContain("Empty search results");
        expect(instructions).toContain("SERVICE_UNAVAILABLE");
        expect(instructions).toContain("not_found");
        expect(instructions).toContain("duplicate Source");
        expect(instructions).toContain("ITEM_LOCKED");
        expect(creator.getInstructions()).toBe(instructions);
        const { tools } = await reader.listTools();
        const names = tools.map(({ name }) => name);
        expect(names).toContain("test_create");
        expect(names).toContain("test_read");
        await checkMcpPermission(reader, "test_read", true);
        const legacy = await reader.callTool(readItem);
        // Agents read file metadata from assets; imageSizes serves web views.
        const { imageSizes, ...shared } = await owner.items.detail({
          id: legacyItemId,
        });
        expect(shared.supersededBy).toEqual([]);
        expect(imageSizes).toBeDefined();
        expect(legacy.structuredContent).toMatchObject(shared);
        expect(legacy.structuredContent).not.toHaveProperty("imageSizes");
        expect(await creator.callTool(readItem)).toMatchObject(readForbidden);
        // The older key provisioner did not check the initialization marker.
        await fixture.db
          .delete(collectionInitialization)
          .where(eq(collectionInitialization.ownerId, fixture.ownerId));
        try {
          const listed = await reader.callTool({
            name: "list_collections",
            arguments: {},
          });
          expect(listed.isError).not.toBe(true);
          expect(JSON.stringify(listed.structuredContent)).toContain(
            '"name":"Design"'
          );
          const missing = await reader.callTool({
            name: "open_collection",
            arguments: { id: crypto.randomUUID() },
          });
          expect(missing).toEqual({
            isError: true,
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  defined: false,
                  code: "NOT_FOUND",
                  message: "Collection not found.",
                }),
              },
            ],
          });
        } finally {
          await fixture.db
            .insert(collectionInitialization)
            .values({ ownerId: fixture.ownerId })
            .onConflictDoNothing();
        }
        await checkMcpPermission(reader, "test_create", false);
        await checkMcpPermission(creator, "test_read", false);
        await checkMcpPermission(creator, "test_create", true);
        await owner.agentAccess.update({
          id: codex.connection.id,
          read: false,
          create: true,
        });
        await checkMcpPermission(reader, "test_read", false);
        expect(await reader.callTool(readItem)).toMatchObject(readForbidden);
        await checkMcpPermission(reader, "test_create", true);
        await checkMcpPermission(creator, "test_create", true);
        await owner.agentAccess.update({
          id: codex.connection.id,
          read: false,
          create: false,
        });
        await checkMcpPermission(reader, "test_read", false);
        await checkMcpPermission(reader, "test_create", false);
        await owner.agentAccess.revoke({ id: codex.connection.id });
        const [revoked] = await Promise.allSettled([reader.callTool(readItem)]);
        expect(revoked).toMatchObject({
          status: "rejected",
          reason: { data: { status: 401 } },
        });
      } finally {
        await reader.close();
        await creator.close();
        await server.stop(true);
      }
    });
    test("MCP reads complete Item detail and follows a Relationship to an Archived Item", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const connection = await owner.agentAccess.create({
        name: "Item detail contract",
        read: true,
        create: false,
      });
      const reference = await owner.items.capture({
        title: "Original keyboard navigation reference",
        content: { kind: "text", text: "The original reference." },
        collectionIds: [],
      });
      const foreignId = crypto.randomUUID();
      await fixture.db.insert(item).values({
        id: foreignId,
        ownerId: fixture.otherId,
        title: "Another owner's Item",
        content: reference.content,
      });
      const paragraph = "Use the arrow keys to move between entries.";
      const code = "  return nextEntry;\r\n";
      const source = { project: "Navigation", commit: "f00ba4" };
      const notes = "Review this before adopting it.";
      const selected = await owner.items.capture({
        title: "Keyboard navigation implementation",
        itemType: "Reusable Part",
        stance: "preference",
        notes,
        sources: [source],
        content: [
          { kind: "text", text: paragraph },
          { kind: "code", text: code, language: "javascript" },
        ],
        collectionIds: [],
      });
      const { id } = selected;
      const { revision } = await owner.items.update({
        id,
        revision: 0,
        maturity: "reviewed",
        compatibility: "Desktop browsers",
      });
      // Agent contribution is introduced in a later phase.
      await fixture.db
        .update(item)
        .set({
          origin: "agent:Codex",
          agentDescription: "Moves focus without changing selection.",
          agentDescriptionOrigin: "agent:Codex",
        })
        .where(eq(item.id, id));
      const evidence = {
        scope: "Keyboard navigation",
        version: "1",
        conditions: "Desktop Chromium",
        date: "2026-12-09",
        notes: "Verified the arrow keys.",
      };
      await owner.items.setValidity({
        id,
        revision,
        validity: "verified",
        evidence,
      });
      const currentEvidence = { ...evidence, version: "2", date: "2026-12-10" };
      await owner.items.setValidity({
        id,
        revision: revision + 1,
        validity: "verified",
        evidence: currentEvidence,
      });
      const edge = {
        sourceItemId: id,
        targetItemId: reference.id,
        type: "implements",
      } as const;
      await owner.items.addRelationship(edge);
      await owner.items.archive({ id: reference.id });

      const server = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch: handleMcpRequest,
      });
      const client = new Client({ name: "item-detail-contract", version: "1" });
      const read = async (itemId: string) =>
        await client.callTool({ name: "read_item", arguments: { id: itemId } });
      try {
        await client.connect(
          new StreamableHTTPClientTransport(new URL("/api/mcp", server.url), {
            requestInit: {
              headers: { Authorization: `Bearer ${connection.credential}` },
            },
          })
        );
        const { tools } = await client.listTools();
        expect(tools.find(({ name }) => name === "read_item")).toMatchObject({
          annotations: { readOnlyHint: true },
          inputSchema: {
            properties: { id: { type: "string", format: "uuid" } },
            required: ["id"],
          },
        });
        const result = await read(id);
        expect(result.isError).not.toBe(true);
        const ownerDetail = await owner.items.detail({ id });
        expect(ownerDetail.supersededBy).toEqual([]);
        expect(result.structuredContent).toEqual({
          ...ownerDetail,
          assets: [],
          externalLinks: [],
        });
        expect(result.structuredContent).toMatchObject({
          id,
          content: {
            version: 1,
            doc: {
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: paragraph }],
                },
                {
                  type: "codeBlock",
                  attrs: { language: "javascript" },
                  content: [{ type: "text", text: code }],
                },
              ],
            },
          },
          sources: [source],
          notes,
          agentDescription: "Moves focus without changing selection.",
          agentDescriptionOrigin: "agent:Codex",
          origin: "agent:Codex",
          stance: "preference",
          lifecycle: "active",
          maturity: "reviewed",
          validity: "verified",
          compatibility: "Desktop browsers",
          verification: currentEvidence,
          verificationHistory: [evidence],
          relationships: [
            { ...edge, otherItem: { id: reference.id, lifecycle: "archived" } },
          ],
        });
        const archived = await read(edge.targetItemId);
        expect(archived.structuredContent).toMatchObject({
          id: reference.id,
          lifecycle: "archived",
        });
        const mixed = await read(legacyItemId);
        expect(mixed.structuredContent).toMatchObject({
          assets: [
            {
              assetId: legacyImageId,
              kind: "image",
              filename: "legacy.png",
              mediaType: "image/png",
              relativePath: "images/legacy.png",
              size: legacyImageBytes.length,
              downloadPath: `/api/agent/items/${legacyItemId}/assets/${legacyImageId}`,
            },
            {
              assetId: legacyFileId,
              kind: "file",
              filename: "legacy.bin",
              mediaType: "application/octet-stream",
              relativePath: "files/legacy.bin",
              size: legacyFileBytes.length,
              downloadPath: `/api/agent/items/${legacyItemId}/assets/${legacyFileId}`,
            },
          ],
          externalLinks: [
            { kind: "external", url: "https://example.test/legacy#original" },
          ],
        });
        await owner.items.trash({ id: reference.id });
        const afterTrash = await read(id);
        expect(afterTrash.structuredContent).toMatchObject({
          relationships: [],
        });
        const notFound = {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify({
                defined: false,
                code: "NOT_FOUND",
                message: "Item not found.",
              }),
            },
          ],
        } satisfies Awaited<ReturnType<typeof read>>;
        expect(await read(reference.id)).toEqual(notFound);
        expect(await read(foreignId)).toEqual(notFound);
        expect(await read(crypto.randomUUID())).toEqual(notFound);
        const invalid = await read("not-a-uuid");
        expect(invalid.isError).toBe(true);
        const [message] = invalid.content;
        expect(message?.type === "text" && message.text).toContain(
          '"code":"BAD_REQUEST"'
        );
      } finally {
        await client.close();
        await server.stop(true);
      }
    });
    test("MCP returns the exact selected image and offers a download when display is unavailable", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const connection = await owner.agentAccess.create({
        name: "Image inspection",
        read: true,
        create: false,
      });
      const server = serveAgentMedia();
      const client = new Client({ name: "image-contract", version: "1" });
      const arguments_ = { itemId: legacyItemId, assetId: legacyImageId };
      const headers = { Authorization: `Bearer ${connection.credential}` };
      try {
        await client.connect(
          new StreamableHTTPClientTransport(new URL("/api/mcp", server.url), {
            requestInit: { headers },
          })
        );
        const result = await client.callTool({
          name: "inspect_image",
          arguments: arguments_,
        });
        expect(result.isError).not.toBe(true);
        expect(result.structuredContent).toMatchObject({ status: "image" });
        expect(result.content).toEqual([
          expect.objectContaining({ type: "text" }),
          {
            type: "image",
            mimeType: "image/png",
            data: Buffer.from(legacyImageBytes).toString("base64"),
          },
        ]);
        const fallback = await client.callTool({
          name: "inspect_image",
          arguments: { ...arguments_, delivery: "download" },
        });
        expect(fallback.isError).not.toBe(true);
        expect(fallback.structuredContent).toEqual({
          status: "download_required",
          reason: "client_display_unavailable",
          downloadPath: `/api/agent/items/${legacyItemId}/assets/${legacyImageId}`,
        });
        expect(fallback.content).toEqual([
          expect.objectContaining({ type: "text" }),
        ]);
        const address = new URL(
          z
            .object({ downloadPath: z.string() })
            .parse(fallback.structuredContent).downloadPath,
          server.url
        );
        const response = await fetch(address, { headers });
        expect(new Uint8Array(await response.arrayBuffer())).toEqual(
          legacyImageBytes
        );
        await owner.agentAccess.update({
          id: connection.connection.id,
          read: false,
          create: true,
        });
        expect(
          await client.callTool({
            name: "inspect_image",
            arguments: arguments_,
          })
        ).toMatchObject({
          isError: true,
          structuredContent: { status: "forbidden" },
        });
      } finally {
        await client.close();
        await server.stop(true);
      }
    });
    test("an Agent with Read can retrieve the complete Skill entry and selected supporting files", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const connection = await owner.agentAccess.create({
        name: "Read Research Skill",
        read: true,
        create: false,
      });
      const entryPath = "research/SKILL.md";
      const guidePath = "research/references/guide.md";
      const originals = new Map([
        [
          entryPath,
          Buffer.from(
            "\uFEFF---\r\nname: research\r\ndescription: Review claims.\r\n---\r\nRead references/guide.md.  \r\n"
          ),
        ],
        [
          guidePath,
          Buffer.from(
            `${"Reference line.\r\n".repeat(1200)}\r\nLast line.  \r\n`
          ),
        ],
        ["research/examples/example.bin", Buffer.from([0, 255, 13, 10])],
      ]);
      const captured = await owner.items.capture({
        title: "Research Skill",
        itemType: "Reusable Part",
        content: [...originals].map(([relativePath, bytes]) => ({
          kind: "file" as const,
          relativePath,
          file: new File(
            [Uint8Array.from(bytes)],
            path.posix.basename(relativePath)
          ),
        })),
        collectionIds: [],
        sources: [{ project: "Research handbook" }],
      });
      await withAgentClient(connection.credential, async (agent, origin) => {
        const { tools } = await agent.listTools();
        expect(
          tools.find(({ name }) => name === "read_item")?.description
        ).toContain("skill.entryAssetId");
        const read = async () =>
          await agent.callTool({
            name: "read_item",
            arguments: { id: captured.id },
          });
        const result = await read();
        expect(result.isError).not.toBe(true);
        expect(result.structuredContent).toMatchObject({
          itemType: "Reusable Part",
          sources: [{ project: "Research handbook" }],
          skill: { entryPath },
        });
        const manifest = z
          .object({
            skill: z.object({ entryAssetId: z.uuid() }),
            assets: z.array(
              z.object({
                assetId: z.uuid(),
                relativePath: z.string(),
                downloadPath: z.string(),
              })
            ),
          })
          .parse(result.structuredContent);
        const entry = manifest.assets.find(
          ({ assetId }) => assetId === manifest.skill.entryAssetId
        );
        const guide = manifest.assets.find(
          ({ relativePath }) => relativePath === guidePath
        );
        expect(entry?.relativePath).toBe(entryPath);
        if (!(entry && guide)) {
          throw new Error(
            "Expected download paths for the Skill entry and guide"
          );
        }
        const headers = { Authorization: `Bearer ${connection.credential}` };
        await Promise.all(
          [entry, guide].map(async ({ downloadPath, relativePath }) => {
            const expected = originals.get(relativePath);
            if (!expected) {
              throw new Error(`Unexpected Skill file ${relativePath}`);
            }
            const response = await fetch(new URL(downloadPath, origin), {
              headers,
            });
            expect(response.status).toBe(200);
            expect(Buffer.from(await response.arrayBuffer())).toEqual(expected);
          })
        );

        await owner.agentAccess.update({
          id: connection.connection.id,
          read: false,
          create: true,
        });
        expectMcpToolError(await read(), "FORBIDDEN");
        expect(
          await fetch(new URL(entry.downloadPath, origin), { headers })
        ).toHaveProperty("status", 403);
      });
    });
    test("an Agent download path streams the same original as the owner and rechecks access on each request", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const connection = await owner.agentAccess.create({
        name: "Original file download",
        read: true,
        create: false,
      });
      const bytes = Buffer.from(
        "efbbbf636f6e737420746167203d202731273b0d0a",
        "hex"
      );
      const captured = await owner.items.capture({
        title: "Original download test",
        content: {
          kind: "file",
          file: new File([bytes], "sample.ts"),
          relativePath: "src/sample.ts",
        },
        collectionIds: [],
      });
      const [attachment] = assetReferences(captured.content);
      if (!attachment) {
        throw new Error("Expected a captured file");
      }
      const server = serveAgentMedia();
      const headers = { Authorization: `Bearer ${connection.credential}` };
      const client = new Client({ name: "download-contract", version: "1" });
      try {
        await client.connect(
          new StreamableHTTPClientTransport(new URL("/api/mcp", server.url), {
            requestInit: { headers },
          })
        );
        const result = await client.callTool({
          name: "read_item",
          arguments: { id: captured.id },
        });
        const manifest = z
          .object({
            assets: z.tuple([
              z.object({
                downloadPath: z.string(),
                relativePath: z.string(),
              }),
            ]),
          })
          .parse(result.structuredContent);
        expect(manifest.assets[0].relativePath).toBe("src/sample.ts");
        const address = new URL(manifest.assets[0].downloadPath, server.url);
        const webAddress = new URL(
          `/api/assets/${attachment.assetId}`,
          server.url
        );
        const [agent, web] = await Promise.all([
          fetch(address, { headers }),
          fetch(webAddress, { headers: first.headers }),
        ]);
        expect(agent.status).toBe(200);
        expect(agent.headers.get("Cache-Control")).toContain("no-store");
        expect(agent.headers.get("Content-Disposition")).toContain(
          "attachment"
        );
        expect(new Uint8Array(await agent.arrayBuffer())).toEqual(
          new Uint8Array(bytes)
        );
        expect(new Uint8Array(await web.arrayBuffer())).toEqual(
          new Uint8Array(bytes)
        );
        expect(await fetch(webAddress)).toHaveProperty("status", 401);
        expect(await fetch(webAddress, { headers })).toHaveProperty(
          "status",
          401
        );
        expect(await fetch(address, { headers: first.headers })).toHaveProperty(
          "status",
          401
        );
        expect(
          await fetch(address, {
            headers: { ...headers, Origin: "https://untrusted.example.test" },
          })
        ).toHaveProperty("status", 403);
        const wrongItem = new URL(
          `/api/agent/items/${legacyItemId}/assets/${attachment.assetId}`,
          server.url
        );
        expect(await fetch(wrongItem, { headers })).toHaveProperty(
          "status",
          404
        );

        await owner.items.archive({ id: captured.id });
        expect(await fetch(address, { headers })).toHaveProperty("status", 200);
        await owner.items.trash({ id: captured.id });
        expect(await fetch(address, { headers })).toHaveProperty("status", 404);
        await owner.items.restore({ id: captured.id });
        expect(await fetch(address, { headers })).toHaveProperty("status", 200);

        await owner.agentAccess.update({
          id: connection.connection.id,
          read: false,
          create: true,
        });
        expect(await fetch(address, { headers })).toHaveProperty("status", 403);
        await owner.agentAccess.update({
          id: connection.connection.id,
          read: true,
          create: false,
        });
        expect(await fetch(address, { headers })).toHaveProperty("status", 200);

        const current = await owner.items.detail({ id: captured.id });
        await owner.items.update({
          id: captured.id,
          revision: current.revision,
          content: {
            document: {
              version: 1,
              doc: {
                type: "doc",
                content: [
                  {
                    type: "paragraph",
                    content: [
                      { type: "text", text: "Removed the stored file." },
                    ],
                  },
                ],
              },
            },
            files: [],
          },
        });
        expect(await fetch(address, { headers })).toHaveProperty("status", 404);
        const afterEdit = await client.callTool({
          name: "read_item",
          arguments: { id: captured.id },
        });
        expect(afterEdit.structuredContent).toMatchObject({ assets: [] });
        expect(
          await fetch(webAddress, { headers: first.headers })
        ).toHaveProperty("status", 200);
        const edited = await owner.items.detail({ id: captured.id });
        await owner.items.update({
          id: captured.id,
          revision: edited.revision,
          content: { document: captured.content, files: [] },
        });
        expect(await fetch(address, { headers })).toHaveProperty("status", 200);
        await owner.agentAccess.revoke({ id: connection.connection.id });
        expect(await fetch(address, { headers })).toHaveProperty("status", 401);
      } finally {
        await client.close();
        await server.stop(true);
      }
    });
    test("MCP and Agent HTTP distinguish missing originals from temporary storage failure", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const connection = await owner.agentAccess.create({
        name: "Media availability",
        read: true,
        create: false,
      });
      const captured = await owner.items.capture({
        title: "Image availability test",
        content: {
          kind: "image",
          file: new File([legacyImageBytes], "availability.png"),
        },
        collectionIds: [],
      });
      const [image] = assetReferences(captured.content);
      if (!image) {
        throw new Error("Expected a captured image");
      }
      const server = serveAgentMedia();
      const headers = { Authorization: `Bearer ${connection.credential}` };
      const client = new Client({ name: "storage-availability", version: "1" });
      const inspect = async () =>
        await client.callTool({
          name: "inspect_image",
          arguments: { itemId: captured.id, assetId: image.assetId },
        });
      const address = new URL(
        `/api/agent/items/${captured.id}/assets/${image.assetId}`,
        server.url
      );
      const failures = new URL("/__test_fail_get", serverEnv.S3_ENDPOINT);
      failures.searchParams.set("assetId", image.assetId);
      try {
        await client.connect(
          new StreamableHTTPClientTransport(new URL("/api/mcp", server.url), {
            requestInit: { headers },
          })
        );
        await fetch(failures, { method: "PUT" });
        expect(await inspect()).toMatchObject({
          isError: true,
          structuredContent: { status: "temporarily_unavailable" },
        });
        const detail = await client.callTool({
          name: "read_item",
          arguments: { id: captured.id },
        });
        expect(detail.structuredContent).toMatchObject({
          assets: [{ assetId: image.assetId, downloadPath: address.pathname }],
        });
        const unavailable = await fetch(address, { headers });
        expect(unavailable.status).toBe(503);
        expect(await unavailable.text()).toBe(
          "Stored file temporarily unavailable."
        );
        await fetch(failures, { method: "DELETE" });
        const restored = await fetch(address, { headers });
        expect(new Uint8Array(await restored.arrayBuffer())).toEqual(
          legacyImageBytes
        );

        await fixture.storage.delete(image.assetId);
        expect(await inspect()).toMatchObject({
          isError: true,
          structuredContent: { status: "not_found" },
        });
        expect(await fetch(address, { headers })).toHaveProperty("status", 404);
      } finally {
        await fetch(failures, { method: "DELETE" });
        await fixture.storage.write(image.assetId, legacyImageBytes);
        await client.close();
        await server.stop(true);
      }
    });
    test("MCP exposes an original-byte download for oversized and unsupported images", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const connection = await owner.agentAccess.create({
        name: "Image download fallbacks",
        read: true,
        create: false,
      });
      const source = sharp({
        create: { width: 640, height: 640, channels: 3, background: "#9f311a" },
      });
      const [png, avif] = await Promise.all([
        source.clone().png({ compressionLevel: 0 }).toBuffer(),
        source.clone().avif().toBuffer(),
      ]);
      const cases = [
        { bytes: png, name: "oversized.png", reason: "too_large" },
        { bytes: avif, name: "unsupported.avif", reason: "unsupported_format" },
        {
          bytes: Buffer.from("not an image"),
          name: "notes.txt",
          reason: "unsupported_format",
        },
      ];
      const captured = await owner.items.capture({
        title: "Image fallback test",
        content: cases.map(({ bytes, name }) => ({
          kind: name.endsWith(".txt") ? ("file" as const) : ("image" as const),
          file: new File([bytes], name),
        })),
        collectionIds: [],
      });
      const server = serveAgentMedia();
      const headers = { Authorization: `Bearer ${connection.credential}` };
      const client = new Client({ name: "image-fallbacks", version: "1" });
      try {
        await client.connect(
          new StreamableHTTPClientTransport(new URL("/api/mcp", server.url), {
            requestInit: { headers },
          })
        );
        const attachments = assetReferences(captured.content);
        await Promise.all(
          cases.map(async ({ bytes, name, reason }) => {
            const attachment = attachments.find(
              ({ filename }) => filename === name
            );
            if (!attachment) {
              throw new Error(`Expected stored image ${name}`);
            }
            const result = await client.callTool({
              name: "inspect_image",
              arguments: { itemId: captured.id, assetId: attachment.assetId },
            });
            expect(result.isError).not.toBe(true);
            expect(result.content).toEqual([
              expect.objectContaining({ type: "text" }),
            ]);
            expect(result.structuredContent).toMatchObject({
              status: "download_required",
              reason,
            });
            const { downloadPath } = z
              .object({ downloadPath: z.string() })
              .parse(result.structuredContent);
            const response = await fetch(new URL(downloadPath, server.url), {
              headers,
            });
            expect(new Uint8Array(await response.arrayBuffer())).toEqual(
              new Uint8Array(bytes)
            );
          })
        );
      } finally {
        await client.close();
        await server.stop(true);
      }
    });
    test("authenticated MCP search reports a safe temporary error during a search-only database failure", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const connection = await owner.agentAccess.create({
        name: "Search unavailable",
        read: true,
        create: false,
      });
      const server = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch: handleMcpRequest,
      });
      const client = new Client({
        name: "search-outage-contract",
        version: "1",
      });
      const search = async () =>
        await client.callTool({
          name: "search_library",
          arguments: { query: "missing search outage fixture term" },
        });
      const empty = { items: [], collections: [], hasNext: false };
      try {
        await client.connect(
          new StreamableHTTPClientTransport(new URL("/api/mcp", server.url), {
            requestInit: {
              headers: { Authorization: `Bearer ${connection.credential}` },
            },
          })
        );
        const available = await search();
        expect(available.structuredContent).toEqual(empty);
        // Break search in the disposable database while leaving Agent authentication available.
        await fixture.db.execute(
          sql`ALTER FUNCTION library_search_text(text[]) RENAME TO unavailable_library_search_text`
        );
        try {
          expect(await search()).toEqual({
            isError: true,
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  defined: false,
                  code: "SERVICE_UNAVAILABLE",
                  message: "Library temporarily unavailable.",
                }),
              },
            ],
          });
        } finally {
          await fixture.db.execute(
            sql`ALTER FUNCTION unavailable_library_search_text(text[]) RENAME TO library_search_text`
          );
        }
        const recovered = await search();
        expect(recovered.structuredContent).toEqual(empty);
      } finally {
        await client.close();
        await server.stop(true);
      }
    });
    test("MCP reports unavailable key storage instead of rejecting the credential", async () => {
      const { first } = await fixture.sessions();
      const { credential } = await fixture
        .libraryClient(first.headers)
        .agentAccess.create({
          name: "Key storage unavailable",
          read: true,
          create: false,
        });
      const request = new Request(
        new URL("/api/mcp", serverEnv.BETTER_AUTH_URL),
        {
          headers: { Authorization: `Bearer ${credential}` },
        }
      );
      // Break key lookup in the disposable database.
      await fixture.db.execute(
        sql`ALTER TABLE apikey RENAME TO unavailable_apikey`
      );
      try {
        const response = await handleMcpRequest(request);
        expect(response.status).toBe(503);
      } finally {
        await fixture.db.execute(
          sql`ALTER TABLE unavailable_apikey RENAME TO apikey`
        );
      }
    });
    test("MCP and Agent HTTP share a rate limit per connection", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers).agentAccess;
      const limited = await owner.create({
        name: "Application window",
        read: true,
        create: false,
      });
      const separate = await owner.create({
        name: "Separate application window",
        read: true,
        create: false,
      });
      // A stored one-request key window must not apply: only the app limit does.
      await fixture.configured.auth.api.updateApiKey({
        body: {
          configId: agentKeyConfigId,
          keyId: separate.connection.id,
          userId: fixture.ownerId,
          rateLimitMax: 1,
        },
      });
      const server = serveAgentMedia();
      const download = async (credential: string) =>
        await fetch(
          new URL(
            `/api/agent/items/${legacyItemId}/assets/${legacyFileId}`,
            server.url
          ),
          { headers: { Authorization: `Bearer ${credential}` } }
        );
      const read = async (credential: string) => {
        const response = await fetch(new URL("/api/mcp", server.url), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${credential}`,
            Accept: "application/json, text/event-stream",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name: "test_read", arguments: {} },
          }),
        });
        return {
          status: response.status,
          headers: response.headers,
          body: await response.text(),
        };
      };
      try {
        // Exercise only the documented fixed window with a synthetic credential.
        for (let index = 0; index < 60; index += 1) {
          // oxlint-disable-next-line eslint/no-await-in-loop -- Each permitted HTTP request must finish within the same window.
          const response = await read(limited.credential);
          expect(response.status).toBe(200);
          expect(response.body).toContain('"allowed":true');
        }
        const denied = await read(limited.credential);
        expect(denied.status).toBe(429);
        expect(denied.headers.get("Cache-Control")).toBe("no-store");
        const retryAfter = Number(denied.headers.get("Retry-After"));
        expect(retryAfter).toBeGreaterThan(0);
        expect(retryAfter).toBeLessThanOrEqual(60);
        expect(await download(limited.credential)).toHaveProperty(
          "status",
          429
        );
        const separateDownload = await download(separate.credential);
        expect(separateDownload.status).toBe(200);
        expect(new Uint8Array(await separateDownload.arrayBuffer())).toEqual(
          legacyFileBytes
        );
        const unaffected = await read(separate.credential);
        expect(unaffected.status).toBe(200);
        expect(unaffected.body).toContain('"allowed":true');

        const second = await read(separate.credential);
        expect(second.status).toBe(200);

        await owner.revoke({ id: separate.connection.id });
        const revoked = await read(separate.credential);
        expect(revoked.status).toBe(401);
        expect(revoked.headers.get("WWW-Authenticate")).toBe("Bearer");
      } finally {
        await server.stop(true);
      }
    });
    test("revocation denies new requests from a connected client without affecting another connection", async () => {
      const { first, second } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const selected = await owner.agentAccess.create({
        name: "Revoke selected",
        read: true,
        create: true,
      });
      const remaining = await owner.agentAccess.create({
        name: "Revoke survivor",
        read: true,
        create: true,
      });
      const server = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch: handleMcpRequest,
      });
      const connect = async (client: Client, credential: string) => {
        await client.connect(
          new StreamableHTTPClientTransport(new URL("/api/mcp", server.url), {
            requestInit: { headers: { Authorization: `Bearer ${credential}` } },
          })
        );
      };
      const revoked = new Client({ name: "revocation-contract", version: "1" });
      const survivor = new Client({ name: "survivor-contract", version: "1" });
      try {
        await connect(revoked, selected.credential);
        await connect(survivor, remaining.credential);
        await checkMcpPermission(revoked, "test_read", true);
        await checkMcpPermission(revoked, "test_create", true);
        await checkMcpPermission(survivor, "test_read", true);
        await checkMcpPermission(survivor, "test_create", true);

        await owner.agentAccess.revoke({ id: selected.connection.id });
        const connections = await fixture
          .libraryClient(second.headers)
          .agentAccess.list();
        expect(
          connections.find(({ id }) => id === selected.connection.id)
        ).toBeUndefined();
        expect(
          connections.find(({ id }) => id === remaining.connection.id)
        ).toEqual(remaining.connection);

        const unauthorized = {
          status: "rejected",
          reason: { data: { status: 401 } },
        };
        const denied = await Promise.allSettled([
          revoked.callTool({ name: "test_read", arguments: {} }),
          revoked.callTool({ name: "test_create", arguments: {} }),
        ]);
        expect(denied).toMatchObject([unauthorized, unauthorized]);
        await checkMcpPermission(survivor, "test_read", true);
        await checkMcpPermission(survivor, "test_create", true);
        // An already-open permission form can submit stale edits, but it
        // must never restore a revoked credential.
        await safe(
          owner.agentAccess.update({
            id: selected.connection.id,
            read: true,
            create: true,
          })
        );
        const [deniedAfterEdit] = await Promise.allSettled([
          revoked.callTool({ name: "test_read", arguments: {} }),
        ]);
        expect(deniedAfterEdit).toMatchObject(unauthorized);
        const reconnect = new Client({
          name: "revoked-reconnect",
          version: "1",
        });
        try {
          const [deniedReconnect] = await Promise.allSettled([
            connect(reconnect, selected.credential),
          ]);
          expect(deniedReconnect).toMatchObject(unauthorized);
        } finally {
          await reconnect.close();
        }
      } finally {
        await revoked.close();
        await survivor.close();
        await server.stop(true);
      }
    });
    test("owner management requires a real owner session and MCP requires a connection", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const input = { name: "Boundary connection", read: true, create: false };
      const { connection, credential } = await owner.agentAccess.create(input);
      const agentHeaders = new Headers({
        Authorization: `Bearer ${credential}`,
        "x-api-key": credential,
      });
      const agent = fixture.libraryClient(agentHeaders);
      const anonymous = fixture.libraryClient(new Headers());
      const nonOwner = fixture.libraryClient(fixture.otherSession.headers);
      const deniedOrigin = new Headers(first.headers);
      deniedOrigin.set("Origin", "https://untrusted.example.test");
      const crossOrigin = fixture.libraryClient(deniedOrigin);
      const update = { id: connection.id, read: false, create: true };
      const denials = await Promise.all(
        [agent, anonymous, nonOwner].map(
          async (client) =>
            await Promise.all([
              safe(client.agentAccess.list()),
              safe(client.agentAccess.create(input)),
              safe(client.agentAccess.update(update)),
              safe(client.agentAccess.revoke({ id: connection.id })),
            ])
        )
      );
      expect(denials).toMatchObject([
        [
          { error: { code: "UNAUTHORIZED" } },
          { error: { code: "UNAUTHORIZED" } },
          { error: { code: "UNAUTHORIZED" } },
          { error: { code: "UNAUTHORIZED" } },
        ],
        [
          { error: { code: "UNAUTHORIZED" } },
          { error: { code: "UNAUTHORIZED" } },
          { error: { code: "UNAUTHORIZED" } },
          { error: { code: "UNAUTHORIZED" } },
        ],
        [
          { error: { code: "FORBIDDEN" } },
          { error: { code: "FORBIDDEN" } },
          { error: { code: "FORBIDDEN" } },
          { error: { code: "FORBIDDEN" } },
        ],
      ]);
      expect(await safe(crossOrigin.agentAccess.list())).toMatchObject({
        error: { code: "FORBIDDEN" },
      });
      expect(await safe(crossOrigin.agentAccess.create(input))).toMatchObject({
        error: { code: "FORBIDDEN" },
      });
      expect(await safe(crossOrigin.agentAccess.update(update))).toMatchObject({
        error: { code: "FORBIDDEN" },
      });
      expect(
        await safe(crossOrigin.agentAccess.revoke({ id: connection.id }))
      ).toMatchObject({
        error: { code: "FORBIDDEN" },
      });
      const crossSite = new Headers(first.headers);
      crossSite.set("Sec-Fetch-Site", "cross-site");
      expect(
        await safe(
          fixture
            .libraryClient(crossSite)
            .agentAccess.revoke({ id: connection.id })
        )
      ).toMatchObject({
        error: { code: "FORBIDDEN" },
      });
      expect(
        await safe(owner.agentAccess.revoke({ id: crypto.randomUUID() }))
      ).toMatchObject({
        error: { code: "NOT_FOUND" },
      });
      expect(await safe(agent.library.open())).toMatchObject({
        error: { code: "UNAUTHORIZED" },
      });
      expect(
        await fixture.configured.auth.api.getSession({ headers: agentHeaders })
      ).toBeNull();
      const connections = await owner.agentAccess.list();
      expect(connections.find(({ id }) => id === connection.id)).toEqual(
        connection
      );

      const base = serverEnv.BETTER_AUTH_URL;
      for (const [endpoint, method] of [
        ["list", "GET"],
        ["get", "GET"],
        ["create", "POST"],
        ["update", "POST"],
        ["delete", "POST"],
      ] as const) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Public plugin endpoints must all be absent.
        const response = await fixture.configured.auth.handler(
          new Request(new URL(`/api/auth/api-key/${endpoint}`, base), {
            method,
            headers: first.headers,
          })
        );
        expect(response.status).toBe(404);
      }
      const mcpUrl = new URL("/api/mcp", base);
      const responses = await Promise.all([
        handleMcpRequest(new Request(mcpUrl)),
        handleMcpRequest(new Request(mcpUrl, { headers: first.headers })),
        handleMcpRequest(
          new Request(mcpUrl, {
            headers: { Authorization: "Bearer invalid-synthetic-credential" },
          })
        ),
        handleMcpRequest(
          new Request(mcpUrl, {
            headers: {
              Authorization: `Bearer ${credential}`,
              Origin: "https://untrusted.example.test",
            },
          })
        ),
      ]);
      expect(responses.map(({ status }) => status)).toEqual([
        401, 401, 401, 403,
      ]);
    });
    test("migration keeps ordered legacy Content, metadata, memberships and original bytes", async () => {
      const { first } = await fixture.sessions();
      const detail = await fixture
        .libraryClient(first.headers)
        .items.detail({ id: legacyItemId });
      const [text, code, link, image, file] = legacyEntries;
      expect(detail).toMatchObject({
        id: legacyItemId,
        title: "Migrated mixed Item",
        notes: "Legacy notes",
        description: "Legacy description",
        itemType: "Reusable Part",
        origin: "agent:Codex",
        memberships: [expect.objectContaining({ path: "Design" })],
        createdAt: "2026-11-26T12:00:00.000Z",
        updatedAt: "2026-11-27T13:01:00.000Z",
        sources: [
          {
            url: link.url,
            project: "Legacy project",
            metadata: { title: "Legacy source" },
          },
        ],
        content: {
          version: 1,
          doc: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: text.text }],
              },
              {
                type: "codeBlock",
                attrs: {
                  language: code.language,
                  filename: code.filename,
                  usage: code.usage,
                },
                content: [{ type: "text", text: code.text }],
              },
              { type: "linkBlock", attrs: { url: link.url } },
              {
                type: "image",
                attrs: {
                  assetId: image.assetId,
                  filename: image.filename,
                  mediaType: image.mediaType,
                  size: image.size,
                  relativePath: image.relativePath,
                },
              },
              {
                type: "file",
                attrs: {
                  assetId: file.assetId,
                  filename: file.filename,
                  mediaType: file.mediaType,
                  size: file.size,
                  relativePath: file.relativePath,
                },
              },
            ],
          },
        },
      });
      const [record] = await fixture.db
        .select()
        .from(item)
        .where(eq(item.id, legacyItemId));
      expect(record).toMatchObject({
        stance: "preference",
        lifecycle: "archived",
        maturity: "reviewed",
        validity: "verified",
      });
      const references = await fixture.db
        .select()
        .from(itemAsset)
        .where(eq(itemAsset.itemId, legacyItemId));
      expect(references).toHaveLength(2);
      await Promise.all(
        (
          [
            [legacyImageId, legacyImageBytes],
            [legacyFileId, legacyFileBytes],
          ] as const
        ).map(async ([id, bytes]) => {
          expect(references).toContainEqual({
            itemId: legacyItemId,
            assetId: id,
          });
          const response = await downloadAsset(
            fixture.fileRequest(first.headers),
            id
          );
          expect(response.status).toBe(200);
          expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
        })
      );
    });

    test("independent sessions share the Collection hierarchy and guidance", async () => {
      const { libraryClient, otherSession } = fixture;
      const { first, second } = await fixture.sessions();
      const { collections } = libraryClient(first.headers);
      const findCollection = async (client: typeof collections, id: string) => {
        const entries = await client.list();
        return entries.find((entry) => entry.id === id);
      };
      const [initial, simultaneous] = await Promise.all([
        collections.list(),
        libraryClient(second.headers).collections.list(),
      ]);
      expect(simultaneous).toEqual(initial);
      expect(initial.map(({ name }) => name)).toEqual([
        "AI & Workflows",
        "Design",
        "Engineering",
        "Product",
      ]);
      expect(await libraryClient(second.headers).collections.list()).toEqual(
        initial
      );
      const invalidCreate = await Promise.allSettled([
        collections.create({ name: "   ", parentId: null }),
        collections.create({ name: "Personal", parentId: "not-a-uuid" }),
      ]);
      expect(invalidCreate).toMatchObject([
        { status: "rejected", reason: { code: "BAD_REQUEST" } },
        { status: "rejected", reason: { code: "BAD_REQUEST" } },
      ]);
      expect(await collections.list()).toEqual(initial);
      const space = await collections.create({
        name: "  Personal  ",
        parentId: null,
      });
      expect(space.name).toBe("Personal");
      expect(
        await libraryClient(second.headers).collections.list()
      ).toContainEqual(space);
      expect(
        collections.create({ name: "Personal", parentId: null })
      ).rejects.toMatchObject({ code: "CONFLICT" });
      const design = initial.find(({ name }) => name === "Design");
      if (!design) {
        throw new Error("Missing Design Space");
      }
      const child = await collections.create({
        name: "Navigation",
        parentId: space.id,
      });
      const grandchild = await collections.create({
        name: "Breadcrumbs",
        parentId: child.id,
      });
      expect(
        collections.create({ name: "Navigation", parentId: space.id })
      ).rejects.toMatchObject({ code: "CONFLICT" });
      const otherChild = await collections.create({
        name: "Navigation",
        parentId: design.id,
      });
      expect(await findCollection(collections, grandchild.id)).toEqual(
        grandchild
      );
      expect(await findCollection(collections, otherChild.id)).toEqual(
        otherChild
      );
      const readGuidance = { id: grandchild.id };
      const empty = await collections.getGuidance(readGuidance);
      expect(empty).toMatchObject({
        noteItems: [],
        purpose: "",
        description: "",
        notes: "",
        revision: 0,
      });
      expect(empty.createdAt).toBeString();
      const guidance = {
        purpose: "Find useful breadcrumb patterns",
        description: "Navigation examples",
        notes: "Prefer keyboard-accessible examples.\nInclude narrow layouts.",
      };
      const saved = await collections.updateGuidance({
        ...readGuidance,
        ...guidance,
        revision: empty.revision,
      });
      expect(saved).toEqual({ ...guidance, revision: 1 });
      expect(
        await libraryClient(second.headers).collections.getGuidance(
          readGuidance
        )
      ).toMatchObject(saved);
      expect(await collections.getGuidance({ id: child.id })).toMatchObject({
        purpose: "",
        description: "",
        notes: "",
        revision: 0,
      });
      const secondCollections = libraryClient(second.headers).collections;
      const [firstWrite, secondWrite] = await Promise.allSettled([
        collections.updateGuidance({
          ...readGuidance,
          ...saved,
          purpose: "First editor",
        }),
        secondCollections.updateGuidance({
          ...readGuidance,
          ...saved,
          purpose: "Second editor",
        }),
      ]);
      expect(
        [firstWrite, secondWrite].filter(
          (result) => result.status === "fulfilled"
        )
      ).toHaveLength(1);
      expect(
        [firstWrite, secondWrite].filter(
          (result) => result.status === "rejected"
        )
      ).toMatchObject([{ status: "rejected", reason: { code: "CONFLICT" } }]);
      const currentGuidance = await collections.getGuidance(readGuidance);
      expect(currentGuidance.revision).toBe(2);
      expect(["First editor", "Second editor"]).toContain(
        currentGuidance.purpose
      );
      expect(await secondCollections.getGuidance(readGuidance)).toEqual(
        currentGuidance
      );
      const updatedGuidance = await secondCollections.updateGuidance({
        ...readGuidance,
        ...currentGuidance,
        purpose: "Find accessible patterns",
        notes: "",
      });
      expect(updatedGuidance).toEqual({
        purpose: "Find accessible patterns",
        description: guidance.description,
        notes: "",
        revision: 3,
      });
      expect(
        collections.updateGuidance({ ...readGuidance, ...saved })
      ).rejects.toMatchObject({ code: "CONFLICT" });
      expect(await collections.getGuidance(readGuidance)).toMatchObject(
        updatedGuidance
      );
      expect(await findCollection(collections, grandchild.id)).toEqual(
        grandchild
      );
      const missingId = crypto.randomUUID();
      expect(collections.getGuidance({ id: missingId })).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
      expect(
        collections.updateGuidance({ id: missingId, ...saved })
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect(
        libraryClient(otherSession.headers).collections.getGuidance(
          readGuidance
        )
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(
        libraryClient(new Headers()).collections.updateGuidance({
          ...readGuidance,
          ...updatedGuidance,
        })
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      const invalidEdits = await Promise.allSettled([
        collections.rename({ id: space.id, name: "   " }),
        collections.move({ id: space.id, parentId: "not-a-uuid" }),
      ]);
      expect(invalidEdits).toMatchObject([
        { status: "rejected", reason: { code: "BAD_REQUEST" } },
        { status: "rejected", reason: { code: "BAD_REQUEST" } },
      ]);
      expect(await findCollection(collections, space.id)).toEqual(space);
      const renamed = await collections.rename({
        id: space.id,
        name: "Personal Library",
      });
      expect(renamed).toEqual({ ...space, name: "Personal Library" });
      expect(await findCollection(collections, child.id)).toEqual(child);
      expect(
        collections.rename({ id: space.id, name: "Design" })
      ).rejects.toMatchObject({ code: "CONFLICT" });
      expect(
        await findCollection(
          libraryClient(second.headers).collections,
          space.id
        )
      ).toEqual(renamed);
      expect(
        collections.move({ id: child.id, parentId: design.id })
      ).rejects.toMatchObject({ code: "CONFLICT" });
      expect(
        collections.move({ id: space.id, parentId: grandchild.id })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(
        collections.move({ id: space.id, parentId: space.id })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(await findCollection(collections, child.id)).toEqual(child);
      expect(
        collections.move({
          id: space.id,
          parentId: design.id,
          name: otherChild.name,
        })
      ).rejects.toMatchObject({ code: "CONFLICT" });
      expect(await findCollection(collections, space.id)).toEqual(renamed);
      const moved = await collections.move({
        id: space.id,
        parentId: design.id,
      });
      expect(moved).toEqual({ ...renamed, parentId: design.id });
      expect(await findCollection(collections, grandchild.id)).toEqual(
        grandchild
      );
      expect(
        await libraryClient(second.headers).collections.list()
      ).toContainEqual(moved);
      expect(await collections.getGuidance(readGuidance)).toMatchObject(
        updatedGuidance
      );
      const concurrentA = await collections.create({
        name: "A",
        parentId: null,
      });
      const concurrentB = await collections.create({
        name: "B",
        parentId: null,
      });
      const oppositeMoves = await Promise.allSettled([
        collections.move({ id: concurrentA.id, parentId: concurrentB.id }),
        collections.move({ id: concurrentB.id, parentId: concurrentA.id }),
      ]);
      expect(
        oppositeMoves.filter(({ status }) => status === "fulfilled")
      ).toHaveLength(1);
      expect(
        oppositeMoves.filter(({ status }) => status === "rejected")
      ).toHaveLength(1);
      expect(await findCollection(collections, child.id)).toEqual(child);
      const renamedDesign = await collections.rename({
        id: design.id,
        name: "Design renamed",
      });
      expect(await collections.list()).toContainEqual(renamedDesign);
      const renamedTree = await collections.list();
      expect(renamedTree.filter(({ name }) => name === "Design")).toHaveLength(
        0
      );
      expect(
        await collections.rename({ id: design.id, name: "Design" })
      ).toEqual(design);
      expect(await collections.move({ id: space.id, parentId: null })).toEqual(
        renamed
      );
      expect(await findCollection(collections, grandchild.id)).toEqual(
        grandchild
      );
      expect(
        libraryClient(otherSession.headers).collections.list()
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(
        libraryClient(new Headers()).collections.list()
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });

    test("Collection package selects only the subtree's packageable Items and matches its counts", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const space = await writer.collections.create({
        name: "Package Space",
        parentId: null,
      });
      const navigation = await writer.collections.create({
        name: "Navigation",
        parentId: space.id,
      });
      const breadcrumbs = await writer.collections.create({
        name: "Breadcrumbs",
        parentId: navigation.id,
      });
      const tabs = await writer.collections.create({
        name: "Tabs",
        parentId: navigation.id,
      });
      const outside = await writer.collections.create({
        name: "Outside",
        parentId: space.id,
      });
      const capture = async (title: string, collectionIds: string[]) =>
        await writer.items.capture({
          title,
          collectionIds,
          content: { kind: "text", text: `${title} content` },
        });
      const shared = await capture("Shared crumb", [
        breadcrumbs.id,
        tabs.id,
        outside.id,
      ]);
      const direct = await capture("Direct note", [navigation.id]);
      const archived = await capture("Archived tab", [tabs.id]);
      await writer.items.archive({ id: archived.id });
      const trashed = await capture("Trashed crumb", [breadcrumbs.id]);
      await writer.items.trash({ id: trashed.id });
      const outsideOnly = await capture("Outside only", [outside.id]);

      const contents = await reader.exports.packageContents({
        id: navigation.id,
      });
      // Newest first, like the Collection page.
      expect(
        contents.items.map(({ id, lifecycle }) => ({ id, lifecycle }))
      ).toEqual([
        { id: archived.id, lifecycle: "archived" },
        { id: direct.id, lifecycle: "active" },
        { id: shared.id, lifecycle: "active" },
      ]);
      expect(contents.memberships).toHaveLength(4);
      for (const membership of [
        { collectionId: navigation.id, itemId: direct.id },
        { collectionId: breadcrumbs.id, itemId: shared.id },
        { collectionId: tabs.id, itemId: shared.id },
        { collectionId: tabs.id, itemId: archived.id },
      ]) {
        expect(contents.memberships).toContainEqual(membership);
      }

      const byDefault = await readPackageManifest(
        await requestPackage(second.headers, navigation.id)
      );
      expect(byDefault.manifest.rootCollectionId).toBe(navigation.id);
      expect(
        byDefault.manifest.collections.find(({ id }) => id === navigation.id)
      ).toMatchObject({ parentId: space.id, readmePath: "README.md" });
      expect(
        new Set(byDefault.manifest.collections.map(({ id }) => id))
      ).toEqual(new Set([navigation.id, breadcrumbs.id, tabs.id]));
      expect(new Set(byDefault.manifest.items.map(({ id }) => id))).toEqual(
        new Set([shared.id, direct.id])
      );
      expect(byDefault.manifest.items).toHaveLength(2);
      const collectionFields = Object.keys(
        byDefault.manifest.collections.find(({ id }) => id === navigation.id) ??
          {}
      );
      const itemFields = Object.keys(
        byDefault.manifest.items.find(({ id }) => id === shared.id) ?? {}
      );
      expect(
        Object.keys(getTableColumns(collection)).filter(
          (key) => !collectionFields.includes(key)
        )
      ).toEqual([
        "ownerId",
        "createdByConnectionId",
        "guidanceRevision",
        // Derived from the exported name and description.
        "searchText",
        "searchVector",
      ]);
      expect(
        Object.keys(getTableColumns(item)).filter(
          (key) => !itemFields.includes(key)
        )
      ).toEqual(["ownerId"]);

      expect(
        byDefault.manifest.items.find(({ id }) => id === shared.id)
      ).toMatchObject({
        markdownPath: "Breadcrumbs/Shared crumb.md",
        packagePaths: ["Breadcrumbs/Shared crumb.md", "Tabs/Shared crumb.md"],
      });
      expect(byDefault.manifest.memberships).toHaveLength(3);
      for (const membership of [
        { collectionId: navigation.id, itemId: direct.id },
        { collectionId: breadcrumbs.id, itemId: shared.id },
        { collectionId: tabs.id, itemId: shared.id },
      ]) {
        expect(byDefault.manifest.memberships).toContainEqual(membership);
      }
      expect(
        byDefault.entryNames.some((name) => name.includes("Outside"))
      ).toBe(false);

      const withArchived = await readPackageManifest(
        await requestPackage(second.headers, navigation.id, "?archived=true")
      );
      expect(withArchived.manifest.items).toHaveLength(contents.items.length);
      expect(
        withArchived.manifest.items.find(({ id }) => id === archived.id)
      ).toMatchObject({ lifecycle: "archived" });
      for (const { manifest } of [byDefault, withArchived]) {
        const ids = manifest.items.map(({ id }) => id);
        expect(ids).not.toContain(trashed.id);
        expect(ids).not.toContain(outsideOnly.id);
        expect(manifest.collections.map(({ id }) => id)).not.toContain(
          outside.id
        );
      }

      // A Space is packaged like any Collection; its root keeps a null parent.
      const spaceContents = await reader.exports.packageContents({
        id: space.id,
      });
      expect(spaceContents.items).toHaveLength(4);
      // The Library export also counts Items in Trash.
      const library = await reader.exports.librarySummary();
      expect(library.spaces.find(({ id }) => id === space.id)).toEqual({
        id: space.id,
        name: "Package Space",
        items: 5,
      });
      const spacePackage = await readPackageManifest(
        await requestPackage(second.headers, space.id)
      );
      expect(spacePackage.manifest.items).toHaveLength(3);
      expect(
        spacePackage.manifest.collections.find(({ id }) => id === space.id)
      ).toMatchObject({ parentId: null, readmePath: "README.md" });
    });

    test("Collection package is private to the owner's own Collections", async () => {
      const { first } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const own = await writer.collections.create({
        name: "Private package",
        parentId: null,
      });
      const foreignId = crypto.randomUUID();
      await fixture.db.insert(collection).values({
        id: foreignId,
        ownerId: fixture.otherId,
        name: "Foreign package",
      });
      const anonymous = await requestPackage(new Headers(), own.id);
      expect(anonymous.status).toBe(401);
      const nonOwner = await requestPackage(
        fixture.otherSession.headers,
        own.id
      );
      expect(nonOwner.status).toBe(401);
      for (const id of [foreignId, crypto.randomUUID(), "not-a-uuid"]) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Sequential requests keep failures readable.
        const response = await requestPackage(first.headers, id);
        expect(response.status).toBe(404);
        expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      }
      expect(
        await safe(writer.exports.packageContents({ id: foreignId }))
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(
        await safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .exports.packageContents({ id: own.id })
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      expect(
        await safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .exports.librarySummary()
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
    });

    test("Library export summary matches the exported manifest", async () => {
      const { first } = await fixture.sessions();
      const summary = await fixture
        .libraryClient(first.headers)
        .exports.librarySummary();
      const zip = await readZipManifest(
        await downloadLibraryExport(
          new Request("http://127.0.0.1/api/export", {
            headers: first.headers,
          })
        )
      );
      const manifest = libraryManifest.parse(zip.manifest);
      const lifecycles = (lifecycle: string) =>
        manifest.items.filter((entry) => entry.lifecycle === lifecycle).length;
      expect(summary.items).toEqual({
        active: lifecycles("active"),
        archived: lifecycles("archived"),
        trashed: lifecycles("trashed"),
      });
      expect(summary.spaces.length + summary.collections).toBe(
        manifest.collections.length
      );
      expect(summary.originalFiles).toBe(manifest.assets.length);
    });

    test("Inbox contains only the owner's Active Items without Memberships", async () => {
      const { db, libraryClient, otherSession, otherId } = fixture;
      const { first, second } = await fixture.sessions();
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Inbox examples"
      );
      const client = libraryClient(first.headers);
      const capture = async (title: string, collectionIds: string[]) =>
        await client.items.capture({
          title,
          collectionIds,
          content: { kind: "text", text: "Inbox fixture" },
        });
      const unfiled = await capture("Unfiled note", []);
      const space = await capture("Space note", [design.id]);
      const nested = await capture("Collection note", [child.id]);
      const multiple = await capture("Multiple Memberships", [
        design.id,
        child.id,
      ]);
      const archived = await capture("Archived without Memberships", []);
      const trashed = await capture("Trashed without Memberships", []);
      await client.items.archive({ id: archived.id });
      await client.items.trash({ id: trashed.id });

      const foreignId = crypto.randomUUID();
      await db.insert(item).values({
        id: foreignId,
        ownerId: otherId,
        title: "Another user's Item",
        content: unfiled.content,
      });
      const reader = libraryClient(second.headers);
      const inbox = await everyPage(reader.items.inbox);
      const detail = await reader.items.detail({ id: unfiled.id });
      expect(inbox.map(({ id }) => id)).not.toContain(foreignId);
      expect(inbox.find(({ id }) => id === unfiled.id)).toMatchObject({
        title: "Unfiled note",
        itemType: null,
        description: null,
        createdAt: detail.createdAt,
        origin: "user",
      });
      for (const excluded of [space, nested, multiple, archived, trashed]) {
        expect(inbox.map(({ id }) => id)).not.toContain(excluded.id);
      }
      expect(detail).toMatchObject({
        id: unfiled.id,
        title: unfiled.title,
        memberships: [],
      });
      expect(
        libraryClient(otherSession.headers).items.inbox({})
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(
        libraryClient(new Headers()).items.inbox({})
      ).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    });

    test("Item lists page through every Item once with counts, filters and order of the whole list", async () => {
      const { db, ownerId } = fixture;
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const suffix = crypto.randomUUID().slice(0, 8);
      const agentName = `Pager ${suffix}`;
      const { child } = await fixture.captureTargets(
        first.headers,
        `Paged path ${suffix}`
      );
      const { content } = await client.items.capture({
        title: `Paged source ${suffix}`,
        content: { kind: "text", text: "Paged" },
        collectionIds: [child.id],
      });
      // Equal timestamps leave only the id to keep pages apart.
      const seed = async (
        name: string,
        values: Partial<typeof item.$inferInsert>
      ) => {
        const at = new Date();
        const rows = Array.from({ length: 30 }, (_, index) => ({
          id: crypto.randomUUID(),
          ownerId,
          title: `${name} ${index} ${suffix}`,
          content,
          createdAt: at,
          updatedAt: at,
          ...values,
        }));
        await db.insert(item).values(rows);
        return new Set(rows.map(({ id }) => id));
      };
      const seeded = {
        inbox: await seed("Agent", { origin: `agent:${agentName}` }),
        archived: await seed("Archived", { lifecycle: "archived" }),
        trashed: await seed("Trashed", {
          lifecycle: "trashed",
          previousLifecycle: "archived",
        }),
      };
      // Every seeded Item appears once, and no page exceeds the page size.
      const walk = async <T extends { id: string }>(
        expected: Set<string>,
        read: Parameters<typeof everyPage<T>>[0]
      ) => {
        const { items } = await read({ page: 0 });
        expect(items).toHaveLength(24);
        const all = await everyPage(read);
        const ids = all.map(({ id }) => id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.filter((id) => expected.has(id))).toHaveLength(30);
        return all;
      };

      const everything = await walk(seeded.inbox, client.items.inbox);
      const inbox = await client.items.inbox({});
      expect(inbox.counts.total).toBe(everything.length);
      expect(inbox.counts.origins).toContainEqual({
        name: agentName,
        count: 30,
      });
      const byAgent = { origin: agentName };
      const oldest = await walk(
        seeded.inbox,
        async (input) => await client.items.inbox({ ...input, ...byAgent })
      );
      expect(oldest).toHaveLength(30);
      const newest = await everyPage(
        async (input) =>
          await client.items.inbox({ ...input, ...byAgent, order: "newest" })
      );
      expect(newest.map(({ id }) => id)).toEqual(
        // oxlint-disable-next-line unicorn/no-array-reverse -- A fresh copy; toReversed needs ES2023 lib.
        oldest.map(({ id }) => id).reverse()
      );
      expect(await client.items.inboxIds(byAgent)).toEqual(
        oldest.map(({ id }) => id)
      );
      expect(
        await client.items.inboxIds({ ...byAgent, order: "newest" })
      ).toEqual(newest.map(({ id }) => id));
      const last = oldest.at(-1);
      const beforeLast = oldest.at(-2);
      if (!last || !beforeLast) {
        throw new Error("Expected paged Items");
      }
      expect(await client.items.inboxEntry({ id: last.id })).toEqual(last);
      expect(
        await client.items.inboxEntry({ id: last.id, origin: "You" })
      ).toBeNull();

      await walk(seeded.inbox, client.items.review.list);
      const review = async (id: string) =>
        await client.items.review.entry({ id, ...byAgent });
      expect(await review(beforeLast.id)).toMatchObject({
        item: { id: beforeLast.id },
        next: { id: last.id, title: last.title },
      });
      // Nothing follows the last Item, so the one before it opens.
      expect(await review(last.id)).toMatchObject({
        next: { id: beforeLast.id },
      });
      // An Item reviewed elsewhere leaves the list between two pages.
      const page = await client.items.review.list(byAgent);
      const [reviewed] = page.items;
      if (!reviewed) {
        throw new Error("Expected a first page");
      }
      await client.items.update({
        id: reviewed.id,
        revision: reviewed.revision,
        maturity: "reviewed",
      });
      const rest = await client.items.review.list({
        ...byAgent,
        after: page.next ?? undefined,
      });
      const afterFirstPage = oldest.slice(24).map(({ id }) => id);
      expect(rest.items.map(({ id }) => id)).toEqual(afterFirstPage);
      // The list goes on even when the Item its last page ended with is gone.
      await db.delete(item).where(eq(item.id, page.next?.id ?? ""));
      const resumed = await client.items.inbox({
        ...byAgent,
        after: page.next ?? undefined,
      });
      expect(resumed.items.map(({ id }) => id)).toEqual(afterFirstPage);

      const archived = await walk(seeded.archived, client.items.archived);
      const archive = await client.items.archived({});
      expect(archive.total).toBe(archived.length);

      const trashed = await walk(seeded.trashed, client.items.trashed);
      await walk(
        seeded.trashed,
        async (input) =>
          await client.items.trashed({ ...input, was: "archived" })
      );
      const { counts } = await client.items.trashed({});
      const sum = (groups: typeof counts.active) =>
        groups.today + groups.week + groups.earlier;
      expect(sum(counts.active) + sum(counts.archived)).toBe(trashed.length);
      expect(counts.archived.today).toBeGreaterThanOrEqual(30);
    });

    test("Relationship targets match Title, type and path of every Item on the server", async () => {
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const suffix = crypto.randomUUID().slice(0, 8);
      const { child } = await fixture.captureTargets(
        first.headers,
        `Hedef ${suffix}`
      );
      const nested = await client.collections.create({
        name: "Nested",
        parentId: child.id,
      });
      const capture = async (
        title: string,
        text = title,
        collectionIds: string[] = []
      ) =>
        await client.items.capture({
          title,
          content: { kind: "text", text },
          collectionIds,
          itemType: "Principle",
        });
      const byTitle = await capture(`HEDEF ${suffix} 100%_İlk`);
      const byPath = await capture("Filed target", "Filed", [nested.id]);
      const byContent = await capture("Content only", `hedef ${suffix}`);
      for (let index = 0; index < 26; index += 1) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Keeps creation order.
        await capture(`Newer ${index} ${suffix}`);
      }
      const search = async (
        query: string,
        input: { itemType?: "Principle" | "Note"; page?: number } = {}
      ) => {
        const result = await client.items.relationshipTargets({
          sourceItemId: byContent.id,
          query,
          ...input,
        });
        return { ...result, ids: result.items.map(({ id }) => id) };
      };
      const unfiltered = await search("");
      expect(unfiltered.ids).toHaveLength(24);
      expect(unfiltered.hasNext).toBe(true);
      expect(unfiltered.ids).not.toContain(byTitle.id);
      // Title first; the later Item is found only by its Collection path.
      const both = await search(`  hedef ${suffix} `);
      expect(both.ids).toEqual([byTitle.id, byPath.id]);
      expect(both.total).toBe(2);
      const acrossPath = await search(`${suffix} / nest`);
      expect(acrossPath.ids).toEqual([byPath.id]);
      const literal = await search(`${suffix} 100%_ilk`);
      expect(literal.ids).toEqual([byTitle.id]);
      const wildcard = await search(`${suffix} 1%k`);
      expect(wildcard.total).toBe(0);
      const typed = await search(suffix, { itemType: "Note" });
      expect(typed.total).toBe(0);
      const byType = await search("princip");
      expect(byType.total).toBeGreaterThanOrEqual(28);
      expect(byType.hasNext).toBe(true);
      const newer = await search(`newer`);
      const rest = await search(`newer`, { page: 1 });
      expect(newer.total).toBeGreaterThanOrEqual(26);
      expect(newer.ids.filter((id) => rest.ids.includes(id))).toEqual([]);
    });

    test("owner pins and unpins Items as top-bar destinations without changing them", async () => {
      const { db, libraryClient, otherSession, otherId } = fixture;
      const { first, second } = await fixture.sessions();
      const { child } = await fixture.captureTargets(
        first.headers,
        "Pinned examples"
      );
      const client = libraryClient(first.headers);
      const reader = libraryClient(second.headers);
      const capture = async (title: string, collectionIds: string[]) =>
        await client.items.capture({
          title,
          collectionIds,
          content: { kind: "text", text: "Pin fixture" },
        });
      const filed = await capture("Pinned filed reference", [child.id]);
      const unfiled = await capture("Pinned Inbox note", []);
      const before = await client.items.detail({ id: filed.id });

      const saved = await client.items.setPinned({
        id: filed.id,
        pinned: true,
      });
      expect(saved).toEqual({ id: filed.id, pinned: true });
      await client.items.setPinned({ id: unfiled.id, pinned: true });
      // Pinning twice is idempotent.
      await client.items.setPinned({ id: unfiled.id, pinned: true });
      const pinned = await reader.items.listPinned();
      expect(pinned).toContainEqual({
        id: filed.id,
        title: "Pinned filed reference",
        itemType: null,
        path: `Design / ${child.name}`,
      });
      expect(pinned).toContainEqual({
        id: unfiled.id,
        title: "Pinned Inbox note",
        itemType: null,
        path: null,
      });
      // Pins keep the order in which their Items were made.
      const order = pinned.map(({ id }) => id);
      expect(order.indexOf(filed.id)).toBeLessThan(order.indexOf(unfiled.id));
      // A pin is navigation state, not an Item change.
      const after = await client.items.detail({ id: filed.id });
      expect(after.revision).toBe(before.revision);
      expect(after.updatedAt).toBe(before.updatedAt);

      // Trashed Items leave the bar and cannot be pinned until restored.
      const pinnedIds = async () => {
        const entries = await reader.items.listPinned();
        return entries.map(({ id }) => id);
      };
      const openIds = async (ids: string[]) => {
        const entries = await reader.items.listOpen({ ids });
        return entries.map(({ id }) => id);
      };
      // Collection ids and unknown ids are left out.
      expect(await openIds([unfiled.id, child.id, filed.id])).toEqual([
        filed.id,
        unfiled.id,
      ]);
      expect(await openIds([])).toEqual([]);
      await client.items.trash({ id: unfiled.id });
      expect(await pinnedIds()).not.toContain(unfiled.id);
      expect(await openIds([unfiled.id])).toEqual([]);
      expect(
        client.items.setPinned({ id: unfiled.id, pinned: false })
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await client.items.restore({ id: unfiled.id });
      expect(await pinnedIds()).toContain(unfiled.id);

      await client.items.setPinned({ id: filed.id, pinned: false });
      await client.items.setPinned({ id: unfiled.id, pinned: false });
      const remaining = await pinnedIds();
      expect(remaining).not.toContain(filed.id);
      expect(remaining).not.toContain(unfiled.id);

      // Another user's Item is neither listed nor pinnable.
      const foreignId = crypto.randomUUID();
      await db.insert(item).values({
        id: foreignId,
        ownerId: otherId,
        title: "Another user's pinned Item",
        content: filed.content,
        pinned: true,
      });
      expect(await pinnedIds()).not.toContain(foreignId);
      expect(await openIds([foreignId])).toEqual([]);
      expect(
        client.items.setPinned({ id: foreignId, pinned: true })
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect(
        libraryClient(otherSession.headers).items.listPinned()
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(
        libraryClient(otherSession.headers).items.listOpen({ ids: [filed.id] })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(
        libraryClient(new Headers()).items.setPinned({
          id: filed.id,
          pinned: true,
        })
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });

    test("adding Memberships preserves one Item across Spaces and removes it from Inbox", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const design = await writer.collections.create({
        name: "Membership Design",
        parentId: null,
      });
      const engineering = await writer.collections.create({
        name: "Membership Engineering",
        parentId: null,
      });
      const a = await writer.collections.create({
        name: "Design references",
        parentId: design.id,
      });
      const b = await writer.collections.create({
        name: "Engineering references",
        parentId: engineering.id,
      });
      const original = await writer.items.capture({
        title: "Shared reference",
        notes: "Keep these notes",
        content: { kind: "text", text: "Original Content" },
        collectionIds: [],
      });
      const before = await everyPage(reader.items.inbox);
      expect(before.map(({ id }) => id)).toContain(original.id);

      await writer.collections.addMembership({
        itemId: original.id,
        collectionId: a.id,
      });
      const after = await everyPage(reader.items.inbox);
      expect(after.map(({ id }) => id)).not.toContain(original.id);
      await writer.collections.addMembership({
        itemId: original.id,
        collectionId: b.id,
      });

      const lists = await Promise.all(
        [a, b].map(
          async (target) => await listCollectionItems(reader, target.id)
        )
      );
      for (const entries of lists) {
        expect(entries.map(({ id, title }) => ({ id, title }))).toEqual([
          { id: original.id, title: original.title },
        ]);
      }
      expect(await listCollectionItems(reader, design.id)).toEqual([]);
      expect(await reader.items.detail({ id: original.id })).toMatchObject({
        id: original.id,
        content: original.content,
        notes: "Keep these notes",
        memberships: [
          { collectionId: a.id, path: "Membership Design / Design references" },
          {
            collectionId: b.id,
            path: "Membership Engineering / Engineering references",
          },
        ],
      });
    });

    test("a typed Relationship links original Items across Spaces and is readable from both ends", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const design = await writer.collections.create({
        name: "Relationship Design",
        parentId: null,
      });
      const engineering = await writer.collections.create({
        name: "Relationship Engineering",
        parentId: null,
      });
      const reference = await writer.items.capture({
        title: "Sidebar reference",
        itemType: "Reference",
        content: { kind: "text", text: "Original reference" },
        collectionIds: [design.id],
      });
      const sidebar = await writer.items.capture({
        title: "Sidebar implementation",
        itemType: "Reusable Part",
        notes: "Keep this note",
        content: { kind: "code", text: "const sidebar = true;" },
        collectionIds: [engineering.id],
      });
      const sourceBefore = await reader.items.detail({ id: sidebar.id });
      const targetBefore = await reader.items.detail({ id: reference.id });
      const edge = {
        sourceItemId: sidebar.id,
        targetItemId: reference.id,
        type: "implements" as const,
      };
      await writer.items.addRelationship(edge);
      const sourceAfter = await reader.items.detail({ id: sidebar.id });
      const targetAfter = await reader.items.detail({ id: reference.id });
      expect(sourceAfter).toEqual({
        ...sourceBefore,
        relationships: [
          {
            ...edge,
            origin: "user",
            otherItem: {
              id: reference.id,
              title: reference.title,
              itemType: "Reference",
              lifecycle: "active",
              location: "Relationship Design",
            },
          },
        ],
      });
      expect(targetAfter).toEqual({
        ...targetBefore,
        relationships: [
          {
            ...edge,
            origin: "user",
            otherItem: {
              id: sidebar.id,
              title: sidebar.title,
              itemType: "Reusable Part",
              lifecycle: "active",
              location: "Relationship Engineering",
            },
          },
        ],
      });
      const designItems = await listCollectionItems(reader, design.id);
      const engineeringItems = await listCollectionItems(
        reader,
        engineering.id
      );
      expect(designItems.map(({ id }) => id)).toEqual([reference.id]);
      expect(engineeringItems.map(({ id }) => id)).toEqual([sidebar.id]);
      await writer.items.trash({ id: reference.id });
      const afterTrash = await reader.items.detail({ id: sidebar.id });
      expect(afterTrash.relationships).toEqual([]);
    });

    test("an Item's successors follow its supersedes Relationships, current ones first", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { ownerId } = fixture;
      const capture = async (title: string) =>
        await owner.items.capture({
          title,
          content: { kind: "text", text: title },
          collectionIds: [],
        });
      const superseded = await capture("Three lives");
      const bystander = await capture("Unrelated decision");
      const next = await capture("B five lives");
      const twins = await Promise.all([
        capture("A same title"),
        capture("A same title"),
      ]);
      const archived = await capture("A archived decision");
      const deprecated = await capture("A deprecated decision");
      const trashed = await capture("A trashed decision");
      const supersede = async (sourceItemId: string, targetItemId: string) => {
        await owner.items.addRelationship({
          sourceItemId,
          targetItemId,
          type: "supersedes",
        });
      };
      for (const { id } of [next, ...twins, archived, deprecated, trashed]) {
        // oxlint-disable-next-line no-await-in-loop -- Each write locks the superseded Item.
        await supersede(id, superseded.id);
      }
      // Mutual supersedes is valid (PRD 6.7); other types are not successors.
      await supersede(superseded.id, next.id);
      await owner.items.addRelationship({
        sourceItemId: bystander.id,
        targetItemId: superseded.id,
        type: "derived from",
      });
      await owner.items.update({
        id: next.id,
        revision: 0,
        scope: "Mobile only",
      });
      await owner.items.archive({ id: archived.id });
      await owner.items.setValidity({
        id: deprecated.id,
        revision: 0,
        validity: "deprecated",
      });
      await owner.items.trash({ id: trashed.id });

      const current = {
        scope: null,
        lifecycle: "active" as const,
        validity: "unspecified" as const,
        origin: "user" as const,
      };
      const [twin, otherTwin] = twins;
      const twinIds =
        twin.id < otherTwin.id
          ? [twin.id, otherTwin.id]
          : [otherTwin.id, twin.id];
      const byNext = {
        ...current,
        id: next.id,
        title: "B five lives",
        scope: "Mobile only",
      };
      const expected = [
        ...twinIds.map((id) => ({ ...current, id, title: "A same title" })),
        byNext,
        {
          ...current,
          id: archived.id,
          title: "A archived decision",
          lifecycle: "archived" as const,
        },
        {
          ...current,
          id: deprecated.id,
          title: "A deprecated decision",
          validity: "deprecated" as const,
        },
      ];
      const read = async (id: string) => await owner.items.detail({ id });
      const page = await read(superseded.id);
      expect(page.supersededBy).toEqual(expected);
      // The notice is derived: no state axis or Revision of the Item changes.
      expect(page).toMatchObject({
        lifecycle: "active",
        maturity: "raw",
        validity: "unspecified",
        revision: 0,
      });
      const mutual = await read(next.id);
      expect(mutual.supersededBy).toEqual([
        { ...current, id: superseded.id, title: "Three lives" },
      ]);
      const unrelated = await read(bystander.id);
      expect(unrelated.supersededBy).toEqual([]);

      const ids = [superseded.id, next.id, bystander.id];
      expect(await listItemSuccessors(ownerId, ids)).toEqual(
        new Map([
          [superseded.id, page.supersededBy],
          [next.id, mutual.supersededBy],
        ])
      );
      expect(await listItemSuccessors("another-owner", ids)).toEqual(new Map());
      expect(await listItemSuccessors(ownerId, [])).toEqual(new Map());

      await owner.items.restore({ id: trashed.id });
      const restored = await read(superseded.id);
      expect(restored.supersededBy.map(({ title }) => title)).toEqual([
        "A same title",
        "A same title",
        "A trashed decision",
        "B five lives",
        "A archived decision",
        "A deprecated decision",
      ]);
      await owner.items.removeRelationship({
        sourceItemId: trashed.id,
        targetItemId: superseded.id,
        type: "supersedes",
      });
      const removed = await read(superseded.id);
      expect(removed.supersededBy).toEqual(expected);
      expect(removed.validity).toBe("unspecified");
    });

    test("an Agent goes from a superseded Item to its successors by the returned IDs", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const token = `agentsuccessor${crypto.randomUUID().replaceAll("-", "")}`;
      const target = await owner.collections.create({
        name: `Agent successors ${token}`,
        parentId: null,
      });
      const capture = async (title: string, collectionIds: string[] = []) =>
        await owner.items.capture({
          title,
          content: { kind: "text", text: `${title} content` },
          collectionIds,
        });
      const oldest = await capture(`${token} three lives`, [target.id]);
      const plain = await capture(`${token} unrelated`, [target.id]);
      const scoped = await capture("A five lives");
      const second = await capture("C seven lives");
      const archived = await capture("D archived lives");
      const trashed = await capture("E trashed lives");
      const relate = async (
        sourceItemId: string,
        type: "supersedes" | "derived from"
      ) => {
        await owner.items.addRelationship({
          sourceItemId,
          targetItemId: oldest.id,
          type,
        });
      };
      await Promise.all(
        [scoped, second, archived, trashed].map(async ({ id }) => {
          await relate(id, "supersedes");
        })
      );
      await relate(plain.id, "derived from");
      // The cut falls inside the emoji, which is dropped rather than split.
      const scope = `${"a".repeat(199)}🎮 and beyond`;
      await owner.items.update({ id: scoped.id, revision: 0, scope });
      await owner.items.archive({ id: archived.id });
      await owner.items.trash({ id: trashed.id });
      const connection = await owner.agentAccess.create({
        name: "Agent successors",
        read: true,
        create: true,
      });

      await withAgentClient(connection.credential, async (agent) => {
        const call = async (name: string, args: Record<string, unknown>) => {
          const result = await agent.callTool({ name, arguments: args });
          expect(result.isError).not.toBe(true);
          return result.structuredContent;
        };
        const created = z.object({ id: z.uuid() }).parse(
          await call("create_item", {
            title: "B six lives",
            content: [{ kind: "text", text: "Six lives." }],
            relationships: [{ type: "supersedes", targetItemId: oldest.id }],
          })
        );
        const byOwner = {
          scope: null,
          lifecycle: "active",
          validity: "unspecified",
          origin: "user",
        };
        const all = [
          {
            ...byOwner,
            id: scoped.id,
            title: "A five lives",
            scope: "a".repeat(199),
          },
          {
            ...byOwner,
            id: created.id,
            title: "B six lives",
            origin: "agent:Agent successors",
          },
          { ...byOwner, id: second.id, title: "C seven lives" },
          {
            ...byOwner,
            id: archived.id,
            title: "D archived lives",
            lifecycle: "archived",
          },
        ];

        const { relationships, validity } = await owner.items.detail({
          id: oldest.id,
        });
        const read = await call("read_item", { id: oldest.id });
        expect(read).toMatchObject({ validity, relationships });
        expect(read).toHaveProperty("supersededBy", all);
        expect(JSON.stringify(read)).not.toContain(trashed.id);

        const summary = z.object({
          items: z.array(
            z.object({
              id: z.uuid(),
              supersededBy: z.array(z.looseObject({ id: z.uuid() })),
              supersededByCount: z.int(),
            })
          ),
        });
        const listings = [
          ["search_library", { query: token }],
          ["open_collection", { id: target.id }],
        ] as const;
        for (const [name, args] of listings) {
          // oxlint-disable-next-line no-await-in-loop -- One client, one call at a time.
          const listed = await call(name, args);
          const { items } = summary.parse(listed);
          expect(
            new Map(items.map(({ id, ...successors }) => [id, successors]))
          ).toEqual(
            new Map([
              [
                oldest.id,
                { supersededBy: all.slice(0, 3), supersededByCount: 4 },
              ],
              [plain.id, { supersededBy: [], supersededByCount: 0 }],
            ])
          );
          expect(JSON.stringify(listed)).not.toContain(trashed.id);
          expect(JSON.stringify(listed)).not.toContain(trashed.title);

          const [next] =
            items.find(({ id }) => id === oldest.id)?.supersededBy ?? [];
          // oxlint-disable-next-line no-await-in-loop -- The ID comes from this listing.
          expect(await call("read_item", { id: next?.id })).toMatchObject({
            id: scoped.id,
            title: "A five lives",
            scope,
            supersededBy: [],
          });
        }

        const { tools } = await agent.listTools();
        for (const name of ["search_library", "open_collection", "read_item"]) {
          const tool = tools.find((entry) => entry.name === name);
          expect(tool?.description).toContain("supersededBy");
          expect(tool?.description).toContain("compare their scope");
          expect(tool?.description).toContain(
            "Reserve user attribution for links recorded by the user."
          );
          expect(tool?.description).toContain(
            "If a conflict affects the outcome, ask the user."
          );
        }
        expect(agent.getInstructions()).toContain(
          "Only user-origin links express the user’s decision"
        );

        await owner.agentAccess.update({
          id: connection.connection.id,
          read: false,
          create: true,
        });
        for (const [name, args] of [
          ...listings,
          ["read_item", { id: oldest.id }],
        ] as const) {
          expectMcpToolError(
            // oxlint-disable-next-line no-await-in-loop -- One client, one call at a time.
            await agent.callTool({ name, arguments: args }),
            "FORBIDDEN"
          );
        }
      });
    });

    test("derives a separate Recipe and preserves the Reference at both Relationship endpoints", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Derived Recipes"
      );
      const reference = await writer.items.capture({
        title: "Original Reference",
        itemType: "Reference",
        content: { kind: "link", url: "http://localhost/derive-reference" },
        notes: "Original notes",
        collectionIds: [design.id],
      });
      const before = await reader.items.detail({ id: reference.id });
      const input = {
        derivedFromItemId: reference.id,
        title: "Separate Recipe",
        itemType: "Recipe" as const,
        content: { kind: "text" as const, text: "New recipe content" },
        collectionIds: [child.id],
      };
      const recipe = await writer.items.capture(input);
      expect(recipe.id).not.toBe(reference.id);
      expect(recipe).toMatchObject({
        title: input.title,
        itemType: "Recipe",
        collectionIds: [child.id],
      });
      const edge = {
        type: "derived from" as const,
        origin: "user" as const,
        sourceItemId: recipe.id,
        targetItemId: reference.id,
      };
      expect(await reader.items.detail({ id: reference.id })).toEqual({
        ...before,
        relationships: [
          {
            ...edge,
            otherItem: {
              id: recipe.id,
              title: input.title,
              itemType: "Recipe",
              lifecycle: "active",
              location: "Design / Derived Recipes",
            },
          },
        ],
      });
      expect(await reader.items.detail({ id: recipe.id })).toMatchObject({
        title: input.title,
        itemType: "Recipe",
        content: recipe.content,
        relationships: [
          {
            ...edge,
            otherItem: {
              id: reference.id,
              title: reference.title,
              itemType: "Reference",
            },
          },
        ],
      });
      const recipes = await listCollectionItems(reader, child.id);
      expect(recipes.map(({ id }) => id)).toEqual([recipe.id]);
    });

    test("derivation rejects inaccessible sources without publishing an Item or retaining staged files", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { child } = await fixture.captureTargets(
        first.headers,
        "Rejected derivations"
      );
      const reference = await writer.items.capture({
        title: "Trashed derivation source",
        itemType: "Reference",
        content: { kind: "text", text: "Original reference" },
        collectionIds: [],
      });
      const foreignId = crypto.randomUUID();
      // The other owner's Item is fixture data.
      await writer.items.trash({ id: reference.id });
      await fixture.db.insert(item).values({
        ownerId: fixture.otherId,
        id: foreignId,
        title: "Private foreign source",
        content: reference.content,
      });
      const before = await reader.items.trashedDetail({ id: reference.id });
      const keysBefore = await fixture.storedKeys();
      const input = {
        derivedFromItemId: reference.id,
        title: "Rejected Recipe",
        itemType: "Recipe" as const,
        content: {
          kind: "file" as const,
          file: new File([fixture.original], "recipe.bin"),
        },
        collectionIds: [child.id],
      };
      const failures = await Promise.all([
        safe(writer.items.capture(input)),
        safe(writer.items.capture({ ...input, derivedFromItemId: foreignId })),
        safe(
          writer.items.capture({
            ...input,
            derivedFromItemId: crypto.randomUUID(),
          })
        ),
        safe(fixture.libraryClient(new Headers()).items.capture(input)),
        safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .items.capture(input)
        ),
      ]);
      expect(failures).toMatchObject([
        { error: { code: "NOT_FOUND" } },
        { error: { code: "NOT_FOUND" } },
        { error: { code: "NOT_FOUND" } },
        { error: { code: "UNAUTHORIZED" } },
        { error: { code: "FORBIDDEN" } },
      ]);
      expect(await listCollectionItems(reader, child.id)).toEqual([]);
      const inbox = await everyPage(reader.items.inbox);
      expect(inbox.some(({ title }) => title === input.title)).toBe(false);
      expect(await reader.items.trashedDetail({ id: reference.id })).toEqual(
        before
      );
      expect(await fixture.storedKeys()).toEqual(keysBefore);
    });

    test("creates one separate Item from a template that was revised while its draft was open", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Created from templates"
      );
      const captured = await writer.items.capture({
        title: "System template",
        itemType: "Reusable Part",
        stance: "rule",
        tags: ["template-only"],
        notes: "Template notes",
        sources: [{ project: "Template project" }],
        content: { kind: "text", text: "{{system}} rules" },
        collectionIds: [design.id],
      });
      const original = await reader.items.detail({ id: captured.id });
      await writer.items.update({
        id: captured.id,
        revision: original.revision,
        title: "Revised system template",
        itemType: "Reference",
        maturity: "reviewed",
        description: "Template description",
        usage: "Template usage",
        scope: "Template scope",
        compatibility: "Template compatibility",
      });
      const before = await reader.items.detail({ id: captured.id });
      // The draft the user sees, longer than an ordinary Capture accepts.
      const document: ContentDocument = {
        version: 1,
        doc: {
          type: "doc",
          content: [
            {
              type: "heading",
              attrs: { level: 2 },
              content: [
                { type: "text", text: "Combat", marks: [{ type: "bold" }] },
                { type: "text", text: " rules" },
              ],
            },
            ...Array.from({ length: 24 }, (_, index) => ({
              type: "paragraph" as const,
              content: [{ type: "text" as const, text: `Rule ${index + 1}` }],
            })),
          ],
        },
      };
      const draft = {
        id: crypto.randomUUID(),
        title: "Combat system",
        itemType: "Note" as const,
        content: { document, files: [] },
        collectionIds: [child.id],
      };
      const input = { ...draft, templateSourceItemId: captured.id };
      // Neither an ordinary Capture nor Derive Item gets the longer limit.
      expect(
        await Promise.all([
          safe(writer.items.capture(draft)),
          safe(
            writer.items.capture({ ...draft, derivedFromItemId: captured.id })
          ),
        ])
      ).toMatchObject([
        { error: { code: "BAD_REQUEST" } },
        { error: { code: "BAD_REQUEST" } },
      ]);
      const submissions = await Promise.all([
        writer.items.capture(input),
        writer.items.capture(input),
      ]);
      expect(submissions.map(({ id }) => id)).toEqual([draft.id, draft.id]);
      const edge = {
        type: "derived from" as const,
        origin: "user" as const,
        sourceItemId: draft.id,
        targetItemId: captured.id,
      };
      const created = await reader.items.detail({ id: draft.id });
      expect(created).toMatchObject({
        title: draft.title,
        itemType: "Note",
        content: document,
        lifecycle: "active",
        maturity: "raw",
        validity: "unspecified",
        stance: "unspecified",
        tags: [],
        sources: [],
        notes: "",
        description: null,
        usage: null,
        scope: null,
        compatibility: null,
        memberships: [{ collectionId: child.id }],
        relationships: [
          { ...edge, otherItem: { id: captured.id, title: before.title } },
        ],
      });
      expect(await reader.items.detail({ id: captured.id })).toEqual({
        ...before,
        relationships: [
          {
            ...edge,
            otherItem: {
              id: draft.id,
              title: draft.title,
              itemType: "Note",
              lifecycle: "active",
              location: "Design / Created from templates",
            },
          },
        ],
      });
      // A retry still finds its Item after the template is gone, while using
      // the template again needs one that is available.
      const again = await writer.items.capture({
        ...input,
        id: crypto.randomUUID(),
      });
      expect(again.id).not.toBe(draft.id);
      await writer.items.trash({ id: captured.id });
      const retried = await writer.items.capture(input);
      expect(retried.id).toBe(draft.id);
      const items = await listCollectionItems(reader, child.id);
      expect(new Set(items.map(({ id }) => id))).toEqual(
        new Set([draft.id, again.id])
      );
      expect(items).toHaveLength(2);
    });

    test("creating from an unavailable template publishes nothing and retains no staged files", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { child } = await fixture.captureTargets(
        first.headers,
        "Rejected templates"
      );
      const capture = async (title: string) =>
        await writer.items.capture({
          title,
          itemType: "Reusable Part",
          content: { kind: "text", text: "{{name}}" },
          collectionIds: [],
        });
      const trashed = await capture("Trashed template");
      const deleted = await capture("Deleted template");
      await writer.items.trash({ id: trashed.id });
      await writer.items.trash({ id: deleted.id });
      await writer.items.deletePermanently({ id: deleted.id, confirmed: true });
      const repeatedUrl = "http://localhost/unavailable-template-source";
      await writer.items.capture({
        title: "Item with an existing Source",
        content: { kind: "link", url: repeatedUrl },
        collectionIds: [],
      });
      const foreignId = crypto.randomUUID();
      // The other owner's template is fixture data.
      await fixture.db.insert(item).values({
        ownerId: fixture.otherId,
        id: foreignId,
        title: "Private foreign template",
        itemType: "Reusable Part",
        content: trashed.content,
      });
      const keysBefore = await fixture.storedKeys();
      const assetId = crypto.randomUUID();
      const file = new File([fixture.original], "draft.bin");
      const input = {
        title: "Rejected template Item",
        content: {
          document: {
            version: 1 as const,
            doc: {
              type: "doc" as const,
              content: [
                {
                  type: "file" as const,
                  attrs: {
                    assetId,
                    filename: file.name,
                    size: file.size,
                    mediaType: "application/octet-stream",
                  },
                },
              ],
            },
          },
          files: [{ assetId, file }],
        },
        collectionIds: [child.id],
        sources: [{ url: repeatedUrl }],
      };
      const failures = await Promise.all(
        [trashed.id, deleted.id, foreignId, crypto.randomUUID()].map(
          async (templateSourceItemId) =>
            await safe(writer.items.capture({ ...input, templateSourceItemId }))
        )
      );
      for (const failure of failures) {
        expect(failure).toMatchObject({
          error: {
            code: "NOT_FOUND",
            message: "This template is no longer available.",
          },
        });
      }
      expect(await listCollectionItems(reader, child.id)).toEqual([]);
      const inbox = await everyPage(reader.items.inbox);
      expect(inbox.some(({ title }) => title === input.title)).toBe(false);
      expect(await fixture.storedKeys()).toEqual(keysBefore);
    });

    test("creates an Item from a mixed template that shares its original files", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const png = new Uint8Array(
        await sharp({
          create: { width: 32, height: 24, channels: 3, background: "#346598" },
        })
          .png()
          .toBuffer()
      );
      const templateUrl = "http://localhost/template-reference";
      const template = await writer.items.capture({
        title: "Mixed system template",
        itemType: "Reusable Part",
        content: [
          { kind: "text", text: "{{system}} rules" },
          { kind: "code", text: "run {{system}}", filename: "run.sh" },
          { kind: "link", url: templateUrl },
          {
            kind: "image",
            file: new File([png], "board.png"),
            relativePath: "art/board.png",
          },
          {
            kind: "file",
            file: new File([fixture.original], "rules.bin"),
            relativePath: "docs/rules.bin",
          },
        ],
        collectionIds: [],
      });
      const [image, file] = assetReferences(template.content);
      if (!image || !file) {
        throw new Error("Expected two attachments");
      }
      const opened = await reader.items.detail({ id: template.id });
      await writer.items.saveRegionComment({
        itemId: template.id,
        assetId: image.assetId,
        revision: opened.revision,
        region: { x: 0.125, y: 0.25, width: 0.375, height: 0.25 },
        text: "Only on the template",
      });
      // The template loses its file, code and link while the draft is open.
      await writer.items.update({
        id: template.id,
        revision: opened.revision + 1,
        content: {
          document: {
            version: 1,
            doc: { type: "doc", content: [{ type: "image", attrs: image }] },
          },
          files: [],
        },
      });
      const before = await reader.items.detail({ id: template.id });
      expect(before.regionComments).toHaveLength(1);

      const [, ...inherited] = opened.content.doc.content;
      const upload = {
        assetId: crypto.randomUUID(),
        file: new File(["added"], "added.txt"),
      };
      const documentWith = (url: string): ContentDocument => ({
        version: 1,
        doc: {
          type: "doc",
          content: [
            { type: "linkBlock", attrs: { url } },
            {
              type: "paragraph",
              content: [{ type: "text", text: "Combat rules" }],
            },
            // Submitted file metadata is replaced with the stored values.
            ...inherited.map((node) =>
              node.type === "file"
                ? {
                    type: "image" as const,
                    attrs: {
                      ...node.attrs,
                      filename: "renamed.png",
                      mediaType: "image/png",
                      size: 0,
                      alt: "Rules",
                    },
                  }
                : node
            ),
            {
              type: "file",
              attrs: {
                assetId: upload.assetId,
                filename: "added.txt",
                mediaType: "text/plain",
                size: 5,
              },
            },
          ],
        },
      });
      const request = (url: string) => ({
        id: crypto.randomUUID(),
        title: "Combat system",
        itemType: "Note" as const,
        templateSourceItemId: template.id,
        // The added link comes first, so the template's link is the second.
        inheritedLinkIndexes: [1],
        content: { document: documentWith(url), files: [upload] },
        collectionIds: [],
      });
      const keysBefore = await fixture.storedKeys();
      // A link the user adds is checked even when it repeats an inherited one.
      expect(
        await safe(writer.items.capture(request(templateUrl)))
      ).toMatchObject({
        error: { code: "CONFLICT", data: { matches: [{ id: template.id }] } },
      });
      expect(await fixture.storedKeys()).toEqual(keysBefore);

      const addedUrl = "http://localhost/added-reference";
      const input = request(addedUrl);
      const created = await writer.items.capture(input);
      expect(created.sources.map(({ url }) => url)).toEqual([addedUrl]);
      const added = assetReferences(created.content).at(-1);
      if (!added) {
        throw new Error("Expected the added attachment");
      }
      // Only the new file is written to storage.
      expect(await fixture.storedKeys()).toEqual(
        new Set([...keysBefore, added.assetId])
      );
      const detail = await reader.items.detail({ id: created.id });
      expect(detail.content.doc.content).toEqual([
        { type: "linkBlock", attrs: { url: addedUrl } },
        {
          type: "paragraph",
          content: [{ type: "text", text: "Combat rules" }],
        },
        ...inherited.map((node) =>
          node.type === "file"
            ? { ...node, attrs: { ...node.attrs, alt: "Rules" } }
            : node
        ),
        { type: "file", attrs: added },
      ]);
      expect(detail.sources.map(({ url }) => url)).toEqual([addedUrl]);
      expect(detail.regionComments).toEqual([]);
      expect(detail.relationships).toMatchObject([
        { type: "derived from", targetItemId: template.id },
      ]);
      const unchanged = await reader.items.detail({ id: template.id });
      expect(unchanged).toMatchObject({
        revision: before.revision,
        content: before.content,
        regionComments: before.regionComments,
      });

      // Without inherited positions every link is an ordinary Source.
      const ordinary = await writer.items.capture({
        ...input,
        id: crypto.randomUUID(),
        inheritedLinkIndexes: undefined,
        allowDuplicate: true,
      });
      expect(ordinary.sources.map(({ url }) => url)).toEqual([
        addedUrl,
        templateUrl,
      ]);

      const expectOriginals = async () => {
        const originals = await Promise.all(
          [image, file].map(async ({ assetId }) => {
            const response = await downloadAsset(
              fixture.fileRequest(second.headers),
              assetId
            );
            expect(response.status).toBe(200);
            return new Uint8Array(await response.arrayBuffer());
          })
        );
        expect(originals).toEqual([png, fixture.original]);
      };
      const remove = async (id: string) => {
        await writer.items.trash({ id });
        expect(
          await writer.items.deletePermanently({ id, confirmed: true })
        ).toEqual({ pending: 0 });
      };
      await expectOriginals();
      // A new Item goes first, then the template, then the last new Item.
      await remove(ordinary.id);
      await expectOriginals();
      expect(await reader.items.detail({ id: template.id })).toMatchObject({
        content: before.content,
      });
      await remove(template.id);
      await expectOriginals();
      const survivor = await reader.items.detail({ id: created.id });
      expect(survivor.content).toEqual(detail.content);
      // A retry of the same draft no longer needs the template or its files.
      const retried = await writer.items.capture(input);
      expect(retried.id).toBe(created.id);
      await remove(created.id);
      const keysAfter = await fixture.storedKeys();
      for (const { assetId } of [image, file, added]) {
        expect(keysAfter).not.toContain(assetId);
      }
    });

    test("edits a template-derived Item without dropping its existing files", async () => {
      const { first } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const template = await writer.items.capture({
        title: "Template with attachments",
        itemType: "Reusable Part",
        content: [
          { kind: "text", text: "{{system}} rules" },
          ...Array.from({ length: 19 }, (_unused, index) => ({
            kind: "file" as const,
            file: new File(["Rule"], `rule-${index}.txt`),
          })),
        ],
        collectionIds: [],
      });
      const uploads = Array.from({ length: 2 }, (_unused, index) => ({
        assetId: crypto.randomUUID(),
        file: new File(["New rule"], `supplement-${index}.txt`),
      }));
      const created = await writer.items.capture({
        title: "System with attachments",
        itemType: "Note",
        collectionIds: [],
        templateSourceItemId: template.id,
        content: {
          document: {
            version: 1,
            doc: {
              type: "doc",
              content: [
                ...template.content.doc.content,
                ...uploads.map(({ assetId, file }) => ({
                  type: "file" as const,
                  attrs: {
                    assetId,
                    filename: file.name,
                    size: file.size,
                    mediaType: "text/plain",
                  },
                })),
              ],
            },
          },
          files: uploads,
        },
      });
      const updated = await writer.items.update({
        id: created.id,
        revision: 0,
        content: {
          document: {
            version: 1,
            doc: {
              type: "doc",
              content: [
                ...created.content.doc.content,
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "One more rule." }],
                },
              ],
            },
          },
          files: [],
        },
      });
      expect(updated.revision).toBe(1);
      const detail = await writer.items.detail({ id: created.id });
      expect(assetReferences(detail.content)).toHaveLength(21);
      expect(detail.content.doc.content.at(-1)).toEqual({
        type: "paragraph",
        content: [{ type: "text", text: "One more rule." }],
      });
      // Undo brings back removed files without uploading them again.
      const removed = await writer.items.update({
        id: created.id,
        revision: 1,
        content: {
          document: {
            version: 1,
            doc: {
              type: "doc",
              content: detail.content.doc.content.slice(0, 1),
            },
          },
          files: [],
        },
      });
      await writer.items.update({
        id: created.id,
        revision: removed.revision,
        content: { document: detail.content, files: [] },
      });
      const restored = await writer.items.detail({ id: created.id });
      expect(assetReferences(restored.content)).toHaveLength(21);
    });

    test("a template draft cannot reference files outside its own template", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { child } = await fixture.captureTargets(
        first.headers,
        "Rejected template files"
      );
      const captureFile = async (title: string) => {
        const captured = await writer.items.capture({
          title,
          itemType: "Reusable Part",
          content: {
            kind: "file",
            file: new File([fixture.original], `${title}.bin`),
          },
          collectionIds: [],
        });
        const [attachment] = assetReferences(captured.content);
        if (!attachment) {
          throw new Error("Expected attachment");
        }
        return { id: captured.id, attachment };
      };
      const template = await captureFile("Template file");
      const unrelated = await captureFile("Unrelated file");
      // Another owner's file is fixture data, with and without a reference from
      // the template that no owner write could create.
      const foreignId = crypto.randomUUID();
      const linkedForeignId = crypto.randomUUID();
      await fixture.db.insert(asset).values(
        [foreignId, linkedForeignId].map((id) => ({
          id,
          ownerId: fixture.otherId,
          filename: "private.bin",
        }))
      );
      await fixture.db
        .insert(itemAsset)
        .values({ itemId: template.id, assetId: linkedForeignId });
      const keysBefore = await fixture.storedKeys();
      const upload = {
        assetId: crypto.randomUUID(),
        file: new File([fixture.original], "draft.bin"),
      };
      const request = (assetId: string) => ({
        title: "Rejected template file Item",
        content: {
          document: {
            version: 1 as const,
            doc: {
              type: "doc" as const,
              content: [
                template.attachment.assetId,
                assetId,
                upload.assetId,
              ].map((id) => ({
                type: "file" as const,
                attrs: { ...template.attachment, assetId: id },
              })),
            },
          },
          files: [upload],
        },
        collectionIds: [child.id],
      });
      const failures = await Promise.all(
        [
          unrelated.attachment.assetId,
          foreignId,
          linkedForeignId,
          crypto.randomUUID(),
        ].map(
          async (assetId) =>
            await safe(
              writer.items.capture({
                ...request(assetId),
                templateSourceItemId: template.id,
              })
            )
        )
      );
      for (const failure of failures) {
        expect(failure).toMatchObject({
          error: {
            code: "BAD_REQUEST",
            message: "An attachment is no longer available.",
          },
        });
      }
      // Ordinary Capture and Derive Item never accept a stored file.
      const own = request(template.attachment.assetId);
      expect(
        await Promise.all([
          safe(writer.items.capture(own)),
          safe(
            writer.items.capture({ ...own, derivedFromItemId: template.id })
          ),
        ])
      ).toMatchObject([
        { error: { code: "BAD_REQUEST" } },
        { error: { code: "BAD_REQUEST" } },
      ]);
      expect(await listCollectionItems(reader, child.id)).toEqual([]);
      expect(await fixture.storedKeys()).toEqual(keysBefore);
      await fixture.db.delete(asset).where(eq(asset.id, foreignId));
      await fixture.db
        .delete(itemAsset)
        .where(eq(itemAsset.assetId, linkedForeignId));
      await fixture.db.delete(asset).where(eq(asset.id, linkedForeignId));
    });

    test("Relationship targets and writes require owner access and valid distinct Item endpoints", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const capture = async (title: string) =>
        await writer.items.capture({
          title,
          content: { kind: "text", text: title },
          collectionIds: [],
        });
      const source = await capture("Relationship source");
      const target = await capture("Relationship target");
      const trashed = await capture("Trashed Relationship target");
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Relationship locations"
      );
      const located = await writer.items.capture({
        title: "Relationship target",
        content: { kind: "text", text: "Located Reference" },
        collectionIds: [design.id, child.id],
      });
      const foreignId = crypto.randomUUID();
      // Seed lifecycle and a different owner's Item; no public lifecycle
      // or second-owner creation workflow exists in this ticket.
      await writer.items.trash({ id: trashed.id });
      await fixture.db.insert(item).values({
        id: foreignId,
        ownerId: fixture.otherId,
        title: "Other owner's Item",
        content: target.content,
      });
      const edge = {
        sourceItemId: source.id,
        targetItemId: target.id,
        type: "related to" as const,
      };
      const unauthorized = fixture.libraryClient(new Headers());
      const forbidden = fixture.libraryClient(fixture.otherSession.headers);
      const targets = await everyPage(
        async (pageInput) =>
          await reader.items.relationshipTargets({
            ...pageInput,
            sourceItemId: source.id,
          })
      );
      const targetIds = targets.map(({ id }) => id);
      expect(targetIds).toContain(target.id);
      expect(targets.find(({ id }) => id === target.id)).toMatchObject({
        memberships: [],
      });
      expect(targets.find(({ id }) => id === located.id)).toMatchObject({
        memberships: [
          { collectionId: design.id, path: "Design" },
          { collectionId: child.id, path: "Design / Relationship locations" },
        ],
      });
      expect(targetIds).not.toContain(source.id);
      expect(targetIds).not.toContain(trashed.id);
      expect(targetIds).not.toContain(foreignId);
      const failures = await Promise.all([
        safe(unauthorized.items.addRelationship(edge)),
        safe(forbidden.items.addRelationship(edge)),
        safe(
          unauthorized.items.relationshipTargets({ sourceItemId: source.id })
        ),
        safe(forbidden.items.relationshipTargets({ sourceItemId: source.id })),
        safe(
          writer.items.addRelationship({ ...edge, targetItemId: source.id })
        ),
        safe(
          writer.items.addRelationship({
            ...edge,
            targetItemId: crypto.randomUUID(),
          })
        ),
        safe(
          writer.items.addRelationship({ ...edge, targetItemId: foreignId })
        ),
        safe(
          writer.items.addRelationship({ ...edge, sourceItemId: foreignId })
        ),
        safe(
          writer.items.addRelationship({ ...edge, targetItemId: trashed.id })
        ),
      ]);
      expect(failures).toMatchObject([
        { error: { code: "UNAUTHORIZED" } },
        { error: { code: "FORBIDDEN" } },
        { error: { code: "UNAUTHORIZED" } },
        { error: { code: "FORBIDDEN" } },
        { error: { code: "BAD_REQUEST" } },
        { error: { code: "NOT_FOUND" } },
        { error: { code: "NOT_FOUND" } },
        { error: { code: "NOT_FOUND" } },
        { error: { code: "NOT_FOUND" } },
      ]);
      const unchanged = await reader.items.detail({ id: source.id });
      expect(unchanged.relationships).toEqual([]);

      // Repeated requests do not create duplicate edges. Different types
      // between the same Items keep their individual semantics.
      await Promise.all([
        writer.items.addRelationship(edge),
        reader.items.addRelationship(edge),
      ]);
      await writer.items.addRelationship({ ...edge, type: "derived from" });
      await writer.items.addRelationship({ ...edge, type: "implements" });
      await writer.items.addRelationship({ ...edge, type: "alternative to" });
      await writer.items.addRelationship({ ...edge, type: "supersedes" });
      const linked = await reader.items.detail({ id: source.id });
      expect(linked.relationships.map(({ type }) => type)).toEqual([
        "related to",
        "derived from",
        "implements",
        "alternative to",
        "supersedes",
      ]);

      // Removal takes the exact edge, needs the owner and visible endpoints,
      // and, like adding, updates neither Item.
      const removalFailures = await Promise.all([
        safe(unauthorized.items.removeRelationship(edge)),
        safe(forbidden.items.removeRelationship(edge)),
        safe(
          writer.items.removeRelationship({ ...edge, targetItemId: foreignId })
        ),
        safe(
          writer.items.removeRelationship({ ...edge, targetItemId: trashed.id })
        ),
      ]);
      expect(removalFailures).toMatchObject([
        { error: { code: "UNAUTHORIZED" } },
        { error: { code: "FORBIDDEN" } },
        { error: { code: "NOT_FOUND" } },
        { error: { code: "NOT_FOUND" } },
      ]);
      expect(await reader.items.detail({ id: source.id })).toEqual(linked);
      const removals = await Promise.all([
        writer.items.removeRelationship(edge),
        reader.items.removeRelationship(edge),
      ]);
      expect(removals.filter(({ removed }) => removed)).toHaveLength(1);
      expect(await reader.items.detail({ id: source.id })).toEqual({
        ...linked,
        relationships: linked.relationships.filter(
          ({ type }) => type !== "related to"
        ),
      });
    });

    test("the first Collection keeps leading an Item's path", async () => {
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const suffix = crypto.randomUUID();
      const [home, later] = await Promise.all(
        [`Zebra ${suffix}`, `Aardvark ${suffix}`].map(
          async (name) =>
            await client.collections.create({ name, parentId: null })
        )
      );
      if (!home || !later) {
        throw new Error("Expected two Spaces");
      }
      const { id } = await client.items.capture({
        title: `Leading path ${suffix}`,
        content: { kind: "text", text: "Path order" },
        collectionIds: [home.id],
      });
      await client.collections.addMembership({
        itemId: id,
        collectionId: later.id,
      });
      const paths = async () => {
        const { memberships } = await client.items.detail({ id });
        return memberships.map((entry) => entry.path);
      };
      expect(await paths()).toEqual([home.name, later.name]);
      // Undo puts a removed Membership back in its place.
      const { removed, ...membership } =
        await client.collections.removeMembership({
          itemId: id,
          collectionId: home.id,
        });
      expect(removed).toBe(true);
      expect(await paths()).toEqual([later.name]);
      await client.collections.addMembership(membership);
      expect(await paths()).toEqual([home.name, later.name]);
    });

    test("removing a selected Membership preserves Content, files and other Memberships", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Remove Membership"
      );
      const original = await writer.items.capture({
        title: "Keep this Item",
        notes: "Keep the notes",
        content: [
          { kind: "text", text: "Keep the Content" },
          { kind: "file", file: new File([fixture.original], "keep.bin") },
        ],
        collectionIds: [design.id, child.id],
      });
      const neighbor = await writer.items.capture({
        title: "Keep the other Item",
        content: { kind: "text", text: "Unrelated Content" },
        collectionIds: [child.id],
      });
      const before = await reader.items.detail({ id: original.id });
      const selected = { itemId: original.id, collectionId: child.id };
      const removal = await writer.collections.removeMembership(selected);
      expect(removal.addedAt).toBeInstanceOf(Date);
      expect(removal).toMatchObject({ ...selected, removed: true });
      expect(await writer.collections.removeMembership(selected)).toEqual({
        ...selected,
        removed: false,
      });
      const after = await reader.items.detail({ id: original.id });
      expect(after).toEqual({
        ...before,
        updatedAt: after.updatedAt,
        revision: before.revision + 1,
        // Removing a Membership closes Agent edits.
        agentEditLocked: true,
        memberships: [{ collectionId: design.id, path: "Design" }],
      });
      const designItems = await listCollectionItems(reader, design.id);
      const childItems = await listCollectionItems(reader, child.id);
      const inbox = await everyPage(reader.items.inbox);
      expect(designItems.map(({ id }) => id)).toContain(original.id);
      expect(childItems.map(({ id }) => id)).toEqual([neighbor.id]);
      expect(inbox.map(({ id }) => id)).not.toContain(original.id);
      const [attachment] = assetReferences(after.content);
      if (!attachment || !("assetId" in attachment)) {
        throw new Error("Expected retained attachment");
      }
      const response = await downloadAsset(
        fixture.fileRequest(second.headers),
        attachment.assetId
      );
      expect(response.status).toBe(200);
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(
        fixture.original
      );
    });

    test.each(["active", "archived"] as const)(
      "Trash retains the previous %s Lifecycle, Content, Memberships, Relationships and files",
      async (previousLifecycle) => {
        const { first, second } = await fixture.sessions();
        const writer = fixture.libraryClient(first.headers);
        const reader = fixture.libraryClient(second.headers);
        const { design, child } = await fixture.captureTargets(
          first.headers,
          `Trash lifecycle ${previousLifecycle}`
        );
        const related = await writer.items.capture({
          title: "Trash related Item",
          content: { kind: "text", text: "Related Content" },
          collectionIds: [],
        });
        const captured = await writer.items.capture({
          title: `Trash ${previousLifecycle} Item`,
          content: [
            { kind: "text", text: "Retain my Content." },
            { kind: "file", file: new File([fixture.original], "trash.bin") },
          ],
          collectionIds: [design.id, child.id],
          stance: "preference",
        });
        await writer.items.addRelationship({
          sourceItemId: related.id,
          targetItemId: captured.id,
          type: "related to",
        });
        const input = { id: captured.id };
        if (previousLifecycle === "archived") {
          await writer.items.archive(input);
        }
        const before = await reader.items.detail(input);
        expect(await safe(reader.items.trashedDetail(input))).toMatchObject({
          error: { code: "NOT_FOUND" },
        });
        const anonymous = fixture.libraryClient(new Headers());
        const other = fixture.libraryClient(fixture.otherSession.headers);
        expect(await safe(anonymous.items.trash(input))).toMatchObject({
          error: { code: "UNAUTHORIZED" },
        });
        expect(await safe(other.items.trash(input))).toMatchObject({
          error: { code: "FORBIDDEN" },
        });
        expect(
          await safe(writer.items.trash({ id: crypto.randomUUID() }))
        ).toMatchObject({ error: { code: "NOT_FOUND" } });
        const moved = await writer.items.trash(input);
        expect(moved.revision).toBe(before.revision + 1);
        expect(
          await safe(
            writer.items.restore({
              ...input,
              expectedRevision: before.revision,
            })
          )
        ).toMatchObject({ error: { code: "CONFLICT" } });
        expect(await safe(anonymous.items.trashed({}))).toMatchObject({
          error: { code: "UNAUTHORIZED" },
        });
        expect(await safe(other.items.trashedDetail(input))).toMatchObject({
          error: { code: "FORBIDDEN" },
        });
        expect(await safe(reader.items.detail(input))).toMatchObject({
          error: { code: "NOT_FOUND" },
        });
        const trashed = await reader.items.trashedDetail(input);
        expect(trashed).toMatchObject({
          lifecycle: "trashed",
          previousLifecycle,
          content: before.content,
          memberships: before.memberships,
          relationships: before.relationships,
          stance: before.stance,
          maturity: before.maturity,
          validity: before.validity,
        });
        const trashEntries = await everyPage(reader.items.trashed);
        expect(trashEntries.find(({ id }) => id === captured.id)).toMatchObject(
          {
            id: captured.id,
            previousLifecycle,
            movedAt: trashed.updatedAt,
            memberships: before.memberships,
          }
        );
        expect(await safe(writer.items.trash(input))).toMatchObject({
          error: { code: "CONFLICT" },
        });
        expect(await reader.items.trashedDetail(input)).toEqual(trashed);
        expect(
          await safe(
            writer.collections.removeMembership({
              itemId: captured.id,
              collectionId: design.id,
            })
          )
        ).toMatchObject({ error: { code: "NOT_FOUND" } });
        expect(
          await safe(
            writer.collections.addMembership({
              itemId: captured.id,
              collectionId: design.id,
            })
          )
        ).toMatchObject({ error: { code: "NOT_FOUND" } });
        const lists = await Promise.all([
          everyPage(reader.items.inbox),
          everyPage(reader.items.archived),
          listCollectionItems(reader, design.id),
          listCollectionItems(reader, child.id),
        ]);
        expect(
          lists.flatMap((entries) => entries.map(({ id }) => id))
        ).not.toContain(captured.id);
        const relatedDetail = await reader.items.detail({ id: related.id });
        expect(relatedDetail.relationships).toEqual([]);
        const [attachment] = assetReferences(captured.content);
        if (!attachment) {
          throw new Error("Expected retained attachment");
        }
        const response = await downloadAsset(
          fixture.fileRequest(second.headers),
          attachment.assetId
        );
        expect(response.status).toBe(200);
        expect(new Uint8Array(await response.arrayBuffer())).toEqual(
          fixture.original
        );
        await writer.items.trash({ id: related.id });
        const retained = await reader.items.trashedDetail(input);
        expect(retained.relationships).toEqual(
          before.relationships.map((entry) => ({
            ...entry,
            otherItem: { ...entry.otherItem, lifecycle: "trashed" },
          }))
        );
      }
    );

    test("permanent deletion requires a Trashed Item and removes its references", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Permanent deletion"
      );
      const captured = await writer.items.capture({
        title: "Item to delete permanently",
        content: {
          kind: "file",
          file: new File([fixture.original], "delete.bin"),
        },
        collectionIds: [design.id, child.id],
      });
      const related = await writer.items.capture({
        title: "Retained Relationship target",
        content: { kind: "text", text: "Keep this Item" },
        collectionIds: [],
      });
      await writer.items.addRelationship({
        sourceItemId: captured.id,
        targetItemId: related.id,
        type: "related to",
      });
      await writer.items.addRelationship({
        sourceItemId: related.id,
        targetItemId: captured.id,
        type: "related to",
      });
      const input = { id: captured.id, confirmed: true as const };
      expect(await safe(writer.items.deletePermanently(input))).toMatchObject({
        error: { code: "CONFLICT" },
      });
      await writer.items.archive({ id: captured.id });
      expect(await safe(writer.items.deletePermanently(input))).toMatchObject({
        error: { code: "CONFLICT" },
      });
      await writer.items.trash({ id: captured.id });
      await writer.items.trash({ id: related.id });
      const before = await reader.items.trashedDetail({ id: captured.id });
      const anonymous = fixture.libraryClient(new Headers());
      const other = fixture.libraryClient(fixture.otherSession.headers);
      expect(
        await safe(anonymous.items.deletePermanently(input))
      ).toMatchObject({
        error: { code: "UNAUTHORIZED" },
      });
      expect(await safe(other.items.deletePermanently(input))).toMatchObject({
        error: { code: "FORBIDDEN" },
      });
      expect(await reader.items.trashedDetail({ id: captured.id })).toEqual(
        before
      );
      const [attachment] = assetReferences(captured.content);
      if (!attachment) {
        throw new Error("Expected attachment");
      }
      expect(await writer.items.deletePermanently(input)).toEqual({
        pending: 0,
      });
      expect(
        await safe(reader.items.trashedDetail({ id: captured.id }))
      ).toMatchObject({
        error: { code: "NOT_FOUND" },
      });
      const remainingTrash = await everyPage(reader.items.trashed);
      expect(remainingTrash.map(({ id }) => id)).not.toContain(captured.id);
      const relatedDetail = await reader.items.trashedDetail({
        id: related.id,
      });
      expect(relatedDetail.relationships).toEqual([]);
      expect(
        await downloadAsset(
          fixture.fileRequest(second.headers),
          attachment.assetId
        )
      ).toHaveProperty("status", 404);
      expect(await fixture.storedKeys()).not.toContain(attachment.assetId);
      // Referential integrity is checked against real PostgreSQL, including
      // Memberships that are intentionally hidden from normal Trashed lists.
      const [references] = await fixture.db.execute(sql`
        SELECT COUNT(*)::int AS count FROM membership WHERE item_id = ${captured.id}
      `);
      expect(references).toEqual({ count: 0 });
    });

    test("permanent deletion retains files referenced by another Item's current or retained Content", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const captured = await writer.items.capture({
        title: "Item with previously shared files",
        content: [
          {
            kind: "file",
            file: new File([fixture.original], "exclusive-current.bin"),
          },
          {
            kind: "file",
            file: new File([fixture.original], "exclusive-retained.bin"),
          },
          {
            kind: "file",
            file: new File([fixture.original], "shared-current.bin"),
          },
          {
            kind: "file",
            file: new File([fixture.original], "shared-retained.bin"),
          },
        ],
        collectionIds: [],
      });
      const [current, retained, sharedCurrent, sharedRetained] =
        assetReferences(captured.content);
      if (!(current && retained && sharedCurrent && sharedRetained)) {
        throw new Error("Expected four attachments");
      }
      const survivor = await writer.items.capture({
        title: "Item that shares files",
        content: { kind: "text", text: "Survivor" },
        collectionIds: [],
      });
      // Sharing existing assets has no owner write API in this spec. Seed
      // valid shared references, then exercise actual owner edit/retention.
      const documentWith = (names: string[]) => ({
        ...captured.content,
        doc: {
          ...captured.content.doc,
          content: captured.content.doc.content.filter(
            (node) =>
              node.type === "file" && names.includes(node.attrs.filename)
          ),
        },
      });
      await fixture.db
        .update(item)
        .set({
          content: documentWith(["shared-current.bin", "shared-retained.bin"]),
        })
        .where(eq(item.id, survivor.id));
      await fixture.db.insert(itemAsset).values([
        { itemId: survivor.id, assetId: sharedCurrent.assetId },
        { itemId: survivor.id, assetId: sharedRetained.assetId },
      ]);
      const original = await reader.items.detail({ id: captured.id });
      await writer.items.update({
        id: original.id,
        revision: original.revision,
        content: {
          document: documentWith([
            "exclusive-current.bin",
            "shared-current.bin",
          ]),
          files: [],
        },
      });
      const shared = await reader.items.detail({ id: survivor.id });
      await writer.items.update({
        id: shared.id,
        revision: shared.revision,
        content: {
          document: documentWith(["shared-retained.bin"]),
          files: [],
        },
      });
      await writer.items.trash({ id: captured.id });
      const impact = await reader.items.trashedDetail({ id: captured.id });
      expect(impact.keptFiles).toMatchObject([
        {
          assetId: sharedCurrent.assetId,
          filename: "shared-current.bin",
          usedBy: [{ id: survivor.id }],
        },
        {
          assetId: sharedRetained.assetId,
          filename: "shared-retained.bin",
          usedBy: [{ id: survivor.id }],
        },
      ]);
      const before = await reader.items.detail({ id: survivor.id });
      expect(
        await writer.items.deletePermanently({
          id: captured.id,
          confirmed: true,
        })
      ).toEqual({ pending: 0 });
      expect(await reader.items.detail({ id: survivor.id })).toEqual(before);
      const keys = await fixture.storedKeys();
      await Promise.all(
        [current, retained].map(async (attachment) => {
          expect(
            await downloadAsset(
              fixture.fileRequest(second.headers),
              attachment.assetId
            )
          ).toHaveProperty("status", 404);
          expect(keys).not.toContain(attachment.assetId);
        })
      );
      await Promise.all(
        [sharedCurrent, sharedRetained].map(async (attachment) => {
          const response = await downloadAsset(
            fixture.fileRequest(second.headers),
            attachment.assetId
          );
          expect(response.status).toBe(200);
          expect(new Uint8Array(await response.arrayBuffer())).toEqual(
            fixture.original
          );
        })
      );
      // Undo can still reintroduce the shared, retained attachment.
      await writer.items.update({
        id: survivor.id,
        revision: before.revision,
        content: { document: shared.content, files: [] },
      });
      const restored = await reader.items.detail({ id: survivor.id });
      expect(restored.content).toEqual(shared.content);
      await writer.items.trash({ id: survivor.id });
      expect(
        await writer.items.deletePermanently({
          id: survivor.id,
          confirmed: true,
        })
      ).toEqual({ pending: 0 });
      const lastKeys = await fixture.storedKeys();
      for (const attachment of [sharedCurrent, sharedRetained]) {
        expect(lastKeys).not.toContain(attachment.assetId);
      }
    });

    test("concurrent permanent deletions clean up the last shared file reference", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const otherWriter = fixture.libraryClient(second.headers);
      const captured = await writer.items.capture({
        title: "Shared concurrent deletion",
        content: {
          kind: "file",
          file: new File([fixture.original], "concurrent.bin"),
        },
        collectionIds: [],
      });
      const [attachment] = assetReferences(captured.content);
      if (!attachment) {
        throw new Error("Expected attachment");
      }
      const shared = await writer.items.capture({
        title: "Another concurrent deletion",
        content: { kind: "text", text: "Shared" },
        collectionIds: [],
      });
      await fixture.db
        .update(item)
        .set({ content: captured.content })
        .where(eq(item.id, shared.id));
      await fixture.db.insert(itemAsset).values({
        itemId: shared.id,
        assetId: attachment.assetId,
      });
      await writer.items.trash({ id: captured.id });
      await otherWriter.items.trash({ id: shared.id });
      expect(
        await Promise.all([
          writer.items.deletePermanently({ id: captured.id, confirmed: true }),
          otherWriter.items.deletePermanently({
            id: shared.id,
            confirmed: true,
          }),
        ])
      ).toEqual([{ pending: 0 }, { pending: 0 }]);
      expect(await fixture.storedKeys()).not.toContain(attachment.assetId);
      expect(
        await downloadAsset(
          fixture.fileRequest(second.headers),
          attachment.assetId
        )
      ).toHaveProperty("status", 404);
    });

    test("a save starts over when cleanup removes its file record before the upload", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      // Drops the record of the first attempt, as "Retry file cleanup" does
      // between its insertion and the upload.
      await fixture.db.execute(sql`CREATE SEQUENCE test_reservations`);
      await fixture.db.execute(sql`
        CREATE FUNCTION test_drop_reservation() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF nextval('test_reservations') = 1 THEN RETURN NULL; END IF;
          RETURN NEW;
        END $$`);
      await fixture.db.execute(sql`
        CREATE TRIGGER test_drop_reservation BEFORE INSERT ON pending_asset_deletion
        FOR EACH ROW EXECUTE FUNCTION test_drop_reservation()`);
      try {
        const captured = await owner.items.capture({
          title: "Saved during file cleanup",
          content: {
            kind: "file",
            file: new File([fixture.original], "cleanup.bin"),
          },
          collectionIds: [],
        });
        const [attachment] = assetReferences(captured.content);
        expect(await fixture.storedKeys()).toContain(
          attachment?.assetId ?? "missing"
        );
      } finally {
        await fixture.db.execute(
          sql`DROP TRIGGER test_drop_reservation ON pending_asset_deletion`
        );
        await fixture.db.execute(sql`DROP FUNCTION test_drop_reservation()`);
        await fixture.db.execute(sql`DROP SEQUENCE test_reservations`);
      }
      expect(await owner.items.pendingDeletionCleanup()).toEqual({
        pending: 0,
      });
    });

    test("failed storage cleanup remains pending and is retryable after the Item is gone", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const captured = await writer.items.capture({
        title: "Pending storage deletion",
        content: {
          kind: "file",
          file: new File([fixture.original], "retry.bin"),
        },
        collectionIds: [],
      });
      const [attachment] = assetReferences(captured.content);
      if (!attachment) {
        throw new Error("Expected attachment");
      }
      await writer.items.trash({ id: captured.id });
      const failures = new URL("/__test_fail_delete", serverEnv.S3_ENDPOINT);
      failures.searchParams.set("assetId", attachment.assetId);
      await fetch(failures, { method: "PUT" });
      try {
        expect(
          await writer.items.deletePermanently({
            id: captured.id,
            confirmed: true,
          })
        ).toEqual({ pending: 1 });
        expect(
          await safe(reader.items.trashedDetail({ id: captured.id }))
        ).toMatchObject({
          error: { code: "NOT_FOUND" },
        });
        expect(await reader.items.pendingDeletionCleanup()).toEqual({
          pending: 1,
        });
        expect(
          await downloadAsset(
            fixture.fileRequest(second.headers),
            attachment.assetId
          )
        ).toHaveProperty("status", 404);
        expect(await fixture.storedKeys()).toContain(attachment.assetId);
        const anonymous = fixture.libraryClient(new Headers());
        const other = fixture.libraryClient(fixture.otherSession.headers);
        expect(
          await safe(anonymous.items.pendingDeletionCleanup())
        ).toMatchObject({
          error: { code: "UNAUTHORIZED" },
        });
        expect(await safe(other.items.retryDeletionCleanup())).toMatchObject({
          error: { code: "FORBIDDEN" },
        });
        expect(await reader.items.retryDeletionCleanup()).toEqual({
          pending: 1,
        });
      } finally {
        await fetch(failures, { method: "DELETE" });
      }
      expect(await reader.items.retryDeletionCleanup()).toEqual({ pending: 0 });
      expect(await writer.items.pendingDeletionCleanup()).toEqual({
        pending: 0,
      });
      expect(await fixture.storedKeys()).not.toContain(attachment.assetId);
      expect(await writer.items.retryDeletionCleanup()).toEqual({ pending: 0 });
    });
    test.each(["active", "archived"] as const)(
      "Restore returns an Item to its previous %s Lifecycle with only surviving context",
      async (previousLifecycle) => {
        const { first, second } = await fixture.sessions();
        const writer = fixture.libraryClient(first.headers);
        const reader = fixture.libraryClient(second.headers);
        const { design, child } = await fixture.captureTargets(
          first.headers,
          `Restore lifecycle ${previousLifecycle}`
        );
        const captured = await writer.items.capture({
          title: "Restore filed Item",
          content: [
            { kind: "text", text: "Retain Content" },
            { kind: "file", file: new File([fixture.original], "restore.bin") },
          ],
          collectionIds: [design.id, child.id],
          stance: "rule",
        });
        const related = await writer.items.capture({
          title: "Surviving Relationship target",
          content: { kind: "text", text: "Retain Relationship" },
          collectionIds: [],
        });
        const deleted = await writer.items.capture({
          title: "Removed Relationship target",
          content: { kind: "text", text: "Remove Relationship" },
          collectionIds: [],
        });
        await writer.items.addRelationship({
          sourceItemId: related.id,
          targetItemId: captured.id,
          type: "related to",
        });
        await writer.items.addRelationship({
          sourceItemId: captured.id,
          targetItemId: deleted.id,
          type: "related to",
        });
        const unfiled = await writer.items.capture({
          title: "Restore Item after Collection removal",
          content: { kind: "text", text: "Keep unfiled Content" },
          collectionIds: [child.id],
        });
        const input = { id: captured.id };
        const unfiledInput = { id: unfiled.id };
        expect(await safe(writer.items.restore(input))).toMatchObject({
          error: { code: "CONFLICT" },
        });
        if (previousLifecycle === "archived") {
          await writer.items.archive(input);
          await writer.items.archive(unfiledInput);
        }
        const before = await reader.items.detail(input);
        await writer.items.trash(input);
        await writer.items.trash(unfiledInput);
        const impact = await writer.collections.deleteImpact({ id: child.id });
        await writer.collections.delete({ id: child.id, ...impact });
        await writer.items.trash({ id: deleted.id });
        await writer.items.deletePermanently({
          id: deleted.id,
          confirmed: true,
        });
        const trashed = await reader.items.trashedDetail(input);
        expect(
          await safe(fixture.libraryClient(new Headers()).items.restore(input))
        ).toMatchObject({
          error: { code: "UNAUTHORIZED" },
        });
        expect(
          await safe(
            fixture
              .libraryClient(fixture.otherSession.headers)
              .items.restore(input)
          )
        ).toMatchObject({
          error: { code: "FORBIDDEN" },
        });
        expect(
          await safe(writer.items.restore({ id: crypto.randomUUID() }))
        ).toMatchObject({
          error: { code: "NOT_FOUND" },
        });
        expect(await reader.items.trashedDetail(input)).toEqual(trashed);

        await writer.items.restore(input);
        await writer.items.restore(unfiledInput);
        const restored = await reader.items.detail(input);
        expect(restored).toMatchObject({
          lifecycle: previousLifecycle,
          revision: trashed.revision + 1,
          content: before.content,
          memberships: [{ collectionId: design.id, path: "Design" }],
          relationships: before.relationships.filter(
            ({ otherItem }) => otherItem.id === related.id
          ),
          maturity: before.maturity,
          validity: before.validity,
          stance: before.stance,
        });
        expect(await reader.items.detail(unfiledInput)).toMatchObject({
          lifecycle: previousLifecycle,
          memberships: [],
          content: unfiled.content,
        });
        const [inbox, archiveEntries, collectionItems, trashEntries] =
          await Promise.all([
            everyPage(reader.items.inbox),
            everyPage(reader.items.archived),
            listCollectionItems(reader, design.id),
            everyPage(reader.items.trashed),
          ]);
        expect(inbox.some(({ id }) => id === unfiled.id)).toBe(
          previousLifecycle === "active"
        );
        expect(inbox.map(({ id }) => id)).not.toContain(captured.id);
        expect(archiveEntries.some(({ id }) => id === captured.id)).toBe(
          previousLifecycle === "archived"
        );
        expect(archiveEntries.some(({ id }) => id === unfiled.id)).toBe(
          previousLifecycle === "archived"
        );
        expect(collectionItems.some(({ id }) => id === captured.id)).toBe(
          previousLifecycle === "active"
        );
        expect(trashEntries.map(({ id }) => id)).not.toContain(captured.id);
        expect(trashEntries.map(({ id }) => id)).not.toContain(unfiled.id);
        expect(await safe(reader.items.trashedDetail(input))).toMatchObject({
          error: { code: "NOT_FOUND" },
        });
        expect(
          await safe(reader.items.detail({ id: deleted.id }))
        ).toMatchObject({
          error: { code: "NOT_FOUND" },
        });
        const relatedDetail = await reader.items.detail({ id: related.id });
        expect(relatedDetail.relationships).toMatchObject([
          { sourceItemId: related.id, targetItemId: captured.id },
        ]);
        const [attachment] = assetReferences(restored.content);
        if (!attachment) {
          throw new Error("Expected retained attachment");
        }
        const response = await downloadAsset(
          fixture.fileRequest(second.headers),
          attachment.assetId
        );
        expect(response.status).toBe(200);
        expect(new Uint8Array(await response.arrayBuffer())).toEqual(
          fixture.original
        );
        expect(await safe(writer.items.restore(input))).toMatchObject({
          error: { code: "CONFLICT" },
        });
        expect(await reader.items.detail(input)).toEqual(restored);
      }
    );

    test("archiving preserves the Item and removes it from ordinary discovery", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Archive lifecycle"
      );
      const captured = await writer.items.capture({
        title: "Historical guidance",
        content: [
          { kind: "text", text: "Keep the original Content." },
          { kind: "file", file: new File([fixture.original], "archive.bin") },
        ],
        collectionIds: [design.id, child.id],
        stance: "preference",
        tags: ["historical"],
      });
      const related = await writer.items.capture({
        title: "Current guidance",
        content: { kind: "text", text: "Current Content" },
        collectionIds: [],
      });
      await writer.items.addRelationship({
        sourceItemId: related.id,
        targetItemId: captured.id,
        type: "supersedes",
      });
      // Assessment writes are not implemented yet; seed non-default axes.
      await fixture.db
        .update(item)
        .set({ maturity: "reviewed", validity: "verified" })
        .where(eq(item.id, captured.id));
      const before = await reader.items.detail({ id: captured.id });
      expect(before.memberships).toHaveLength(2);
      expect(before.relationships).toHaveLength(1);
      expect(before.lifecycle).toBe("active");
      const initialArchive = await everyPage(reader.items.archived);
      expect(initialArchive.map(({ id }) => id)).not.toContain(captured.id);
      const input = { id: captured.id };
      expect(
        await safe(fixture.libraryClient(new Headers()).items.archive(input))
      ).toMatchObject({ error: { code: "UNAUTHORIZED" } });
      expect(
        await safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .items.archive(input)
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      expect(
        await safe(writer.items.archive({ id: crypto.randomUUID() }))
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      await writer.items.archive(input);
      const archived = await reader.items.detail(input);
      expect(archived).toMatchObject({
        lifecycle: "archived",
        maturity: "reviewed",
        validity: "verified",
        stance: "preference",
        content: before.content,
        memberships: before.memberships,
        relationships: before.relationships,
      });
      const history = await everyPage(reader.items.archived);
      expect(history.find(({ id }) => id === captured.id)?.title).toBe(
        captured.title
      );
      expect(history.map(({ id }) => id)).not.toContain(related.id);
      expect(await safe(writer.items.archive(input))).toMatchObject({
        error: { code: "CONFLICT" },
      });
      expect(await reader.items.detail(input)).toEqual(archived);
      const collectionIds = [design.id, child.id];
      const lists = await Promise.all(
        collectionIds.map(async (id) => await listCollectionItems(reader, id))
      );
      expect(
        lists.flatMap((entries) => entries.map(({ id }) => id))
      ).not.toContain(captured.id);
      await writer.collections.removeMembership({
        itemId: captured.id,
        collectionId: design.id,
      });
      await writer.collections.removeMembership({
        itemId: captured.id,
        collectionId: child.id,
      });
      const inbox = await everyPage(reader.items.inbox);
      expect(inbox.map(({ id }) => id)).not.toContain(captured.id);
      const targets = await everyPage(
        async (pageInput) =>
          await reader.items.relationshipTargets({
            ...pageInput,
            sourceItemId: related.id,
          })
      );
      expect(targets.map(({ id }) => id)).not.toContain(captured.id);
      expect(await reader.items.detail(input)).toMatchObject({
        lifecycle: "archived",
        memberships: [],
        content: before.content,
        relationships: before.relationships,
      });
      const unfiledHistory = await everyPage(reader.items.archived);
      expect(unfiledHistory.map(({ id }) => id)).toContain(captured.id);
      const [attachment] = assetReferences(captured.content);
      if (!attachment) {
        throw new Error("Expected retained attachment");
      }
      const response = await downloadAsset(
        fixture.fileRequest(second.headers),
        attachment.assetId
      );
      expect(response.status).toBe(200);
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(
        fixture.original
      );
    });

    test("unarchiving a filed Item restores ordinary discovery and preserves its context", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Unarchive lifecycle"
      );
      const captured = await writer.items.capture({
        title: "Reusable historical guidance",
        content: [
          { kind: "text", text: "Restore the original Content." },
          { kind: "file", file: new File([fixture.original], "retained.bin") },
        ],
        collectionIds: [design.id, child.id],
        stance: "preference",
        tags: ["historical"],
      });
      const related = await writer.items.capture({
        title: "Unarchive relationship target",
        content: { kind: "text", text: "Related Content" },
        collectionIds: [],
      });
      await writer.items.addRelationship({
        sourceItemId: related.id,
        targetItemId: captured.id,
        type: "related to",
      });
      // Assessment writes are not implemented yet; seed non-default axes.
      await fixture.db
        .update(item)
        .set({ maturity: "reviewed", validity: "verified" })
        .where(eq(item.id, captured.id));
      const input = { id: captured.id };
      await writer.items.archive(input);
      const archived = await reader.items.detail(input);
      await writer.items.unarchive(input);
      expect(await reader.items.detail(input)).toMatchObject({
        id: captured.id,
        lifecycle: "active",
        maturity: "reviewed",
        validity: "verified",
        stance: "preference",
        content: archived.content,
        memberships: archived.memberships,
        relationships: archived.relationships,
      });
      const lists = await Promise.all(
        [design.id, child.id].map(
          async (id) => await listCollectionItems(reader, id)
        )
      );
      for (const entries of lists) {
        expect(entries.map((entry) => entry.id)).toContain(captured.id);
      }
      const inbox = await everyPage(reader.items.inbox);
      expect(inbox.map(({ id }) => id)).not.toContain(captured.id);
      const history = await everyPage(reader.items.archived);
      expect(history.map(({ id }) => id)).not.toContain(captured.id);
      const targets = await everyPage(
        async (pageInput) =>
          await reader.items.relationshipTargets({
            ...pageInput,
            sourceItemId: related.id,
          })
      );
      expect(targets.map(({ id }) => id)).toContain(captured.id);
      const [attachment] = assetReferences(captured.content);
      if (!attachment) {
        throw new Error("Expected retained attachment");
      }
      const response = await downloadAsset(
        fixture.fileRequest(second.headers),
        attachment.assetId
      );
      expect(response.status).toBe(200);
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(
        fixture.original
      );
    });

    test("only the owner can unarchive an Item into Inbox after its last Membership is removed", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { child } = await fixture.captureTargets(
        first.headers,
        "Unarchive into Inbox"
      );
      const captured = await writer.items.capture({
        title: "Unfiled historical Item",
        content: { kind: "text", text: "Keep this Content" },
        collectionIds: [child.id],
      });
      const input = { id: captured.id };
      expect(await safe(writer.items.unarchive(input))).toMatchObject({
        error: { code: "CONFLICT" },
      });
      await writer.items.archive(input);
      await writer.collections.removeMembership({
        itemId: captured.id,
        collectionId: child.id,
      });
      const archived = await reader.items.detail(input);
      expect(archived.memberships).toEqual([]);
      const beforeInbox = await everyPage(reader.items.inbox);
      expect(beforeInbox.map(({ id }) => id)).not.toContain(captured.id);
      expect(
        await safe(fixture.libraryClient(new Headers()).items.unarchive(input))
      ).toMatchObject({ error: { code: "UNAUTHORIZED" } });
      expect(
        await safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .items.unarchive(input)
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      expect(
        await safe(writer.items.unarchive({ id: crypto.randomUUID() }))
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(await reader.items.detail(input)).toEqual(archived);
      await writer.items.unarchive(input);
      const restored = await reader.items.detail(input);
      expect(restored).toMatchObject({
        lifecycle: "active",
        memberships: [],
        content: archived.content,
      });
      const afterInbox = await everyPage(reader.items.inbox);
      expect(afterInbox.map(({ id }) => id)).toContain(captured.id);
      expect(await safe(writer.items.unarchive(input))).toMatchObject({
        error: { code: "CONFLICT" },
      });
      expect(await reader.items.detail(input)).toEqual(restored);
    });

    test("removing the last Membership returns only Active Items to Inbox", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { child } = await fixture.captureTargets(
        first.headers,
        "Last Membership"
      );
      const capture = async (title: string) =>
        await writer.items.capture({
          title,
          content: { kind: "text", text: "Preserved Content" },
          collectionIds: [child.id],
        });
      const active = await capture("Active Item to unfile");
      const archived = await capture("Archived Item to unfile");
      // Lifecycle writes belong to a later ticket.
      await fixture.db
        .update(item)
        .set({ lifecycle: "archived" })
        .where(eq(item.id, archived.id));
      const activeInput = { itemId: active.id, collectionId: child.id };
      await writer.collections.removeMembership(activeInput);
      const detail = await reader.items.detail({ id: active.id });
      await reader.collections.removeMembership(activeInput);
      expect(await reader.items.detail({ id: active.id })).toEqual(detail);
      await writer.collections.removeMembership({
        ...activeInput,
        itemId: archived.id,
      });
      expect(await listCollectionItems(reader, child.id)).toEqual([]);
      const inbox = await everyPage(reader.items.inbox);
      expect(inbox.map(({ id }) => id)).toContain(active.id);
      expect(inbox.map(({ id }) => id)).not.toContain(archived.id);
      expect(detail.memberships).toEqual([]);
      expect(detail.content).toEqual(active.content);
      expect(await reader.items.detail({ id: archived.id })).toMatchObject({
        memberships: [],
        content: archived.content,
      });
    });

    test("Membership removal requires owner access and existing Item and Collection identities", async () => {
      const { first } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const { child } = await fixture.captureTargets(
        first.headers,
        "Protected Membership"
      );
      const original = await writer.items.capture({
        title: "Protected Item",
        content: { kind: "text", text: "Private Content" },
        collectionIds: [child.id],
      });
      const input = { itemId: original.id, collectionId: child.id };
      const before = await writer.items.detail({ id: original.id });
      expect(
        await safe(
          fixture
            .libraryClient(new Headers())
            .collections.removeMembership(input)
        )
      ).toMatchObject({ error: { code: "UNAUTHORIZED" } });
      expect(
        await safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .collections.removeMembership(input)
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      expect(
        await safe(
          writer.collections.removeMembership({
            ...input,
            itemId: crypto.randomUUID(),
          })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(
        await safe(
          writer.collections.removeMembership({
            ...input,
            collectionId: crypto.randomUUID(),
          })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(await writer.items.detail({ id: original.id })).toEqual(before);
    });

    test("Collection deletion previews distinct Items and removes only the confirmed subtree", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Delete subtree"
      );
      const grandchild = await writer.collections.create({
        name: "Nested",
        parentId: child.id,
      });
      const leaf = await writer.collections.create({
        name: "Deep",
        parentId: grandchild.id,
      });
      const shared = await writer.items.capture({
        title: "Shared across deleted Collections",
        content: [
          { kind: "text", text: "Preserved Content" },
          { kind: "file", file: new File([fixture.original], "retained.bin") },
        ],
        collectionIds: [design.id, child.id, grandchild.id],
      });
      const active = await writer.items.capture({
        title: "Active after subtree deletion",
        content: { kind: "text", text: "Keep active" },
        collectionIds: [leaf.id],
      });
      const archived = await writer.items.capture({
        title: "Archived after subtree deletion",
        content: { kind: "text", text: "Keep archived" },
        collectionIds: [child.id],
      });
      // Lifecycle writes belong to a later ticket.
      await fixture.db
        .update(item)
        .set({ lifecycle: "archived" })
        .where(eq(item.id, archived.id));
      const before = await reader.items.detail({ id: shared.id });
      const tree = await reader.collections.list();
      const impact = await writer.collections.deleteImpact({ id: child.id });
      expect(impact).toEqual({
        descendantCount: 2,
        itemCount: 3,
        otherCollections: 1,
        inbox: 1,
        archived: 1,
        trashed: 0,
      });
      expect(await reader.collections.list()).toEqual(tree);
      expect(await reader.items.detail({ id: shared.id })).toEqual(before);

      await writer.collections.delete({ id: child.id, ...impact });
      expect(await reader.collections.list()).toEqual(
        tree.filter(
          ({ id }) => ![child.id, grandchild.id, leaf.id].includes(id)
        )
      );
      const deleted = await Promise.all(
        [child, grandchild, leaf].map(
          async (target) =>
            await safe(reader.collections.listItems({ id: target.id }))
        )
      );
      for (const result of deleted) {
        expect(result).toMatchObject({ error: { code: "NOT_FOUND" } });
      }
      const after = await reader.items.detail({ id: shared.id });
      expect(after).toEqual({
        ...before,
        memberships: [{ collectionId: design.id, path: "Design" }],
      });
      const [attachment] = assetReferences(after.content);
      if (!attachment || !("assetId" in attachment)) {
        throw new Error("Expected retained attachment");
      }
      const response = await downloadAsset(
        fixture.fileRequest(second.headers),
        attachment.assetId
      );
      expect(response.status).toBe(200);
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(
        fixture.original
      );
      const inbox = await everyPage(reader.items.inbox);
      const inboxIds = inbox.map(({ id }) => id);
      expect(inboxIds).toContain(active.id);
      expect(inboxIds).not.toContain(shared.id);
      expect(inboxIds).not.toContain(archived.id);
      expect(await reader.items.detail({ id: active.id })).toMatchObject({
        content: active.content,
        memberships: [],
      });
      expect(await reader.items.detail({ id: archived.id })).toMatchObject({
        content: archived.content,
        memberships: [],
      });
    });

    test("Collection deletion rejects stale impact and requires owner access", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const root = await writer.collections.create({
        name: "Space to delete",
        parentId: null,
      });
      const input = { id: root.id };
      const initial = await writer.collections.deleteImpact(input);
      expect(initial).toEqual({
        descendantCount: 0,
        itemCount: 0,
        otherCollections: 0,
        inbox: 0,
        archived: 0,
        trashed: 0,
      });
      const unauthorized = fixture.libraryClient(new Headers());
      const forbidden = fixture.libraryClient(fixture.otherSession.headers);
      const failures = await Promise.all([
        safe(unauthorized.collections.deleteImpact(input)),
        safe(unauthorized.collections.delete({ ...input, ...initial })),
        safe(forbidden.collections.deleteImpact(input)),
        safe(forbidden.collections.delete({ ...input, ...initial })),
      ]);
      expect(failures).toMatchObject([
        { error: { code: "UNAUTHORIZED" } },
        { error: { code: "UNAUTHORIZED" } },
        { error: { code: "FORBIDDEN" } },
        { error: { code: "FORBIDDEN" } },
      ]);
      const nested = await reader.collections.create({
        name: "Created since preview",
        parentId: root.id,
      });
      expect(
        await safe(writer.collections.delete({ ...input, ...initial }))
      ).toMatchObject({
        error: { code: "CONFLICT" },
      });
      const changed = await writer.collections.deleteImpact(input);
      expect(changed).toEqual({
        descendantCount: 1,
        itemCount: 0,
        otherCollections: 0,
        inbox: 0,
        archived: 0,
        trashed: 0,
      });
      const captured = await reader.items.capture({
        title: "Added since preview",
        content: { kind: "text", text: "Keep me" },
        collectionIds: [nested.id],
      });
      expect(
        await safe(writer.collections.delete({ ...input, ...changed }))
      ).toMatchObject({
        error: { code: "CONFLICT" },
      });
      expect(await listCollectionItems(reader, nested.id)).toMatchObject([
        { id: captured.id },
      ]);
      const latest = await writer.collections.deleteImpact(input);
      expect(latest).toEqual({
        descendantCount: 1,
        itemCount: 1,
        otherCollections: 0,
        inbox: 1,
        archived: 0,
        trashed: 0,
      });
      await writer.collections.delete({ ...input, ...latest });
      const inbox = await everyPage(reader.items.inbox);
      expect(inbox.map(({ id }) => id)).toContain(captured.id);
      expect(await safe(reader.collections.deleteImpact(input))).toMatchObject({
        error: { code: "NOT_FOUND" },
      });
      expect(
        await safe(writer.collections.delete({ ...input, ...latest }))
      ).toMatchObject({
        error: { code: "NOT_FOUND" },
      });
    });

    test("concurrent capture and Collection deletion cannot silently remove an unconfirmed Membership", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { child } = await fixture.captureTargets(
        first.headers,
        "Concurrent Collection deletion"
      );
      const impact = await writer.collections.deleteImpact({ id: child.id });
      const [captured, deleted] = await Promise.all([
        safe(
          reader.items.capture({
            title: "Concurrent capture",
            content: {
              kind: "text",
              text: "Preserve concurrently filed Content",
            },
            collectionIds: [child.id],
          })
        ),
        safe(writer.collections.delete({ id: child.id, ...impact })),
      ]);
      if (captured.data) {
        expect(deleted.error).toMatchObject({ code: "CONFLICT" });
        expect(await listCollectionItems(writer, child.id)).toMatchObject([
          { id: captured.data.id },
        ]);
      } else {
        expect(captured.error).toMatchObject({ code: "NOT_FOUND" });
        expect(deleted.data).toEqual({ id: child.id });
        expect(
          await safe(writer.collections.deleteImpact({ id: child.id }))
        ).toMatchObject({
          error: { code: "NOT_FOUND" },
        });
      }
    });

    test("Collection browse returns bounded pages of direct Active Items, including Deprecated", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const root = await writer.collections.create({
        name: "Browse paging",
        parentId: null,
      });
      const child = await writer.collections.create({
        name: "Nested",
        parentId: root.id,
      });
      const capture = async (title: string, collectionId: string) =>
        await writer.items.capture({
          title,
          itemType: "Recipe",
          content: { kind: "text", text: "Original Content" },
          collectionIds: [collectionId],
        });
      const active = await Promise.all(
        Array.from(
          { length: 24 },
          async (_, index) => await capture(`Browse ${index}`, root.id)
        )
      );
      const deprecated = await capture("Deprecated browse", root.id);
      active.push(deprecated);
      const edited = await writer.items.update({
        id: deprecated.id,
        revision: 0,
        description: "Some context",
      });
      await writer.items.setValidity({
        id: deprecated.id,
        revision: edited.revision,
        validity: "deprecated",
      });
      const archived = await capture("Archived", root.id);
      await writer.items.archive({ id: archived.id });
      const trashed = await capture("Trashed", root.id);
      await writer.items.trash({ id: trashed.id });
      await capture("Nested only", child.id);
      await writer.collections.addMembership({
        itemId: deprecated.id,
        collectionId: child.id,
      });
      const firstPage = await reader.collections.listItems({ id: root.id });
      expect(firstPage.items).toHaveLength(24);
      expect(firstPage.hasNext).toBe(true);
      expect(firstPage.overview).toMatchObject({
        totalItems: 27,
        archivedItems: 1,
        directItems: 25,
        children: [{ id: child.id, itemCount: 2 }],
      });
      expect(
        firstPage.items.find(({ id }) => id === deprecated.id)
      ).toMatchObject({
        id: deprecated.id,
        validity: "deprecated",
        itemType: "Recipe",
        description: "Some context",
      });
      const secondPage = await reader.collections.listItems({
        id: root.id,
        page: 1,
      });
      expect(secondPage.items).toHaveLength(1);
      expect(secondPage.hasNext).toBe(false);
      expect(
        new Set([...firstPage.items, ...secondPage.items].map(({ id }) => id))
      ).toEqual(new Set(active.map(({ id }) => id)));
    });

    test("Default view belongs to each Collection and requires owner access", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const root = await writer.collections.create({
        name: "Browse preferences",
        parentId: null,
      });
      const child = await writer.collections.create({
        name: "Nested",
        parentId: root.id,
      });
      const input = { id: root.id, defaultView: "gallery" as const };
      const readDefaultView = async (id: string) => {
        const { defaultView } = await reader.collections.listItems({ id });
        return defaultView;
      };
      expect(await readDefaultView(root.id)).toBe("list");
      await writer.collections.setDefaultView(input);
      expect(await readDefaultView(root.id)).toBe("gallery");
      expect(await readDefaultView(child.id)).toBe("list");
      expect(
        await safe(
          fixture.libraryClient(new Headers()).collections.setDefaultView(input)
        )
      ).toMatchObject({ error: { code: "UNAUTHORIZED" } });
      expect(
        await safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .collections.setDefaultView(input)
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      expect(
        await safe(
          writer.collections.setDefaultView({
            ...input,
            id: crypto.randomUUID(),
          })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      await writer.collections.setDefaultView({
        ...input,
        defaultView: "list",
      });
      expect(await readDefaultView(root.id)).toBe("list");
    });

    test("concurrent repeated Membership additions are idempotent and require owner access", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { child } = await fixture.captureTargets(
        first.headers,
        "Repeated Membership"
      );
      const original = await writer.items.capture({
        title: "One Membership only",
        content: { kind: "text", text: "Original Content" },
        collectionIds: [],
      });
      const input = { itemId: original.id, collectionId: child.id };
      await Promise.all([
        writer.collections.addMembership(input),
        reader.collections.addMembership(input),
      ]);
      const detail = await reader.items.detail({ id: original.id });
      expect(detail.memberships).toEqual([
        { collectionId: child.id, path: "Design / Repeated Membership" },
      ]);
      expect(detail.content).toEqual(original.content);
      await writer.collections.addMembership(input);
      expect(await reader.items.detail({ id: original.id })).toEqual(detail);
      const entries = await listCollectionItems(reader, child.id);
      expect(entries.map(({ id }) => id)).toEqual([original.id]);

      expect(
        await safe(
          writer.collections.addMembership({
            ...input,
            collectionId: crypto.randomUUID(),
          })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(
        await safe(
          writer.collections.addMembership({
            ...input,
            itemId: crypto.randomUUID(),
          })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(
        await safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .collections.addMembership(input)
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      expect(
        await safe(
          fixture.libraryClient(new Headers()).collections.addMembership(input)
        )
      ).toMatchObject({ error: { code: "UNAUTHORIZED" } });
      const foreignCollectionId = crypto.randomUUID();
      const foreignItemId = crypto.randomUUID();
      await fixture.db.insert(collection).values({
        id: foreignCollectionId,
        ownerId: fixture.otherId,
        name: "Foreign Collection",
      });
      await fixture.db.insert(item).values({
        id: foreignItemId,
        ownerId: fixture.otherId,
        title: "Foreign Item",
        content: original.content,
      });
      expect(
        await safe(
          writer.collections.addMembership({
            ...input,
            collectionId: foreignCollectionId,
          })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(
        await safe(
          writer.collections.addMembership({ ...input, itemId: foreignItemId })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(
        await safe(reader.collections.listItems({ id: foreignCollectionId }))
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(await reader.items.detail({ id: original.id })).toEqual(detail);
      // Lifecycle writes belong to a later ticket.
      await fixture.db
        .update(item)
        .set({ lifecycle: "archived" })
        .where(eq(item.id, original.id));
      const otherTarget = await writer.collections.create({
        name: "Archived Membership",
        parentId: null,
      });
      await writer.collections.addMembership({
        ...input,
        collectionId: otherTarget.id,
      });
      expect(await listCollectionItems(reader, child.id)).toEqual([]);
      expect(await listCollectionItems(reader, otherTarget.id)).toEqual([]);
      const inbox = await everyPage(reader.items.inbox);
      expect(inbox.map(({ id }) => id)).not.toContain(original.id);
      const archived = await reader.items.detail({ id: original.id });
      expect(archived.memberships).toHaveLength(2);
      expect(archived.content).toEqual(original.content);
    });

    test("selected Items move, join and leave Collections atomically and Undo restores exact Memberships", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const itemIdsIn = async (collectionId: string) => {
        const entries = await listCollectionItems(reader, collectionId);
        return entries.map(({ id }) => id);
      };
      const { design, child: source } = await fixture.captureTargets(
        first.headers,
        "Batch source"
      );
      const target = await writer.collections.create({
        name: "Batch target",
        parentId: design.id,
      });
      const capture = async (title: string, collectionIds: string[]) =>
        await writer.items.capture({
          title,
          content: { kind: "text", text: `${title} Content` },
          collectionIds,
        });
      const moved = await capture("Moved alone", [source.id]);
      const shared = await capture("Already in target", [source.id, target.id]);
      const kept = await capture("Stays in source", [source.id]);
      const archived = await capture("Archived in source", [source.id]);
      await writer.items.archive({ id: archived.id });

      const ids = await reader.collections.itemIds({ id: source.id });
      expect(new Set(ids)).toEqual(new Set([moved.id, shared.id, kept.id]));

      const before = await reader.items.detail({ id: moved.id });
      const result = await writer.collections.moveItems({
        itemIds: [moved.id, shared.id],
        fromCollectionId: source.id,
        toCollectionId: target.id,
      });
      expect(result.added).toEqual([moved.id]);
      expect(new Set(result.removed.map(({ itemId }) => itemId))).toEqual(
        new Set([moved.id, shared.id])
      );
      expect(await itemIdsIn(source.id)).toEqual([kept.id]);
      expect(new Set(await itemIdsIn(target.id))).toEqual(
        new Set([moved.id, shared.id])
      );
      const after = await reader.items.detail({ id: moved.id });
      expect(after.memberships).toEqual([
        { collectionId: target.id, path: "Design / Batch target" },
      ]);
      expect(after.revision).toBe(before.revision + 1);
      expect(after.content).toEqual(before.content);

      await writer.collections.undoMoveItems(result);
      expect(new Set(await itemIdsIn(source.id))).toEqual(
        new Set([moved.id, shared.id, kept.id])
      );
      expect(await itemIdsIn(target.id)).toEqual([shared.id]);

      // One missing Item rejects the whole move.
      expect(
        await safe(
          writer.collections.moveItems({
            itemIds: [kept.id, crypto.randomUUID()],
            fromCollectionId: source.id,
            toCollectionId: target.id,
          })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(
        await safe(
          writer.collections.moveItems({
            itemIds: [kept.id],
            fromCollectionId: source.id,
            toCollectionId: crypto.randomUUID(),
          })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(
        await safe(
          writer.collections.moveItems({
            itemIds: [kept.id],
            fromCollectionId: source.id,
            toCollectionId: source.id,
          })
        )
      ).toMatchObject({ error: { code: "BAD_REQUEST" } });
      const detail1 = await reader.items.detail({ id: kept.id });
      expect(detail1.memberships).toHaveLength(1);

      const added = await writer.collections.addItems({
        itemIds: [kept.id, shared.id],
        collectionId: target.id,
      });
      expect(added.added).toEqual([kept.id]);
      const detail2 = await reader.items.detail({ id: kept.id });
      expect(
        new Set(detail2.memberships.map(({ collectionId }) => collectionId))
      ).toEqual(new Set([source.id, target.id]));

      // Moved out and back, the first Collection leads the paths again.
      const leading = async () => {
        const { memberships } = await reader.items.detail({ id: kept.id });
        return memberships.map(({ collectionId }) => collectionId);
      };
      expect(await leading()).toEqual([source.id, target.id]);
      const away = await writer.collections.moveItems({
        itemIds: [kept.id],
        fromCollectionId: source.id,
        toCollectionId: target.id,
      });
      expect(await leading()).toEqual([target.id]);
      await writer.collections.undoMoveItems(away);
      expect(await leading()).toEqual([source.id, target.id]);

      const undoAdd = { itemIds: added.added, collectionId: target.id };
      expect(
        await safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .collections.removeItems(undoAdd)
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      expect(
        await safe(
          writer.collections.removeItems({
            ...undoAdd,
            itemIds: [kept.id, crypto.randomUUID()],
          })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(new Set(await itemIdsIn(target.id))).toEqual(
        new Set([kept.id, shared.id])
      );
      expect(await writer.collections.removeItems(undoAdd)).toEqual({
        removed: [kept.id],
      });
      expect(await writer.collections.removeItems(undoAdd)).toEqual({
        removed: [],
      });
      expect(await itemIdsIn(target.id)).toEqual([shared.id]);
      expect(new Set(await itemIdsIn(source.id))).toEqual(
        new Set([moved.id, shared.id, kept.id])
      );

      // Moving the last Membership out of an Active Item never sends it to
      // Inbox: the target Membership replaces it.
      const inbox = await everyPage(reader.items.inbox);
      expect(inbox.map(({ id }) => id)).not.toContain(moved.id);

      expect(
        await safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .collections.addItems({
              itemIds: [kept.id],
              collectionId: target.id,
            })
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      expect(
        await safe(
          fixture.libraryClient(new Headers()).collections.itemIds({
            id: source.id,
          })
        )
      ).toMatchObject({ error: { code: "UNAUTHORIZED" } });
      expect(
        await safe(reader.collections.itemIds({ id: crypto.randomUUID() }))
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
    });

    test("selected Items move to Trash together, restore with Undo and take added Tags", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const itemIdsIn = async (collectionId: string) => {
        const entries = await listCollectionItems(reader, collectionId);
        return entries.map(({ id }) => id);
      };
      const { child } = await fixture.captureTargets(
        first.headers,
        "Batch lifecycle"
      );
      const capture = async (title: string, tags: string[]) =>
        await writer.items.capture({
          title,
          content: { kind: "text", text: `${title} Content` },
          collectionIds: [child.id],
          tags,
        });
      const active = await capture("Active batch Item", ["keep"]);
      const archived = await capture("Archived batch Item", []);
      await writer.items.archive({ id: archived.id });

      const tagged = await writer.items.addTags({
        ids: [active.id, archived.id],
        tags: ["keep", " navigation ", ""],
      });
      // Each Item reports only the Tags it did not have.
      expect(new Map(tagged.added.map(({ id, tags }) => [id, tags]))).toEqual(
        new Map([
          [active.id, ["navigation"]],
          [archived.id, ["keep", "navigation"]],
        ])
      );
      const detail3 = await reader.items.detail({ id: active.id });
      expect(detail3.tags).toEqual(["keep", "navigation"]);
      const detail4 = await reader.items.detail({ id: archived.id });
      expect(detail4.tags).toEqual(["keep", "navigation"]);
      expect(
        await writer.items.addTags({ ids: [active.id], tags: ["navigation"] })
      ).toEqual({ added: [] });
      expect(
        await safe(
          writer.items.addTags({
            ids: [active.id],
            tags: Array.from({ length: 49 }, (_, index) => `tag ${index}`),
          })
        )
      ).toMatchObject({ error: { code: "BAD_REQUEST" } });
      const detail5 = await reader.items.detail({ id: active.id });
      expect(detail5.tags).toEqual(["keep", "navigation"]);

      // Undo takes back those Tags alone, once, for the owner's Items only.
      await writer.items.addTags({ ids: [active.id], tags: ["later"] });
      expect(
        await safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .items.undoAddTags(tagged)
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      expect(
        await safe(
          writer.items.undoAddTags({
            added: [
              ...tagged.added,
              { id: crypto.randomUUID(), tags: ["navigation"] },
            ],
          })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      const undone = await writer.items.undoAddTags(tagged);
      expect(new Set(undone.ids)).toEqual(new Set([active.id, archived.id]));
      const restoredTags = await reader.items.detail({ id: active.id });
      expect(restoredTags.tags).toEqual(["keep", "later"]);
      const clearedTags = await reader.items.detail({ id: archived.id });
      expect(clearedTags.tags).toEqual([]);
      expect(await writer.items.undoAddTags(tagged)).toEqual({ ids: [] });
      const repeated = await reader.items.detail({ id: active.id });
      expect(repeated.revision).toBe(restoredTags.revision);

      // A missing Item rejects the whole batch.
      expect(
        await safe(
          writer.items.trashMany({ ids: [active.id, crypto.randomUUID()] })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      const detail6 = await reader.items.detail({ id: active.id });
      expect(detail6.lifecycle).toBe("active");

      await writer.items.trashMany({ ids: [active.id, archived.id] });
      expect(await listCollectionItems(reader, child.id)).toEqual([]);
      const trashed = await everyPage(reader.items.trashed);
      const previous = new Map(
        trashed.map(({ id, previousLifecycle }) => [id, previousLifecycle])
      );
      expect(previous.get(active.id)).toBe("active");
      expect(previous.get(archived.id)).toBe("archived");
      expect(
        await safe(writer.items.trashMany({ ids: [active.id] }))
      ).toMatchObject({ error: { code: "NOT_FOUND" } });

      await writer.items.restoreMany({ ids: [active.id, archived.id] });
      const detail7 = await reader.items.detail({ id: active.id });
      expect(detail7.lifecycle).toBe("active");
      const detail8 = await reader.items.detail({ id: archived.id });
      expect(detail8.lifecycle).toBe("archived");
      expect(await itemIdsIn(child.id)).toEqual([active.id]);
      expect(
        await safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .items.trashMany({ ids: [active.id] })
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
    });

    test("normalized Source matches respect Lifecycle, paths, and concurrency", async () => {
      const { db, libraryClient } = fixture;
      const { first, second } = await fixture.sessions();
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Duplicate examples"
      );
      const duplicateInput = {
        title: "Original source",
        content: {
          kind: "link" as const,
          url: "http://LOCALHOST:80/guide/../duplicate-reference#first",
        },
        collectionIds: [design.id, child.id],
      };
      const originalSource = await libraryClient(first.headers).items.capture(
        duplicateInput
      );
      expect(originalSource.sources[0]?.url).toBe(duplicateInput.content.url);
      const repeatedInput = {
        ...duplicateInput,
        content: {
          kind: "link" as const,
          url: "http://localhost/duplicate-reference#second",
        },
      };
      const rejected = await safe(
        libraryClient(second.headers).items.capture(repeatedInput)
      );
      expect(rejected.error).toMatchObject({
        code: "CONFLICT",
        data: {
          matches: [
            {
              id: originalSource.id,
              title: "Original source",
              lifecycle: "active",
              collectionPaths: ["Design", "Design / Duplicate examples"],
              sourceUrls: [duplicateInput.content.url],
            },
          ],
        },
      });
      const separate = await libraryClient(second.headers).items.capture({
        ...repeatedInput,
        title: "Separate reference",
        collectionIds: [],
        allowDuplicate: true,
      });
      expect(separate.id).not.toBe(originalSource.id);
      // Lifecycle procedures arrive in the management phase. Seed their outcomes.
      await db
        .update(item)
        .set({ lifecycle: "archived" })
        .where(eq(item.id, originalSource.id));
      const archivedWarning = await safe(
        libraryClient(first.headers).items.capture(repeatedInput)
      );
      if (
        !isDefinedError(archivedWarning.error) ||
        archivedWarning.error.code !== "CONFLICT"
      ) {
        throw new Error("Expected duplicate Source conflict");
      }
      const archiveMatches = archivedWarning.error.data.matches;
      expect(archiveMatches).toHaveLength(2);
      expect(archiveMatches).toContainEqual({
        id: originalSource.id,
        title: originalSource.title,
        lifecycle: "archived",
        collectionPaths: ["Design", "Design / Duplicate examples"],
        sourceUrls: [duplicateInput.content.url],
      });
      expect(archiveMatches).toContainEqual({
        id: separate.id,
        title: separate.title,
        lifecycle: "active",
        collectionPaths: [],
        sourceUrls: [repeatedInput.content.url],
      });
      await libraryClient(first.headers).items.trash({ id: separate.id });
      const archivedOnlyWarning = await safe(
        libraryClient(first.headers).items.capture(repeatedInput)
      );
      expect(archivedOnlyWarning.error).toMatchObject({
        code: "CONFLICT",
        data: {
          matches: [
            {
              id: originalSource.id,
              title: originalSource.title,
              lifecycle: "archived",
              collectionPaths: ["Design", "Design / Duplicate examples"],
              sourceUrls: [duplicateInput.content.url],
            },
          ],
        },
      });
      await libraryClient(first.headers).items.trash({ id: originalSource.id });
      const restoredSource = await libraryClient(first.headers).items.capture(
        repeatedInput
      );
      expect(restoredSource.id).not.toBe(originalSource.id);
      // Simultaneous unconfirmed captures may publish only one Item.
      const concurrentURL = "http://localhost/concurrent-reference";
      const concurrentInput = {
        title: "Concurrent source",
        content: { kind: "link" as const, url: concurrentURL },
        collectionIds: [],
      };
      const competing = await Promise.allSettled([
        libraryClient(first.headers).items.capture(concurrentInput),
        libraryClient(second.headers).items.capture(concurrentInput),
      ]);
      const successful = competing.filter(
        (result) => result.status === "fulfilled"
      );
      expect(successful).toHaveLength(1);
      expect(
        competing.filter((result) => result.status === "rejected")
      ).toMatchObject([
        {
          reason: {
            code: "CONFLICT",
            data: {
              matches: [
                {
                  id: successful[0]?.value.id,
                  title: concurrentInput.title,
                  lifecycle: "active",
                  collectionPaths: [],
                  sourceUrls: [concurrentURL],
                },
              ],
            },
          },
        },
      ]);
      // Meaningful query, path case and protocol distinctions are preserved.
      const distinctUrls = [
        "http://localhost/concurrent-reference?view=other",
        "http://localhost/Concurrent-reference",
        "https://localhost/concurrent-reference",
      ];
      const distinctItems = await Promise.all(
        distinctUrls.map(
          async (url) =>
            await libraryClient(first.headers).items.capture({
              ...concurrentInput,
              content: { kind: "link", url },
            })
        )
      );
      expect(distinctItems.map((entry) => entry.sources[0]?.url)).toEqual(
        distinctUrls
      );
    });

    test("quick capture persists exact Content and protected original bytes", async () => {
      const {
        db,
        storedKeys,
        original,
        libraryClient,
        fileRequest,
        otherSession,
      } = fixture;
      const { first, second } = await fixture.sessions();
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Quick examples"
      );
      const captured = await libraryClient(second.headers).items.capture({
        title: "Original note",
        content: { kind: "text", text: "  Exact copied text\n" },
        collectionIds: [design.id],
      });
      const [representation] = await db.execute(
        sql`SELECT jsonb_typeof(content) AS kind FROM item WHERE id = ${captured.id}`
      );
      expect(representation).toMatchObject({ kind: "object" });
      expect(captured).toMatchObject({
        title: "Original note",
        content: {
          version: 1,
          doc: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "  Exact copied text\n" }],
              },
            ],
          },
        },
        collectionIds: [design.id],
        lifecycle: "active",
        maturity: "raw",
        validity: "unspecified",
        origin: "user",
        itemType: null,
        stance: "unspecified",
        tags: [],
      });
      const code = "const example = 42;\n";
      const codeItem = await libraryClient(first.headers).items.capture({
        title: "Code sample",
        content: { kind: "code", text: code },
        collectionIds: [design.id, child.id],
      });
      expect(codeItem.content.doc.content).toEqual([
        {
          type: "codeBlock",
          attrs: {},
          content: [{ type: "text", text: code }],
        },
      ]);
      expect(codeItem.collectionIds).toEqual([design.id, child.id]);
      const link = "http://localhost/reference";
      const linkItem = await libraryClient(first.headers).items.capture({
        title: "My own title",
        content: { kind: "link", url: link },
        collectionIds: [],
      });
      expect(linkItem.title).toBe("My own title");
      expect(linkItem.sources).toEqual([{ url: link, metadata: {} }]);
      expect(linkItem.content.doc.content).toEqual([
        { type: "linkBlock", attrs: { url: link } },
      ]);
      const fileCapture = {
        title: "Exact attachment",
        content: {
          kind: "file" as const,
          file: new File([original], "exact.bin"),
        },
        collectionIds: [],
      };
      const attachment = await libraryClient(first.headers).items.capture(
        fileCapture
      );
      expect(attachment.collectionIds).toEqual([]);
      const [stored] = assetReferences(attachment.content);
      if (!stored || !("assetId" in stored)) {
        throw new Error("Expected stored attachment");
      }
      expect(stored.filename).toBe("exact.bin");
      expect(stored.mediaType).toBe("application/octet-stream");
      const [binaryMetadata] = await db
        .select()
        .from(asset)
        .where(eq(asset.id, stored.assetId));
      expect(binaryMetadata).toMatchObject({
        sha256:
          "43dad0371d3959c8354335d8d72e4344bf16ea0252169ffc784bc18277051c1a",
        mediaType: "application/octet-stream",
        encoding: null,
      });
      const textBytes = new TextEncoder().encode("Example text\r\n");
      const textItem = await libraryClient(first.headers).items.capture({
        title: "Original text file",
        content: { kind: "file", file: new File([textBytes], "example.txt") },
        collectionIds: [],
      });
      const [textFile] = assetReferences(textItem.content);
      if (!textFile || !("assetId" in textFile)) {
        throw new Error("Expected stored text file");
      }
      expect(textFile.mediaType).toBe("text/plain");
      const [textMetadata] = await db
        .select()
        .from(asset)
        .where(eq(asset.id, textFile.assetId));
      expect(textMetadata).toMatchObject({
        sha256:
          "717af451a4fe5aaebf3b9eb3849914a366aaa8fd380a260030df224352f17c39",
        mediaType: "text/plain",
        encoding: "utf-8",
      });
      const textDownload = await downloadAsset(
        fileRequest(second.headers),
        textFile.assetId
      );
      expect(new Uint8Array(await textDownload.arrayBuffer())).toEqual(
        textBytes
      );
      const storedFile = await downloadAsset(
        fileRequest(second.headers),
        stored.assetId
      );
      expect(storedFile.status).toBe(200);
      expect(new Uint8Array(await storedFile.arrayBuffer())).toEqual(original);
      const anonymousCapture = await downloadAsset(
        fileRequest(new Headers()),
        stored.assetId
      );
      expect(anonymousCapture.status).toBe(401);
      const filesBeforeRejectedCapture = await storedKeys();
      const failedCaptures = await Promise.allSettled([
        libraryClient(first.headers).items.capture({
          ...fileCapture,
          collectionIds: [crypto.randomUUID()],
        }),
        libraryClient(otherSession.headers).items.capture(fileCapture),
      ]);
      expect(failedCaptures).toMatchObject([
        { status: "rejected", reason: { code: "NOT_FOUND" } },
        { status: "rejected", reason: { code: "FORBIDDEN" } },
      ]);
      expect(await storedKeys()).toEqual(filesBeforeRejectedCapture);
    });

    test("mixed capture publishes all Content atomically or cleans staged files", async () => {
      const { db, storedKeys, original, libraryClient, fileRequest } = fixture;
      const { first, second } = await fixture.sessions();
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Mixed examples"
      );
      const code = "const example = 42;\n";
      const imageBytes = Uint8Array.from(
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVQImWMQck3/DwAC6QG+MU8cLwAAAABJRU5ErkJggg==",
          "base64"
        )
      );
      const mixed = {
        title: "Mixed reference",
        notes: "Personal context, not the Source",
        sources: [
          {
            url: "http://localhost/project",
            project: "UI",
            commit: "abc123",
            document: "Guide",
          },
          { project: "Offline project", document: "Design notes" },
        ],
        content: [
          { kind: "text" as const, text: " Original notes\r\n" },
          {
            kind: "code" as const,
            text: code,
            language: "typescript",
            filename: "example.ts",
            usage: "In the navigation module",
          },
          { kind: "link" as const, url: "http://localhost/reference/mixed" },
          {
            kind: "image" as const,
            file: new File([imageBytes], "pixel.png"),
            relativePath: "images/pixel.png",
          },
          {
            kind: "file" as const,
            file: new File([original], "exact.bin"),
            relativePath: "src/exact.bin",
          },
        ],
        collectionIds: [design.id, child.id],
      };
      const mixedItem = await libraryClient(first.headers).items.capture(mixed);
      expect(mixedItem).toMatchObject({
        title: mixed.title,
        notes: mixed.notes,
        collectionIds: [design.id, child.id],
        sources: [
          { ...mixed.sources[0], metadata: {} },
          { ...mixed.sources[1], url: null, metadata: {} },
          { url: "http://localhost/reference/mixed", metadata: {} },
        ],
        content: {
          version: 1,
          doc: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: " Original notes\r\n" }],
              },
              {
                type: "codeBlock",
                attrs: {
                  language: "typescript",
                  filename: "example.ts",
                  usage: "In the navigation module",
                },
                content: [{ type: "text", text: code }],
              },
              {
                type: "linkBlock",
                attrs: { url: "http://localhost/reference/mixed" },
              },
              {
                type: "image",
                attrs: {
                  filename: "pixel.png",
                  relativePath: "images/pixel.png",
                },
              },
              {
                type: "file",
                attrs: { filename: "exact.bin", relativePath: "src/exact.bin" },
              },
            ],
          },
        },
      });
      await Promise.all(
        (
          [
            [3, imageBytes],
            [4, original],
          ] as const
        ).map(async ([index, bytes]) => {
          const entry = assetReferences(mixedItem.content)[index - 3];
          if (!entry || !("assetId" in entry)) {
            throw new Error("Missing original attachment");
          }
          const download = await downloadAsset(
            fileRequest(second.headers),
            entry.assetId
          );
          expect(download.status).toBe(200);
          expect(new Uint8Array(await download.arrayBuffer())).toEqual(bytes);
        })
      );
      const beforeMixedFailure = await storedKeys();
      const repeatedMixed = await safe(
        libraryClient(first.headers).items.capture(mixed)
      );
      expect(repeatedMixed.error).toMatchObject({
        code: "CONFLICT",
        data: {
          matches: [
            {
              id: mixedItem.id,
              sourceUrls: [
                "http://localhost/project",
                "http://localhost/reference/mixed",
              ],
            },
          ],
        },
      });
      expect(await storedKeys()).toEqual(beforeMixedFailure);
      const [mixedFailure] = await Promise.allSettled([
        libraryClient(first.headers).items.capture({
          ...mixed,
          allowDuplicate: true,
          collectionIds: [crypto.randomUUID()],
        }),
      ]);
      expect(mixedFailure).toMatchObject({
        status: "rejected",
        reason: { code: "NOT_FOUND" },
      });
      expect(await storedKeys()).toEqual(beforeMixedFailure);
      const failedFileTitle = "Capture with unreadable file";
      const unreadable = new File(
        [Bun.file(path.join(tmpdir(), crypto.randomUUID()))],
        "missing.bin"
      );
      const fileFailure = await safe(
        libraryClient(first.headers).items.capture({
          title: failedFileTitle,
          collectionIds: [design.id],
          content: [
            { kind: "file", file: new File([original], "valid.bin") },
            { kind: "file", file: unreadable },
          ],
        })
      );
      expect(fileFailure.error).toMatchObject({
        code: "INTERNAL_SERVER_ERROR",
      });
      expect(await storedKeys()).toEqual(beforeMixedFailure);
      // Confirm that failed publication never creates an Item identity.
      expect(
        await db
          .select({ id: item.id })
          .from(item)
          .where(eq(item.title, failedFileTitle))
      ).toEqual([]);
    });

    test("Item detail reopens ordered mixed Content and current Memberships across owner sessions", async () => {
      const { db, libraryClient, otherSession } = fixture;
      const { first, second } = await fixture.sessions();
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Detail examples"
      );
      const original = await libraryClient(first.headers).items.capture({
        title: "Detail reference",
        itemType: "Reusable Part",
        notes: "Personal observation",
        content: [
          { kind: "text", text: "  Original text\r\n" },
          {
            kind: "code",
            text: "const value = 1;\n",
            language: "typescript",
            usage: "Navigation",
          },
          { kind: "link", url: "http://localhost/detail-example" },
        ],
        sources: [
          { project: "Design project", commit: "abc123", document: "Guide" },
        ],
        collectionIds: [design.id, child.id],
      });
      const reader = libraryClient(second.headers).items;
      const detail = await reader.detail({ id: original.id });
      expect(detail).toMatchObject({
        id: original.id,
        title: "Detail reference",
        itemType: "Reusable Part",
        notes: "Personal observation",
        origin: "user",
        content: {
          version: 1,
          doc: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "  Original text\r\n" }],
              },
              {
                type: "codeBlock",
                attrs: { language: "typescript", usage: "Navigation" },
                content: [{ type: "text", text: "const value = 1;\n" }],
              },
              {
                type: "linkBlock",
                attrs: { url: "http://localhost/detail-example" },
              },
            ],
          },
        },
        memberships: [
          expect.objectContaining({ path: "Design" }),
          expect.objectContaining({ path: "Design / Detail examples" }),
        ],
      });
      for (const source of original.sources) {
        expect(detail.sources).toContainEqual(source);
      }
      expect(detail.createdAt).toBe(detail.updatedAt);
      expect(Number.isNaN(Date.parse(detail.createdAt))).toBe(false);
      // New captures record Updated; only pre-detail Items fall back to Created.
      const [stored] = await db
        .select({ createdAt: item.createdAt, updatedAt: item.updatedAt })
        .from(item)
        .where(eq(item.id, original.id));
      expect(stored?.updatedAt).toEqual(stored?.createdAt);
      await db
        .update(item)
        .set({ lifecycle: "archived" })
        .where(eq(item.id, original.id));
      await libraryClient(first.headers).collections.rename({
        id: child.id,
        name: "Renamed examples",
      });
      expect(await reader.detail({ id: original.id })).toMatchObject({
        memberships: [
          expect.objectContaining({ path: "Design" }),
          expect.objectContaining({ path: "Design / Renamed examples" }),
        ],
      });
      expect(
        await safe(reader.detail({ id: crypto.randomUUID() }))
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(
        await safe(
          libraryClient(otherSession.headers).items.detail({ id: original.id })
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      expect(
        await safe(
          libraryClient(new Headers()).items.detail({ id: original.id })
        )
      ).toMatchObject({ error: { code: "UNAUTHORIZED" } });
    });

    test("Item detail preserves separate descriptions, usage, scope and timestamps when recorded", async () => {
      const { db, libraryClient } = fixture;
      const { first } = await fixture.sessions();
      const { items } = libraryClient(first.headers);
      const original = await items.capture({
        title: "Contributed example",
        notes: "My own notes",
        content: { kind: "text", text: "Reusable instructions" },
        collectionIds: [],
      });
      // Agent contribution and Item editing arrive in later phases.
      await db
        .update(item)
        .set({
          origin: "agent:Codex",
          description: "Navigation recipe",
          agentDescription: "Agent explanation",
          agentDescriptionOrigin: "agent:Codex",
          usage: "Use on detail pages",
          scope: "Desktop web",
          updatedAt: new Date("2026-11-30T12:34:56.000Z"),
        })
        .where(eq(item.id, original.id));
      expect(await items.detail({ id: original.id })).toMatchObject({
        origin: "agent:Codex",
        description: "Navigation recipe",
        notes: "My own notes",
        agentDescription: "Agent explanation",
        agentDescriptionOrigin: "agent:Codex",
        usage: "Use on detail pages",
        scope: "Desktop web",
        updatedAt: "2026-11-30T12:34:56.000Z",
      });
    });

    test("private image preview serves original raster bytes but never renders arbitrary attachments inline", async () => {
      const { libraryClient, otherSession, fileRequest, original } = fixture;
      const { first } = await fixture.sessions();
      const imageBytes = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVQImWMQck3/DwAC6QG+MU8cLwAAAABJRU5ErkJggg==",
        "base64"
      );
      const captured = await libraryClient(first.headers).items.capture({
        title: "Private image",
        content: [
          { kind: "image", file: new File([imageBytes], "pixel.png") },
          { kind: "file", file: new File([original], "attachment.bin") },
        ],
        collectionIds: [],
      });
      const [image, attachment] = assetReferences(captured.content);
      if (
        !image ||
        !attachment ||
        !("assetId" in image) ||
        !("assetId" in attachment)
      ) {
        throw new Error("Expected stored files");
      }
      const previewRequest = (headers: Headers) => {
        const url = new URL(fileRequest(headers).url);
        url.searchParams.set("view", "inline");
        return new Request(url, { headers });
      };
      const preview = await downloadAsset(
        previewRequest(first.headers),
        image.assetId
      );
      expect(preview.status).toBe(200);
      expect(preview.headers.get("Content-Type")).toBe("image/png");
      expect(preview.headers.get("Cache-Control")).toBe("private, no-store");
      expect(preview.headers.get("Content-Disposition")).toStartWith("inline;");
      expect(new Uint8Array(await preview.arrayBuffer())).toEqual(
        new Uint8Array(imageBytes)
      );
      const download = await downloadAsset(
        fileRequest(first.headers),
        image.assetId
      );
      expect(download.headers.get("Content-Disposition")).toStartWith(
        "attachment;"
      );
      expect(new Uint8Array(await download.arrayBuffer())).toEqual(
        new Uint8Array(imageBytes)
      );
      const unsupported = await downloadAsset(
        previewRequest(first.headers),
        attachment.assetId
      );
      expect(unsupported.status).toBe(415);
      const anonymous = await downloadAsset(
        previewRequest(new Headers()),
        image.assetId
      );
      expect(anonymous.status).toBe(401);
      const forbidden = await downloadAsset(
        previewRequest(otherSession.headers),
        image.assetId
      );
      expect(forbidden.status).toBe(401);
    });

    test("owner writes require the application's own Origin", async () => {
      const { first } = await fixture.sessions();
      const withHeaders = (entries: Record<string, string>) => {
        const headers = new Headers(first.headers);
        for (const [name, value] of Object.entries(entries)) {
          headers.set(name, value);
        }
        return headers;
      };
      const foreign = withHeaders({
        Origin: "https://untrusted.example.test",
        "Sec-Fetch-Site": "cross-site",
      });
      expect(
        await safe(
          fixture
            .libraryClient(foreign)
            .collections.create({ name: "Foreign Origin", parentId: null })
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      const owner = fixture.libraryClient(
        withHeaders({
          Origin: new URL(serverEnv.BETTER_AUTH_URL ?? "").origin,
          "Sec-Fetch-Site": "same-origin",
        })
      );
      const created = await owner.collections.create({
        name: "Own Origin",
        parentId: null,
      });
      // A link on another site opens a page whose loaders read on the server.
      const linked = fixture.libraryClient(
        withHeaders({ "Sec-Fetch-Site": "cross-site" }),
        "GET"
      );
      const listed = await linked.collections.list();
      const names = listed.map(({ name }) => name);
      expect(names).toContain("Own Origin");
      expect(names).not.toContain("Foreign Origin");
      await owner.collections.delete({
        id: created.id,
        descendantCount: 0,
        itemCount: 0,
      });
    });

    test("screen images are bounded, oriented and cached while originals stay exact", async () => {
      const { libraryClient, fileRequest } = fixture;
      const { first } = await fixture.sessions();
      const client = libraryClient(first.headers);
      const translucent = { r: 255, g: 51, b: 119, alpha: 0.5 };
      const solid = (width: number, height: number) =>
        sharp({
          create: { width, height, channels: 4, background: translucent },
        });
      const small = await solid(640, 480).png().toBuffer();
      const large = await solid(3000, 1500).png().toBuffer();
      const rotated = await solid(3000, 1500)
        .flatten()
        .withMetadata({ orientation: 6 })
        .jpeg()
        .toBuffer();
      const animated = await sharp(
        await Promise.all(
          ["#ff3377", "#33ff77"].map(
            async (background) =>
              await sharp({
                create: { width: 1700, height: 20, channels: 3, background },
              })
                .png()
                .toBuffer()
          )
        ),
        { join: { animated: true } }
      )
        .gif()
        .toBuffer();
      const heavy = await sharp({
        create: {
          width: 800,
          height: 600,
          channels: 3,
          background: "#808080",
          noise: { type: "gaussian", mean: 128, sigma: 60 },
        },
      })
        .png()
        .toBuffer();
      const captured = await client.items.capture({
        title: "Screen images",
        content: [
          { kind: "image", file: new File([small], "small.png") },
          { kind: "image", file: new File([large], "large.png") },
          { kind: "image", file: new File([rotated], "rotated.jpg") },
          { kind: "image", file: new File([animated], "animated.gif") },
          { kind: "image", file: new File([heavy], "heavy.png") },
        ],
        collectionIds: [],
      });
      const ids = assetReferences(captured.content).map(
        ({ assetId }) => assetId
      );
      const view = async (id: string, query: string) =>
        await downloadAsset(
          new Request(
            new URL(
              `/api/assets/${id}${query}`,
              fileRequest(first.headers).url
            ),
            { headers: first.headers }
          ),
          id
        );
      const screens = await Promise.all(
        ids.map(async (id) => await view(id, "?view=screen"))
      );
      expect(
        screens.map(({ status, headers }) => [
          status,
          headers.get("Content-Type"),
          headers.get("Cache-Control"),
        ])
      ).toEqual(
        [
          "image/png",
          "image/webp",
          "image/webp",
          "image/gif",
          "image/webp",
        ].map((type) => [200, type, "private, no-cache"])
      );
      const [
        smallScreen,
        largeScreen,
        rotatedScreen,
        animatedScreen,
        heavyScreen,
      ] = await Promise.all(
        screens.map(async (response) =>
          Buffer.from(await response.arrayBuffer())
        )
      );
      expect(smallScreen).toEqual(small);
      expect(animatedScreen).toEqual(animated);
      expect(await sharp(largeScreen).metadata()).toMatchObject({
        width: 1600,
        height: 800,
        hasAlpha: true,
      });
      expect(await sharp(rotatedScreen).metadata()).toMatchObject({
        width: 800,
        height: 1600,
      });
      expect(await sharp(heavyScreen).metadata()).toMatchObject({
        width: 800,
        height: 600,
      });
      expect(heavyScreen?.byteLength).toBeLessThan(heavy.byteLength);
      const original = await view(ids[1] ?? "", "?view=inline");
      expect(original.headers.get("Cache-Control")).toBe("private, no-store");
      expect(Buffer.from(await original.arrayBuffer())).toEqual(large);
      const detail = await client.items.detail({ id: captured.id });
      expect(detail.imageSizes?.[ids[1] ?? ""]).toEqual({
        width: 3000,
        height: 1500,
      });
    });

    test("private thumbnails derive bounded WebP bytes without changing originals", async () => {
      const { db, otherId, otherSession, libraryClient, fileRequest } = fixture;
      const { first } = await fixture.sessions();
      const original = await sharp({
        create: {
          width: 1024,
          height: 512,
          channels: 3,
          background: "#ff3377",
        },
      })
        .png()
        .toBuffer();
      const captured = await libraryClient(first.headers).items.capture({
        title: "Private thumbnail",
        content: [
          { kind: "image", file: new File([original], "image.png") },
          {
            kind: "file",
            file: new File([fixture.original], "attachment.bin"),
          },
        ],
        collectionIds: [],
      });
      const [image, attachment] = assetReferences(captured.content);
      if (!image || !attachment) {
        throw new Error("Expected stored files");
      }
      const thumbnailRequest = async (headers: Headers, id: string) => {
        const url = new URL(
          `/api/assets/${id}?view=thumbnail`,
          fileRequest(headers).url
        );
        return await downloadAsset(new Request(url, { headers }), id);
      };
      const thumbnail = await thumbnailRequest(first.headers, image.assetId);
      expect(thumbnail.status).toBe(200);
      expect(thumbnail.headers.get("Content-Type")).toBe("image/webp");
      expect(thumbnail.headers.get("Cache-Control")).toBe("private, no-cache");
      // A kept copy is used only after the server has checked the owner again.
      const keptCopy = (headers: Headers) => {
        const conditional = new Headers(headers);
        conditional.set("If-None-Match", thumbnail.headers.get("ETag") ?? "");
        return conditional;
      };
      const unchanged = await thumbnailRequest(
        keptCopy(first.headers),
        image.assetId
      );
      expect(unchanged.status).toBe(304);
      expect(await unchanged.text()).toBe("");
      const revoked = await thumbnailRequest(
        keptCopy(new Headers()),
        image.assetId
      );
      expect(revoked.status).toBe(401);
      const bytes = new Uint8Array(await thumbnail.arrayBuffer());
      expect(await sharp(bytes).metadata()).toMatchObject({
        format: "webp",
        width: 480,
        height: 240,
      });
      expect(bytes).not.toEqual(new Uint8Array(original));
      const download = await downloadAsset(
        fileRequest(first.headers),
        image.assetId
      );
      expect(download.status).toBe(200);
      expect(new Uint8Array(await download.arrayBuffer())).toEqual(
        new Uint8Array(original)
      );
      const unsupported = await thumbnailRequest(
        first.headers,
        attachment.assetId
      );
      expect(unsupported.status).toBe(415);
      const missing = await thumbnailRequest(
        first.headers,
        crypto.randomUUID()
      );
      expect(missing.status).toBe(404);
      const anonymous = await thumbnailRequest(new Headers(), image.assetId);
      expect(anonymous.status).toBe(401);
      const forbidden = await thumbnailRequest(
        otherSession.headers,
        image.assetId
      );
      expect(forbidden.status).toBe(401);

      // An actual retained object with another owner's metadata is not visible.
      await db
        .update(asset)
        .set({ ownerId: otherId })
        .where(eq(asset.id, image.assetId));
      try {
        const foreign = await thumbnailRequest(
          keptCopy(first.headers),
          image.assetId
        );
        expect(foreign.status).toBe(404);
      } finally {
        await db
          .update(asset)
          .set({ ownerId: fixture.ownerId })
          .where(eq(asset.id, image.assetId));
      }
    });

    test("owner sessions open the same Library, retrieve original files, and sign out independently", async () => {
      const {
        configured,
        ownerId,
        assetId,
        original,
        otherSession,
        libraryClient,
        fileRequest,
      } = fixture;
      const { first, second } = await fixture.sessions();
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
      expect(libraryClient(first.headers).library.open()).rejects.toMatchObject(
        {
          code: "UNAUTHORIZED",
        }
      );
      const signedOutResponse = await downloadAsset(
        fileRequest(first.headers),
        assetId
      );
      expect(signedOutResponse.status).toBe(401);
      expect(await libraryClient(second.headers).library.open()).toEqual({
        id: ownerId,
      });
    });
    test("renaming, moving and guiding a Collection leaves its Items and Memberships unchanged", async () => {
      const { first, second } = await fixture.sessions();
      const { collections, items } = fixture.libraryClient(first.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Collection upkeep"
      );
      const { id } = await items.capture({
        title: "Kept Item",
        content: { kind: "text", text: "Kept content" },
        collectionIds: [design.id, child.id],
        notes: "Kept note",
        stance: "preference",
      });
      const before = await items.detail({ id });
      expect(before).toMatchObject({
        notes: "Kept note",
        stance: "preference",
      });

      await collections.rename({ id: child.id, name: "Upkeep renamed" });
      await collections.move({ id: child.id, parentId: null });
      const { revision } = await collections.getGuidance({ id: child.id });
      await collections.updateGuidance({
        id: child.id,
        purpose: "New purpose",
        description: "New description",
        notes: "New Collection note",
        revision,
      });

      const reader = fixture.libraryClient(second.headers);
      const { memberships, ...after } = await reader.items.detail({ id });
      const { memberships: original, ...unchanged } = before;
      expect(after).toEqual(unchanged);
      expect(original).toHaveLength(2);
      expect(
        new Set(memberships.map(({ collectionId }) => collectionId))
      ).toEqual(new Set(original.map(({ collectionId }) => collectionId)));
    });

    test("the Google callback signs in the bound owner and refuses another Google account", async () => {
      const { configured, ownerId, libraryClient } = fixture;
      const { origin } = new URL(serverEnv.BETTER_AUTH_URL ?? "");
      const signIn = async (subject: string) => {
        const started = await configured.auth.api.signInSocial({
          body: { provider: "google", callbackURL: "/" },
          returnHeaders: true,
        });
        const state = new URL(started.response.url ?? "").searchParams.get(
          "state"
        );
        const claims = {
          iss: "https://accounts.google.com",
          aud: serverEnv.GOOGLE_CLIENT_ID,
          sub: subject,
          email: "owner@example.test",
          email_verified: true,
          name: "Owner",
          exp: Math.floor(Date.now() / 1000) + 600,
        };
        const google = spyOn(globalThis, "fetch").mockImplementation(
          Object.assign(
            async () =>
              await Promise.resolve(
                Response.json({
                  access_token: "test-access-token",
                  token_type: "Bearer",
                  expires_in: 600,
                  id_token: `${encodeJwtPart({ alg: "none" })}.${encodeJwtPart(claims)}.test`,
                })
              ),
            { preconnect: fetch.preconnect }
          )
        );
        try {
          const response = await configured.auth.handler(
            new Request(
              `${origin}/api/auth/callback/google?code=test&state=${state}`,
              { headers: { cookie: cookieHeader(started.headers) } }
            )
          );
          return {
            location: response.headers.get("location"),
            headers: new Headers({ cookie: cookieHeader(response.headers) }),
          };
        } finally {
          google.mockRestore();
        }
      };

      const owner = await signIn("test-owner-subject");
      expect(owner.location).toBe("/");
      expect(await libraryClient(owner.headers).library.open()).toEqual({
        id: ownerId,
      });

      const stranger = await signIn("another-google-subject");
      expect(stranger.location).toContain("reason=denied");
      expect(
        libraryClient(stranger.headers).library.open()
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });

    test("another account and a signed-out session cannot read or search Items", async () => {
      const { configured, libraryClient, otherSession } = fixture;
      const { first, second } = await fixture.sessions();
      const { id } = await libraryClient(first.headers).items.capture({
        title: "Sessionguardtoken",
        content: { kind: "text", text: "Private content" },
        collectionIds: [],
      });
      const query = { query: "sessionguardtoken" };
      const reader = libraryClient(second.headers);
      expect(await reader.items.detail({ id })).toMatchObject({ id });
      const found = await reader.search.query(query);
      expect(found.items).toMatchObject([{ id }]);

      await configured.auth.api.signOut({ headers: first.headers });
      for (const [headers, code] of [
        [otherSession.headers, "FORBIDDEN"],
        [first.headers, "UNAUTHORIZED"],
      ] as const) {
        const denied = libraryClient(headers);
        expect(denied.items.detail({ id })).rejects.toMatchObject({ code });
        expect(denied.search.query(query)).rejects.toMatchObject({ code });
      }
    });

    test("Item edits advance Revision, preserve Memberships and reject stale owner writes", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Edit targets"
      );
      const created = await writer.items.capture({
        title: "Editable original",
        content: { kind: "text", text: "Original content" },
        collectionIds: [design.id, child.id],
      });
      const original = await reader.items.detail({ id: created.id });
      const result = await writer.items.update({
        id: original.id,
        revision: original.revision,
        title: "Edited title",
        description: "Short description",
        itemType: "Recipe",
        notes: "Personal notes",
        tags: ["updated", "recipe"],
        usage: "Usage example",
        scope: "Project scope",
        compatibility: "Bun",
        sources: [{ project: "Project", commit: "abc", document: "README" }],
      });
      expect(result.revision).toBe(original.revision + 1);
      const edited = await reader.items.detail({ id: original.id });
      expect(edited).toMatchObject({
        title: "Edited title",
        description: "Short description",
        itemType: "Recipe",
        notes: "Personal notes",
        tags: ["updated", "recipe"],
        usage: "Usage example",
        scope: "Project scope",
        compatibility: "Bun",
        sources: [{ project: "Project", commit: "abc", document: "README" }],
        content: original.content,
        memberships: original.memberships,
        relationships: original.relationships,
      });
      expect(edited.updatedAt >= original.updatedAt).toBe(true);
      expect(
        writer.items.update({
          id: original.id,
          revision: original.revision,
          title: "Stale edit",
        })
      ).rejects.toMatchObject({ code: "CONFLICT" });
      expect(
        fixture.libraryClient(fixture.otherSession.headers).items.update({
          id: original.id,
          revision: result.revision,
          title: "Not owner",
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(await reader.items.detail({ id: original.id })).toEqual(edited);
    });

    test("owner adopts a scoped Rule without changing Item type or state axes", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const created = await writer.items.capture({
        title: "Scoped decision",
        itemType: "Principle",
        content: { kind: "text", text: "Use keyboard navigation." },
        collectionIds: [],
      });
      const original = await reader.items.detail({ id: created.id });
      expect(original.stance).toBe("unspecified");
      // Seed non-default values on the independent Maturity and Validity axes.
      await fixture.db
        .update(item)
        .set({ maturity: "reviewed", validity: "verified" })
        .where(eq(item.id, created.id));
      const result = await writer.items.update({
        id: created.id,
        revision: original.revision,
        stance: "rule",
        scope: "Desktop web navigation",
      });
      expect(result.revision).toBe(original.revision + 1);
      const adopted = await reader.items.detail({ id: created.id });
      expect(adopted).toMatchObject({
        stance: "rule",
        scope: "Desktop web navigation",
        itemType: "Principle",
        maturity: "reviewed",
        validity: "verified",
        lifecycle: original.lifecycle,
        content: original.content,
      });
    });

    test("Stance changes only through explicit owner updates and can be cleared", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { child } = await fixture.captureTargets(
        first.headers,
        "Stance examples"
      );
      const { id } = await writer.items.capture({
        title: "Stance reference",
        itemType: "Reference",
        content: { kind: "text", text: "An example to evaluate." },
        collectionIds: [],
      });
      const initial = await reader.items.detail({ id });
      expect(initial.stance).toBe("unspecified");
      await writer.items.update({
        id,
        revision: initial.revision,
        notes: "Review later.",
      });
      await writer.collections.addMembership({
        itemId: id,
        collectionId: child.id,
      });
      await writer.items.archive({ id });
      await writer.items.unarchive({ id });
      let detail = await reader.items.detail({ id });
      expect(detail).toMatchObject({
        stance: "unspecified",
        itemType: "Reference",
        maturity: "raw",
        validity: "unspecified",
      });

      for (const stance of [
        "inspiration",
        "preference",
        "rule",
        "alternative",
        "avoid",
        "unspecified",
      ] as const) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Each update needs the preceding Revision.
        await writer.items.update({ id, revision: detail.revision, stance });
        // oxlint-disable-next-line eslint/no-await-in-loop -- Observe each persisted Stance before changing it.
        detail = await reader.items.detail({ id });
        expect(detail).toMatchObject({
          stance,
          itemType: "Reference",
          maturity: "raw",
          validity: "unspecified",
          lifecycle: "active",
        });
      }
      await writer.items.update({
        id,
        revision: detail.revision,
        stance: "avoid",
      });
      const avoided = await reader.items.detail({ id });
      expect(
        await safe(
          writer.items.update({
            id,
            revision: detail.revision,
            stance: "preference",
          })
        )
      ).toMatchObject({ error: { code: "CONFLICT" } });
      expect(
        await safe(
          fixture.libraryClient(fixture.otherSession.headers).items.update({
            id,
            revision: avoided.revision,
            stance: "preference",
          })
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      await writer.items.update({
        id,
        revision: avoided.revision,
        title: "Edited example",
      });
      const derived = await writer.items.capture({
        title: "Separate derived Item",
        itemType: "Recipe",
        derivedFromItemId: id,
        content: { kind: "text", text: "A separate approach." },
        collectionIds: [],
      });
      expect(await reader.items.detail({ id })).toMatchObject({
        stance: "avoid",
      });
      expect(await reader.items.detail({ id: derived.id })).toMatchObject({
        stance: "unspecified",
      });
    });

    test("Maturity round trips independently of Lifecycle and Validity", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const created = await writer.items.capture({
        title: "Reviewable Item",
        itemType: "Recipe",
        stance: "preference",
        content: { kind: "text", text: "Review this technical recipe." },
        collectionIds: [],
      });
      expect(created.maturity).toBe("raw");
      expect(await reader.items.detail({ id: created.id })).toMatchObject({
        maturity: "raw",
        lifecycle: "active",
        validity: "unspecified",
      });
      await writer.items.archive({ id: created.id });
      // Validity writes belong to the next phase; seed a non-default value.
      await fixture.db
        .update(item)
        .set({ validity: "verified" })
        .where(eq(item.id, created.id));
      const original = await reader.items.detail({ id: created.id });
      const reviewed = await writer.items.update({
        id: created.id,
        revision: original.revision,
        maturity: "reviewed",
      });
      expect(reviewed.revision).toBe(original.revision + 1);
      const reviewedDetail = await reader.items.detail({ id: created.id });
      // Marking Reviewed records when; returning to Raw clears it below.
      expect(original.reviewedAt).toBeNull();
      expect(reviewedDetail.reviewedAt).not.toBeNull();
      expect(reviewedDetail).toEqual({
        ...original,
        maturity: "reviewed",
        revision: reviewed.revision,
        reviewedAt: reviewedDetail.reviewedAt,
        updatedAt: reviewedDetail.updatedAt,
      });
      const raw = await writer.items.update({
        id: created.id,
        revision: reviewed.revision,
        maturity: "raw",
      });
      expect(raw.revision).toBe(reviewed.revision + 1);
      const rawDetail = await reader.items.detail({ id: created.id });
      expect(rawDetail).toEqual({
        ...original,
        revision: raw.revision,
        updatedAt: rawDetail.updatedAt,
      });
      expect(rawDetail).toMatchObject({
        lifecycle: "archived",
        validity: "verified",
        maturity: "raw",
      });
    });

    test("Maturity writes reject stale revisions, non-owners and Trashed Items", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const created = await writer.items.capture({
        title: "Protected review",
        content: { kind: "text", text: "Do not overwrite a newer review." },
        collectionIds: [],
      });
      const { id, revision } = await reader.items.detail({ id: created.id });
      await writer.items.update({ id, revision, maturity: "reviewed" });
      const reviewed = await reader.items.detail({ id });
      expect(
        await safe(reader.items.update({ id, revision, maturity: "raw" }))
      ).toMatchObject({ error: { code: "CONFLICT" } });
      expect(
        await safe(
          fixture.libraryClient(fixture.otherSession.headers).items.update({
            id,
            revision: reviewed.revision,
            maturity: "raw",
          })
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      expect(await reader.items.detail({ id })).toEqual(reviewed);
      await writer.items.trash({ id });
      const trashed = await reader.items.trashedDetail({ id });
      expect(
        await safe(
          writer.items.update({
            id,
            revision: trashed.revision,
            maturity: "raw",
          })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(await reader.items.trashedDetail({ id })).toEqual(trashed);
      await writer.items.restore({ id });
      expect(await reader.items.detail({ id })).toMatchObject({
        maturity: "reviewed",
        lifecycle: "active",
      });
    });

    test("Owner records Validity and verification evidence independently of other state axes", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { id } = await writer.items.capture({
        title: "Technical verification",
        itemType: "Recipe",
        content: { kind: "text", text: "A technical recipe." },
        collectionIds: [],
      });
      const initial = await reader.items.detail({ id });
      expect(initial).toMatchObject({
        validity: "unspecified",
        verification: null,
        lifecycle: "active",
        maturity: "raw",
      });
      await writer.items.archive({ id });
      const archived = await reader.items.detail({ id });
      await writer.items.update({
        id,
        revision: archived.revision,
        maturity: "reviewed",
      });
      const before = await reader.items.detail({ id });
      const evidence = {
        scope: "Desktop browsers",
        version: "2.4",
        conditions: "Keyboard navigation enabled",
        date: "2026-12-09",
        notes: "Checked the published example.",
      };
      expect(
        await safe(
          writer.items.setValidity({
            id,
            revision: before.revision,
            validity: "verified",
            evidence: { ...evidence, date: "2026-02-31" },
          })
        )
      ).toMatchObject({ error: { code: "BAD_REQUEST" } });
      expect(await reader.items.detail({ id })).toEqual(before);
      await writer.items.setValidity({
        id,
        revision: before.revision,
        validity: "verified",
        evidence,
      });
      const verified = await reader.items.detail({ id });
      expect(verified).toMatchObject({
        validity: "verified",
        lifecycle: "archived",
        maturity: "reviewed",
        revision: before.revision + 1,
        verification: {
          ...evidence,
          origin: "user",
          revision: before.revision,
        },
      });
      expect(
        await safe(
          writer.items.setValidity({
            id,
            revision: before.revision,
            validity: "deprecated",
          })
        )
      ).toMatchObject({ error: { code: "CONFLICT" } });
      expect(
        await safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .items.setValidity({
              id,
              revision: verified.revision,
              validity: "deprecated",
            })
        )
      ).toMatchObject({ error: { code: "FORBIDDEN" } });
      expect(await reader.items.detail({ id })).toEqual(verified);
      await writer.items.setValidity({
        id,
        revision: verified.revision,
        validity: "needs-reverification",
      });
      const pending = await reader.items.detail({ id });
      expect(pending).toMatchObject({
        validity: "needs-reverification",
        verification: null,
        lifecycle: "archived",
        maturity: "reviewed",
      });
      await writer.items.setValidity({
        id,
        revision: pending.revision,
        validity: "deprecated",
      });
      const deprecated = await reader.items.detail({ id });
      expect(deprecated.validity).toBe("deprecated");
      await writer.items.setValidity({
        id,
        revision: deprecated.revision,
        validity: "unspecified",
      });
      const unspecified = await reader.items.detail({ id });
      expect(unspecified).toMatchObject({
        validity: "unspecified",
        lifecycle: "archived",
        maturity: "reviewed",
      });
      await writer.items.trash({ id });
      const trashed = await reader.items.trashedDetail({ id });
      expect(
        await safe(
          writer.items.setValidity({
            id,
            revision: trashed.revision,
            validity: "verified",
            evidence,
          })
        )
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
      expect(await reader.items.trashedDetail({ id })).toEqual(trashed);
    });

    test("technical Content edits require fresh verification and Lifecycle retains both current and retired evidence", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { id } = await writer.items.capture({
        title: "Verified code",
        content: { kind: "code", language: "javascript", text: "return 1;" },
        collectionIds: [],
      });
      const captured = await reader.items.detail({ id });
      await writer.items.update({
        id,
        revision: captured.revision,
        maturity: "reviewed",
      });
      const initial = await reader.items.detail({ id });
      const evidence = {
        scope: "Return a number",
        version: "1",
        conditions: "JavaScript",
        date: "2026-12-09",
        notes: "Checked return value.",
      };
      await writer.items.setValidity({
        id,
        revision: initial.revision,
        validity: "verified",
        evidence,
      });
      const verified = await reader.items.detail({ id });
      const edit = {
        id,
        revision: verified.revision,
        preserveVerification: true,
        content: {
          document: {
            version: 1,
            doc: {
              type: "doc",
              content: [
                {
                  type: "codeBlock",
                  attrs: { language: "javascript" },
                  content: [{ type: "text", text: "return 2;" }],
                },
              ],
            },
          },
          files: [],
        },
      } satisfies Parameters<typeof writer.items.update>[0];
      expect(
        await safe(writer.items.update({ ...edit, revision: initial.revision }))
      ).toMatchObject({ error: { code: "CONFLICT" } });
      expect(await reader.items.detail({ id })).toEqual(verified);
      await writer.items.update(edit);
      const changed = await reader.items.detail({ id });
      expect(changed).toMatchObject({
        validity: "needs-reverification",
        revision: verified.revision + 1,
        verification: null,
        verificationHistory: [
          { ...evidence, origin: "user", revision: initial.revision },
        ],
        content: edit.content.document,
        maturity: verified.maturity,
        lifecycle: verified.lifecycle,
      });
      expect(await safe(writer.items.update(edit))).toMatchObject({
        error: { code: "CONFLICT" },
      });
      expect(await reader.items.detail({ id })).toEqual(changed);
      const newEvidence = {
        scope: "Return the number two",
        version: "2",
        conditions: "JavaScript runtime",
        date: "2026-12-10",
        notes: "Checked the revised return value.",
      };
      const reverify = {
        id,
        revision: changed.revision,
        validity: "verified",
        evidence: newEvidence,
      } as const;
      expect(
        await safe(
          writer.items.setValidity({ ...reverify, revision: verified.revision })
        )
      ).toMatchObject({ error: { code: "CONFLICT" } });
      expect(await reader.items.detail({ id })).toEqual(changed);
      await writer.items.setValidity(reverify);
      const reverified = await reader.items.detail({ id });
      expect(reverified).toMatchObject({
        validity: "verified",
        revision: changed.revision + 1,
        verification: {
          ...newEvidence,
          origin: "user",
          revision: changed.revision,
        },
        maturity: "reviewed",
        lifecycle: "active",
        content: changed.content,
      });
      expect(reverified.verificationHistory).toEqual(
        changed.verificationHistory
      );
      await writer.items.archive({ id });
      const archived = await reader.items.detail({ id });
      expect(archived).toMatchObject({
        lifecycle: "archived",
        maturity: "reviewed",
        validity: "verified",
        verification: reverified.verification,
      });
      expect(archived.verificationHistory).toEqual(
        reverified.verificationHistory
      );
      await writer.items.unarchive({ id });
      const active = await reader.items.detail({ id });
      expect(active).toMatchObject({
        lifecycle: "active",
        maturity: "reviewed",
        validity: "verified",
        verification: reverified.verification,
      });
      expect(active.verificationHistory).toEqual(
        reverified.verificationHistory
      );
    });

    test("title, Tags, Membership and explicitly meaning-preserving prose edits retain verification", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const { design } = await fixture.captureTargets(
        first.headers,
        "Verification membership"
      );
      const { id } = await writer.items.capture({
        title: "Verified prose",
        content: { kind: "text", text: "Return a integar." },
        collectionIds: [],
      });
      const initial = await reader.items.detail({ id });
      const evidence = {
        scope: "Number return",
        version: "1",
        conditions: "JavaScript",
        date: "2026-12-09",
        notes: "Checked.",
      };
      await writer.items.setValidity({
        id,
        revision: initial.revision,
        validity: "verified",
        evidence,
      });
      const verified = await reader.items.detail({ id });
      await writer.items.update({
        id,
        revision: verified.revision,
        title: "Renamed",
        tags: ["number"],
      });
      await writer.collections.addMembership({
        itemId: id,
        collectionId: design.id,
      });
      await writer.collections.removeMembership({
        itemId: id,
        collectionId: design.id,
      });
      const organized = await reader.items.detail({ id });
      expect(organized).toMatchObject({
        title: "Renamed",
        tags: ["number"],
        memberships: [],
        validity: "verified",
        verification: verified.verification,
        verificationHistory: [],
      });
      await writer.items.update({
        id,
        revision: organized.revision,
        stance: "rule",
        scope: "Only this project",
      });
      const rule = await reader.items.detail({ id });
      expect(rule).toMatchObject({
        validity: "verified",
        verification: verified.verification,
        verificationHistory: [],
      });
      await writer.items.update({
        id,
        revision: rule.revision,
        stance: "avoid",
        scope: null,
      });
      const clearedRule = await reader.items.detail({ id });
      expect(clearedRule).toMatchObject({
        stance: "avoid",
        scope: null,
        validity: "verified",
        verification: verified.verification,
        verificationHistory: [],
      });
      await writer.items.update({
        id,
        revision: clearedRule.revision,
        preserveVerification: true,
        content: {
          document: {
            version: 1,
            doc: {
              type: "doc",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Return an integer." }],
                },
              ],
            },
          },
          files: [],
        },
      });
      const corrected = await reader.items.detail({ id });
      expect(corrected).toMatchObject({
        validity: "verified",
        verification: verified.verification,
        verificationHistory: [],
        content: {
          doc: {
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Return an integer." }],
              },
            ],
          },
        },
      });
      await writer.items.update({
        id,
        revision: corrected.revision,
        preserveVerification: true,
        compatibility: "Python",
      });
      expect(await reader.items.detail({ id })).toMatchObject({
        compatibility: "Python",
        validity: "needs-reverification",
        verification: null,
        verificationHistory: [verified.verification],
      });
    });

    test("the owner reinstates the latest evidence that a writing correction retired", async () => {
      const { first } = await fixture.sessions();
      const { items } = fixture.libraryClient(first.headers);
      const { id } = await items.capture({
        title: "Late correction",
        content: { kind: "text", text: "Return a integar." },
        collectionIds: [],
      });
      const verify = async (scope: string) => {
        const { revision } = await items.detail({ id });
        await items.setValidity({
          id,
          revision,
          validity: "verified",
          evidence: {
            scope,
            version: "",
            conditions: "",
            date: "2026-12-09",
            notes: "",
          },
        });
        return await items.detail({ id });
      };
      const edit = async (
        input: Omit<Parameters<typeof items.update>[0], "id" | "revision">
      ) => {
        const { revision } = await items.detail({ id });
        return await items.update({ id, revision, ...input });
      };
      const older = await verify("First check");
      const latest = await verify("Second check");
      const reinstate = (from: typeof latest) => ({
        preserveVerification: true,
        reinstateVerificationRevision: from.verification?.revision,
      });

      expect(await edit({ description: "Returns an integer." })).toMatchObject({
        validity: "needs-reverification",
      });
      const retired = await items.detail({ id });
      expect(retired.verification).toBeNull();
      expect(retired.verificationHistory).toHaveLength(2);

      // Superseded evidence stays in history.
      expect(await edit(reinstate(older))).toMatchObject({
        validity: "needs-reverification",
      });
      expect(await edit(reinstate(latest))).toMatchObject({
        validity: "verified",
      });
      expect(await items.detail({ id })).toMatchObject({
        validity: "verified",
        verification: latest.verification,
        verificationHistory: [older.verification],
      });

      // A technical change rules the evidence out, also once it is undone.
      await edit({ description: "Returns a whole number." });
      await edit({ ...reinstate(latest), compatibility: "Python" });
      expect(await edit(reinstate(latest))).toMatchObject({
        validity: "needs-reverification",
      });
      await edit({ compatibility: null });
      expect(await edit(reinstate(latest))).toMatchObject({
        validity: "needs-reverification",
      });
    });

    test("an Item keeps its Sources editable after links take it past the capture limit", async () => {
      const { first } = await fixture.sessions();
      const { items } = fixture.libraryClient(first.headers);
      const { id } = await items.capture({
        title: "Many Sources",
        content: { kind: "text", text: "Links" },
        collectionIds: [],
        sources: Array.from({ length: 21 }, (_, index) => index)
          .slice(1)
          .map((index) => ({ project: `Project ${index}` })),
      });
      const captured = await items.detail({ id });
      await items.update({
        id,
        revision: captured.revision,
        content: {
          document: {
            ...captured.content,
            doc: {
              ...captured.content.doc,
              content: [
                ...captured.content.doc.content,
                {
                  type: "linkBlock",
                  attrs: { url: "https://example.com/one-more" },
                },
              ],
            },
          },
          files: [],
        },
      });
      const linked = await items.detail({ id });
      expect(linked.sources).toHaveLength(21);
      await items.update({
        id,
        revision: linked.revision,
        sources: Array.from({ length: 21 }, (_, index) => ({
          project: `Renamed ${index}`,
        })),
      });
      const saved = await items.detail({ id });
      expect(saved.sources).toHaveLength(21);
      expect(
        saved.sources.every(
          ({ project }) => project?.startsWith("Renamed") === true
        )
      ).toBe(true);
    });

    test("Library home counts Archived Items in a Space and fills Palette Items past Deprecated ones", async () => {
      const { first } = await fixture.sessions();
      const { collections, items, library } = fixture.libraryClient(
        first.headers
      );
      const space = await collections.create({
        name: `Counted ${crypto.randomUUID()}`,
        parentId: null,
      });
      const capture = async (title: string) =>
        await items.capture({
          title,
          content: { kind: "text", text: title },
          collectionIds: [space.id],
        });
      const kept = await capture("Current recent Item");
      const archived = await capture("Archived counted Item");
      await items.archive({ id: archived.id });
      const trashed = await capture("Trashed uncounted Item");
      await items.trash({ id: trashed.id });
      const spaceItems = async () => {
        const { spaces } = await library.home();
        return spaces.find(({ id }) => id === space.id)?.items;
      };
      const { overview } = await collections.listItems({
        id: space.id,
        page: 0,
      });
      expect(await spaceItems()).toBe(2);
      expect(overview.totalItems).toBe(2);

      for (const index of [1, 2, 3, 4, 5]) {
        // Recent Items are ordered by creation time.
        // oxlint-disable-next-line no-await-in-loop
        const { id } = await capture(`Deprecated recent ${index}`);
        // oxlint-disable-next-line no-await-in-loop
        const { revision } = await items.detail({ id });
        // oxlint-disable-next-line no-await-in-loop
        await items.setValidity({ id, revision, validity: "deprecated" });
      }
      const { recent: labelled } = await library.home();
      expect(labelled[0]?.validity).toBe("deprecated");
      const { recent } = await library.home({ currentOnly: true });
      expect(recent[0]?.id).toBe(kept.id);
      expect(recent.every(({ validity }) => validity !== "deprecated")).toBe(
        true
      );
    });

    test("changed approach text requires reverification without an explicit writing correction", async () => {
      const { first } = await fixture.sessions();
      const { items } = fixture.libraryClient(first.headers);
      const { id } = await items.capture({
        title: "Verified approach",
        content: { kind: "text", text: "Use the original approach." },
        collectionIds: [],
      });
      const initial = await items.detail({ id });
      await items.setValidity({
        id,
        revision: initial.revision,
        validity: "verified",
        evidence: {
          scope: "Original approach",
          version: "1",
          conditions: "",
          date: "2026-12-09",
          notes: "",
        },
      });
      const verified = await items.detail({ id });
      await items.update({
        id,
        revision: verified.revision,
        content: {
          document: {
            version: 1,
            doc: {
              type: "doc",
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", text: "Use a different approach." },
                  ],
                },
              ],
            },
          },
          files: [],
        },
      });
      expect(await items.detail({ id })).toMatchObject({
        validity: "needs-reverification",
        verification: null,
        verificationHistory: [verified.verification],
      });
    });

    test("Content edits preserve canonical attachment metadata when editing or reintroducing references", async () => {
      const { first } = await fixture.sessions();
      const { items } = fixture.libraryClient(first.headers);
      const created = await items.capture({
        title: "Canonical attachments",
        content: [
          { kind: "file", file: new File([fixture.original], "original.bin") },
          { kind: "image", file: new File([legacyImageBytes], "original.png") },
        ],
        collectionIds: [],
      });
      const [file, image] = assetReferences(created.content);
      if (!file || !image) {
        throw new Error("Expected two attachments");
      }
      const initial = await items.detail({ id: created.id });
      // Remove the image, as in an edit that can subsequently be undone.
      const removed = await items.update({
        id: created.id,
        revision: initial.revision,
        content: {
          document: {
            version: 1,
            doc: { type: "doc", content: [{ type: "file", attrs: file }] },
          },
          files: [],
        },
      });
      const result = await items.update({
        id: created.id,
        revision: removed.revision,
        content: {
          document: {
            version: 1,
            doc: {
              type: "doc",
              content: [
                {
                  type: "image",
                  attrs: {
                    ...file,
                    filename: "draft.bin",
                    mediaType: "application/octet-stream",
                    size: 0,
                    relativePath: "new/original.bin",
                    alt: "File description",
                  },
                },
                {
                  type: "blockquote",
                  content: [
                    {
                      type: "file",
                      attrs: {
                        ...image,
                        filename: "draft.png",
                        mediaType: "application/octet-stream",
                        size: 0,
                        relativePath: "new/original.png",
                        alt: "Image description",
                      },
                    },
                  ],
                },
              ],
            },
          },
          files: [],
        },
      });
      const expected: ContentDocument = {
        version: 1,
        doc: {
          type: "doc",
          content: [
            {
              type: "file",
              attrs: {
                ...file,
                relativePath: "new/original.bin",
                alt: "File description",
              },
            },
            {
              type: "blockquote",
              content: [
                {
                  type: "image",
                  attrs: {
                    ...image,
                    relativePath: "new/original.png",
                    alt: "Image description",
                  },
                },
              ],
            },
          ],
        },
      };
      expect(result.content).toEqual(expected);
      const actual = await items.detail({ id: created.id });
      expect(actual.content).toEqual(expected);
    });

    test("Content edits count distinct nested current, retained and uploaded attachments toward the shared limit", async () => {
      const { first } = await fixture.sessions();
      const { items } = fixture.libraryClient(first.headers);
      const created = await items.capture({
        title: "Attachment limit",
        collectionIds: [],
        content: Array.from({ length: 20 }, (_, index) => ({
          kind: "file",
          file: new File(["a"], `file-${index}.txt`),
        })),
      });
      const before = await items.detail({ id: created.id });
      const removed = await items.update({
        id: created.id,
        revision: before.revision,
        content: {
          document: {
            version: 1,
            doc: {
              type: "doc",
              content: [
                {
                  type: "blockquote",
                  content: before.content.doc.content.slice(1),
                },
              ],
            },
          },
          files: [],
        },
      });
      const draftId = crypto.randomUUID();
      const file = new File(["b"], "new.txt");
      const keys = await fixture.storedKeys();
      expect(
        await safe(
          items.update({
            id: created.id,
            revision: removed.revision,
            content: {
              document: {
                version: 1,
                doc: {
                  type: "doc",
                  content: [
                    {
                      type: "blockquote",
                      content: [
                        ...before.content.doc.content,
                        {
                          type: "file",
                          attrs: {
                            assetId: draftId,
                            filename: file.name,
                            mediaType: "text/plain",
                            size: file.size,
                          },
                        },
                      ],
                    },
                  ],
                },
              },
              files: [{ assetId: draftId, file }],
            },
          })
        )
      ).toMatchObject({ error: { code: "BAD_REQUEST" } });
      expect(await fixture.storedKeys()).toEqual(keys);
      const unchanged = await items.detail({ id: created.id });
      expect(unchanged.revision).toBe(removed.revision);
      // A repeated reference does not create a twenty-first distinct file.
      const restored = await items.update({
        id: created.id,
        revision: removed.revision,
        content: {
          document: {
            version: 1,
            doc: {
              type: "doc",
              content: [
                {
                  type: "blockquote",
                  content: [
                    ...before.content.doc.content,
                    ...before.content.doc.content.slice(0, 1),
                  ],
                },
              ],
            },
          },
          files: [],
        },
      });
      expect(restored.revision).toBe(removed.revision + 1);
    });

    test("Content edits replace targeted original bytes and preserve other attachments and Relationships", async () => {
      const { first, second } = await fixture.sessions();
      const writer = fixture.libraryClient(first.headers);
      const reader = fixture.libraryClient(second.headers);
      const originalBytes = new Uint8Array([239, 187, 191, 97, 13, 10]);
      const created = await writer.items.capture({
        title: "Editable source files",
        content: [
          { kind: "file", file: new File([originalBytes], "source.ts") },
          { kind: "file", file: new File([fixture.original], "keep.bin") },
        ],
        collectionIds: [],
      });
      const other = await writer.items.capture({
        title: "Related record",
        content: { kind: "text", text: "Related" },
        collectionIds: [],
      });
      await writer.items.addRelationship({
        sourceItemId: created.id,
        targetItemId: other.id,
        type: "related to",
      });
      const unverified = await reader.items.detail({ id: created.id });
      await writer.items.setValidity({
        id: created.id,
        revision: unverified.revision,
        validity: "verified",
        evidence: {
          scope: "Source file output",
          version: "1",
          conditions: "TypeScript",
          date: "2026-12-09",
          notes: "Checked bytes.",
        },
      });
      const original = await reader.items.detail({ id: created.id });
      const [source, keep] = assetReferences(original.content);
      if (!source || !keep) {
        throw new Error("Expected source and attachment");
      }
      const bytes = new Uint8Array([239, 187, 191, 98, 13, 10]);
      const update = {
        id: original.id,
        revision: original.revision,
        preserveVerification: true,
        content: {
          document: original.content,
          files: [
            { assetId: source.assetId, file: new File([bytes], "source.ts") },
          ],
        },
      };
      const keysBefore = await fixture.storedKeys();
      const failures = new URL("/__test_fail_put", serverEnv.S3_ENDPOINT);
      await fetch(failures, { method: "PUT" });
      try {
        expect(await safe(writer.items.update(update))).toMatchObject({
          error: { code: "INTERNAL_SERVER_ERROR" },
        });
      } finally {
        await fetch(failures, { method: "DELETE" });
      }
      expect(await reader.items.detail({ id: original.id })).toEqual(original);
      expect(await fixture.storedKeys()).toEqual(keysBefore);
      await writer.items.update(update);
      const edited = await reader.items.detail({ id: original.id });
      expect(edited).toMatchObject({
        validity: "needs-reverification",
        verification: null,
        verificationHistory: [original.verification],
      });
      const [replacement, retained] = assetReferences(edited.content);
      expect(replacement?.assetId).not.toBe(source.assetId);
      expect(retained).toEqual(keep);
      expect(edited.relationships).toEqual(original.relationships);
      expect(edited.memberships).toEqual(original.memberships);
      const download = async (id: string) => {
        const response = await downloadAsset(
          new Request(`http://localhost/api/assets/${id}`, {
            headers: second.headers,
          }),
          id
        );
        expect(response.status).toBe(200);
        return new Uint8Array(await response.arrayBuffer());
      };
      if (!replacement) {
        throw new Error("Missing replacement");
      }
      expect(await download(replacement.assetId)).toEqual(bytes);
      expect(await download(keep.assetId)).toEqual(fixture.original);
      const related = await reader.items.detail({ id: other.id });
      expect(
        writer.items.update({
          id: other.id,
          revision: related.revision,
          content: { document: original.content, files: [] },
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      await writer.items.update({
        id: original.id,
        revision: edited.revision,
        content: { document: original.content, files: [] },
      });
      const restored = await reader.items.detail({ id: original.id });
      expect(restored.content).toEqual(original.content);
      expect(await download(source.assetId)).toEqual(originalBytes);
      const newId = crypto.randomUUID();
      const addedBytes = new Uint8Array([65, 10, 66]);
      await writer.items.update({
        id: original.id,
        revision: restored.revision,
        content: {
          document: {
            ...restored.content,
            doc: {
              ...restored.content.doc,
              content: [
                ...restored.content.doc.content,
                {
                  type: "file",
                  attrs: {
                    assetId: newId,
                    filename: "added.txt",
                    mediaType: "text/plain",
                    size: addedBytes.length,
                  },
                },
              ],
            },
          },
          files: [
            { assetId: newId, file: new File([addedBytes], "added.txt") },
          ],
        },
      });
      const expanded = await reader.items.detail({ id: original.id });
      const refs = assetReferences(expanded.content);
      const [originalRef, keepRef, added] = refs;
      expect([originalRef, keepRef]).toEqual([source, keep]);
      if (!added) {
        throw new Error("Missing added attachment");
      }
      expect(added.assetId).not.toBe(newId);
      expect(await download(added.assetId)).toEqual(addedBytes);
    });
    test("search finds stored text, code and metadata once across Memberships", async () => {
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Search uniquecollection"
      );
      const captured = await client.items.capture({
        title: "Search uniquetitle",
        itemType: "Recipe",
        tags: ["uniquetag"],
        collectionIds: [design.id, child.id],
        content: [
          { kind: "text", text: "uniqueprose" },
          {
            kind: "code",
            text: "const uniqueCode = true",
            filename: "unique-inline.ts",
          },
          {
            kind: "file",
            file: new File(["text"], "uniqueattachment.txt", {
              type: "text/plain",
            }),
          },
        ],
        sources: [{ document: "uniquesource" }],
      });
      await client.items.update({
        id: captured.id,
        revision: 0,
        description: "uniquedescription",
      });
      const queries = [
        "uniquetitle",
        "uniquecollection",
        "uniquetag",
        "uniqueprose",
        "uniqueCode",
        "unique-inline.ts",
        "uniqueattachment.txt",
        "uniquesource",
        "uniquedescription",
        "iquepro",
      ];
      const results = await Promise.all(
        queries.map(
          async (query) =>
            await client.search.query({ query, collectionId: design.id })
        )
      );
      for (const result of results) {
        expect(result.items.map(({ id }) => id)).toEqual([captured.id]);
      }
    });
    test("search normalizes dotted Turkish I in titles and metadata while preserving English I and dotless ı", async () => {
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const capture = async (title: string, tags: string[] = []) =>
        await client.items.capture({
          title,
          tags,
          content: { kind: "text", text: "Unicode search fixture" },
          collectionIds: [],
        });
      const dotted = await capture("İstanbul");
      const metadata = await capture("Metadata fixture", ["I\u0307stanbul"]);
      const english = await capture("INDEXABLE");
      const dotless = await capture("ıstanbul");
      const ids = async (query: string) => {
        const result = await client.search.query({ query });
        return result.items.map(({ id }) => id);
      };
      expect(await ids("istanbul")).toEqual([dotted.id, metadata.id]);
      expect(await ids("istan")).toContain(dotted.id);
      expect(await ids("istan")).toContain(metadata.id);
      expect(await ids("istan")).not.toContain(dotless.id);
      expect(await ids("İSTANBUL")).toEqual([dotted.id, metadata.id]);
      expect(await ids("indexable")).toEqual([english.id]);
      expect(await ids("ıstanbul")).toEqual([dotless.id]);
    });
    test("search preserves literal wildcard matches at the normalized document limit", async () => {
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const title = "Document limit";
      const id = crypto.randomUUID();
      const text = `Pre%_limite\u0301 ${"x ".repeat(50_000)} pastdocumentlimit`;
      await fixture.db.insert(item).values({
        id,
        ownerId: fixture.ownerId,
        title,
        content: {
          version: 1,
          doc: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text }] }],
          },
        },
      });

      const literal = await client.search.query({
        query: "%_limité",
        presentation: true,
      });
      expect(literal.items.map((entry) => entry.id)).toEqual([id]);
      expect(literal.facets?.items).toBe(1);
      const beyondLimit = await client.search.query({
        query: "pastdocumentlimit",
      });
      expect(beyondLimit.items).toEqual([]);
    });
    test("search returns validated image previews and excludes stored file bodies and unsaved page text", async () => {
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const record = await client.items.capture({
        title: "Search preview fixture",
        content: [
          {
            kind: "file",
            file: new File(
              [Uint8Array.of(0, 255), "binarybodyonly"],
              "binaryfilenameonly.bin"
            ),
          },
          {
            kind: "file",
            file: new File(["textbodyonly"], "textfilenameonly.txt"),
          },
          {
            kind: "image",
            file: new File([legacyImageBytes], "preview.png"),
          },
        ],
        collectionIds: [],
      });
      const image = assetReferences(record.content).find(
        ({ mediaType }) => mediaType === "image/png"
      );
      if (!image || !("assetId" in image)) {
        throw new Error("Missing captured image");
      }
      const result = await client.search.query({
        query: "textfilenameonly.txt",
      });
      expect(
        result.items.map(({ id, previewAssetId }) => ({ id, previewAssetId }))
      ).toEqual([{ id: record.id, previewAssetId: image.assetId }]);
      const url = "https://93.184.216.34/searchurlonly";
      // Replace only the remote HTTP boundary: the real capture path reads
      // the metadata from an HTML response, while the body is not persisted.
      const remote = spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(
          "<title>remotetitleonly</title><body>remotebodyonly</body>",
          { headers: { "Content-Type": "text/html" } }
        )
      );
      try {
        const link = await client.items.capture({
          title: "Search link fixture",
          content: { kind: "link", url },
          collectionIds: [],
        });
        expect(link.sources).toEqual([
          { url, metadata: { title: "remotetitleonly" } },
        ]);
        const [urlResult, metadataResult] = await Promise.all([
          client.search.query({ query: "searchurlonly" }),
          client.search.query({ query: "remotetitleonly" }),
        ]);
        for (const match of [urlResult, metadataResult]) {
          expect(
            match.items.map(({ id, previewAssetId }) => ({
              id,
              previewAssetId,
            }))
          ).toEqual([{ id: link.id, previewAssetId: null }]);
        }
        for (const excluded of await Promise.all(
          [
            "binarybodyonly",
            "binaryfilenameonly",
            "textbodyonly",
            "remotebodyonly",
          ].map(async (query) => await client.search.query({ query }))
        )) {
          expect(excluded).toEqual({
            items: [],
            collections: [],
            hasNext: false,
          });
        }
        expect(remote).toHaveBeenCalledTimes(1);
      } finally {
        remote.mockRestore();
      }
    });
    test("search names the Items that supersede each result without changing the results", async () => {
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const token = `supersededsearch${crypto.randomUUID().replaceAll("-", "")}`;
      const capture = async (title: string, text = "Successor") =>
        await client.items.capture({
          title,
          content: { kind: "text", text },
          collectionIds: [],
        });
      const oldest = await capture("Three retries", token);
      const middle = await capture("Four retries", token);
      const plain = await capture("Unrelated retries", token);
      // Captured out of order: the current ones lead, then the title decides.
      const archived = await capture("A archived decision");
      const deprecated = await capture("B deprecated decision");
      const later = await capture("Z current decision");
      const earlier = await capture("Y current decision");
      const trashed = await capture("X trashed decision");
      await client.items.archive({ id: archived.id });
      await client.items.setValidity({
        id: deprecated.id,
        revision: 0,
        validity: "deprecated",
      });
      const query = { query: token, presentation: true };
      const before = await client.search.query(query);
      expect(
        before.items.map(({ id, supersededBy, supersededByCount }) => ({
          id,
          supersededBy,
          supersededByCount,
        }))
      ).toEqual(
        [plain, middle, oldest].map(({ id }) => ({
          id,
          supersededBy: [],
          supersededByCount: 0,
        }))
      );
      const supersede = async (sourceItemId: string, targetItemId: string) => {
        await client.items.addRelationship({
          sourceItemId,
          targetItemId,
          type: "supersedes",
        });
      };
      await Promise.all(
        [archived, deprecated, later, earlier, trashed].map(async ({ id }) => {
          await supersede(id, oldest.id);
        })
      );
      await supersede(earlier.id, middle.id);
      await client.items.trash({ id: trashed.id });

      const after = await client.search.query(query);
      const successors = new Map(
        after.items.map((entry) => [
          entry.id,
          {
            titles: entry.supersededBy.map(({ title }) => title),
            count: entry.supersededByCount,
          },
        ])
      );
      expect(successors).toEqual(
        new Map([
          [plain.id, { titles: [], count: 0 }],
          [middle.id, { titles: ["Y current decision"], count: 1 }],
          [
            oldest.id,
            {
              titles: [
                "Y current decision",
                "Z current decision",
                "A archived decision",
              ],
              count: 4,
            },
          ],
        ])
      );
      // Only the new fields differ: order, state, counts and paging stay.
      const withoutSuccessors = (result: typeof before) => ({
        ...result,
        items: result.items.map(
          ({ supersededBy: _by, supersededByCount: _count, ...entry }) => entry
        ),
      });
      expect(withoutSuccessors(after)).toEqual(withoutSuccessors(before));

      await client.items.restore({ id: trashed.id });
      const restored = await client.search.query(query);
      expect(restored.items.find(({ id }) => id === oldest.id)).toMatchObject({
        supersededBy: [
          { id: trashed.id, title: "X trashed decision" },
          { id: earlier.id },
          { id: later.id },
        ],
        supersededByCount: 5,
      });
    });
    test("search scopes direct Memberships and combines independent current-state filters", async () => {
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Search filter subtree"
      );
      const root = await client.collections.create({
        name: "Search isolated scope",
        parentId: null,
      });
      const capture = async (
        title: string,
        collectionIds: string[],
        itemType: "Recipe" | "Note" = "Recipe"
      ) =>
        await client.items.capture({
          title,
          content: { kind: "text", text: "filtertoken" },
          collectionIds,
          itemType,
        });
      const shared = await capture("Shared search result", [
        design.id,
        child.id,
      ]);
      const nested = await capture("Nested search result", [child.id]);
      const outside = await capture("Outside scope", [root.id]);
      const raw = await capture("Raw search result", [design.id], "Note");
      const archived = await capture("Archived search result", [design.id]);
      const deprecated = await capture("Deprecated search result", [design.id]);
      const trashed = await capture("Trashed search result", [design.id]);
      await client.items.archive({ id: archived.id });
      await client.items.setValidity({
        id: deprecated.id,
        revision: 0,
        validity: "deprecated",
      });
      await client.items.trash({ id: trashed.id });
      await client.items.update({
        id: shared.id,
        revision: 0,
        maturity: "reviewed",
        stance: "rule",
      });
      const query = { query: "filtertoken", collectionId: design.id };
      const scoped = await client.search.query(query);
      expect(new Set(scoped.items.map(({ id }) => id))).toEqual(
        new Set([shared.id, nested.id, raw.id])
      );
      const direct = await client.search.query({ ...query, directOnly: true });
      expect(new Set(direct.items.map(({ id }) => id))).toEqual(
        new Set([shared.id, raw.id])
      );
      const filtered = await client.search.query({
        ...query,
        itemType: "Recipe",
        origin: "user",
        maturity: "reviewed",
        validity: "unspecified",
        stance: "rule",
      });
      expect(filtered.items).toMatchObject([
        {
          id: shared.id,
          maturity: "reviewed",
          stance: "rule",
          origin: "user",
        },
      ]);
      expect(filtered.items[0]?.memberships.map((entry) => entry.path)).toEqual(
        ["Design", "Design / Search filter subtree"]
      );
      const all = await client.search.query({ query: "filtertoken" });
      expect(all.items.map(({ id }) => id)).toContain(outside.id);
      const agentOnly = await client.search.query({
        query: "filtertoken",
        origin: "agent",
      });
      expect(agentOnly.items).toEqual([]);
      const errors = await Promise.all([
        safe(
          client.search.query({
            query: "filtertoken",
            collectionId: crypto.randomUUID(),
          })
        ),
        safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .search.query({ query: "filtertoken" })
        ),
        safe(
          fixture
            .libraryClient(new Headers())
            .search.query({ query: "filtertoken" })
        ),
      ]);
      expect(errors).toMatchObject([
        { error: { code: "NOT_FOUND" } },
        { error: { code: "FORBIDDEN" } },
        { error: { code: "UNAUTHORIZED" } },
      ]);
    });
    test("search includes Archived and Deprecated independently, but never Trash", async () => {
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const scope = await client.collections.create({
        name: "History matrix",
        parentId: null,
      });
      const child = await client.collections.create({
        name: "History nested",
        parentId: scope.id,
      });
      const capture = async (title: string, collectionIds = [scope.id]) =>
        await client.items.capture({
          title,
          content: { kind: "text", text: "historymatrix" },
          collectionIds,
        });
      const current = await capture("Current");
      const archived = await capture("Archived", [scope.id, child.id]);
      const deprecated = await capture("Deprecated", [child.id]);
      const both = await capture("Archived and Deprecated");
      const trash = await capture("Trashed");
      const historicTrash = await capture("Trashed history");
      await Promise.all(
        [deprecated, both, historicTrash].map(
          async ({ id }) =>
            await client.items.setValidity({
              id,
              revision: 0,
              validity: "deprecated",
            })
        )
      );
      await Promise.all(
        [archived, both, historicTrash].map(async ({ id }) => {
          await client.items.archive({ id });
        })
      );
      await Promise.all(
        [trash, historicTrash].map(async ({ id }) => {
          await client.items.trash({ id });
        })
      );
      const query = { query: "historymatrix", collectionId: scope.id };
      const cases = [
        {
          filters: {},
          expected: [current.id],
        },
        {
          filters: { includeArchived: true },
          expected: [current.id, archived.id],
        },
        {
          filters: { includeDeprecated: true },
          expected: [current.id, deprecated.id],
        },
        {
          filters: { includeArchived: true, includeDeprecated: true },
          expected: [current.id, archived.id, deprecated.id, both.id],
        },
        {
          filters: {
            includeArchived: true,
            includeDeprecated: true,
            directOnly: true,
          },
          expected: [current.id, archived.id, both.id],
        },
      ];
      const results = await Promise.all(
        cases.map(
          async ({ filters }) =>
            await client.search.query({ ...query, ...filters })
        )
      );
      expect(
        results.map(({ items }) => new Set(items.map(({ id }) => id)))
      ).toEqual(cases.map(({ expected }) => new Set(expected)));
      expect(results.map(({ items }) => items.length)).toEqual(
        cases.map(({ expected }) => expected.length)
      );
      const globalResults = await Promise.all(
        cases
          .slice(0, 4)
          .map(
            async ({ filters }) =>
              await client.search.query({ query: query.query, ...filters })
          )
      );
      expect(
        globalResults.map(({ items }) => new Set(items.map(({ id }) => id)))
      ).toEqual(cases.slice(0, 4).map(({ expected }) => new Set(expected)));
      const history = await client.search.query({
        ...query,
        includeArchived: true,
        includeDeprecated: true,
      });
      // History switches widen the search, so Collection hits stay.
      const named = { query: scope.name };
      const plain = await client.search.query(named);
      const widened = await client.search.query({
        ...named,
        includeArchived: true,
        includeDeprecated: true,
      });
      expect(plain.collections).not.toEqual([]);
      expect(widened.collections).toEqual(plain.collections);
      const deprecatedOnly = await client.search.query({
        ...query,
        validity: "deprecated",
        includeArchived: true,
        includeDeprecated: true,
      });
      expect(new Set(deprecatedOnly.items.map(({ id }) => id))).toEqual(
        new Set([deprecated.id, both.id])
      );
      const implicitDeprecatedHistory = await client.search.query({
        ...query,
        validity: "deprecated",
        includeArchived: true,
      });
      expect(implicitDeprecatedHistory.items).toEqual(deprecatedOnly.items);
      expect(history.items.find(({ id }) => id === archived.id)).toMatchObject({
        lifecycle: "archived",
        validity: "unspecified",
      });
      expect(
        history.items.find(({ id }) => id === deprecated.id)
      ).toMatchObject({
        lifecycle: "active",
        validity: "deprecated",
      });
      expect(history.items.find(({ id }) => id === both.id)).toMatchObject({
        lifecycle: "archived",
        validity: "deprecated",
      });
    });
    test("search pages are bounded and stable, reflect edits and Collection renames, and distinguish no matches", async () => {
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const scope = await client.collections.create({
        name: "Search paging collection",
        parentId: null,
      });
      const captured = await Promise.all(
        Array.from(
          { length: 27 },
          async (_, i) =>
            await client.items.capture({
              title: `Page record ${i}`,
              collectionIds: [scope.id],
              content: { kind: "text", text: "paginationword" },
            })
        )
      );
      const query = { query: "paginationword", collectionId: scope.id };
      const firstPage = await client.search.query(query);
      const secondPage = await client.search.query({ ...query, page: 1 });
      expect(firstPage.items).toHaveLength(24);
      expect(firstPage.hasNext).toBe(true);
      expect(secondPage.items).toHaveLength(3);
      expect(secondPage.hasNext).toBe(false);
      expect(
        new Set([...firstPage.items, ...secondPage.items].map(({ id }) => id))
      ).toEqual(new Set(captured.map(({ id }) => id)));
      expect(await client.search.query(query)).toEqual(firstPage);
      const [record] = captured;
      if (!record) {
        throw new Error("Missing search fixture");
      }
      await client.items.update({
        id: record.id,
        revision: 0,
        title: "Fresh uniquepaginationtitle",
      });
      const renamed = await client.search.query({
        query: "uniquepaginationtitle",
      });
      expect(renamed.items.map(({ id }) => id)).toEqual([record.id]);
      await client.collections.rename({
        id: scope.id,
        name: "Renamedsearchcollection",
      });
      const newCollection = await client.search.query({
        query: "Renamedsearchcollection",
      });
      expect(newCollection.collections).toMatchObject([
        {
          collectionId: scope.id,
          name: "Renamedsearchcollection",
          path: "Renamedsearchcollection",
        },
      ]);
      expect(newCollection.items).toHaveLength(24);
      expect(
        await client.search.query({ query: "Search paging collection" })
      ).toEqual({ items: [], collections: [], hasNext: false });
      expect(
        await client.search.query({ query: "absolutelynomatches" })
      ).toEqual({ items: [], collections: [], hasNext: false });
    });
    test("search matches words across fields and paths, ranks titles first and suggests a correction", async () => {
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const space = await client.collections.create({
        name: "Rankspace",
        parentId: null,
      });
      const child = await client.collections.create({
        name: "Rankforms",
        parentId: space.id,
      });
      const capture = async (title: string, text: string, tags?: string[]) =>
        await client.items.capture({
          title,
          tags,
          collectionIds: [child.id],
          content: { kind: "text", text },
        });
      const titled = await capture("Rankword", "First");
      const prefixed = await capture("Rankword checklist", "Second");
      const tagged = await capture("Something else", "Third", ["rankword"]);
      const inContent = await capture("Another one", "Mentions rankword");
      const found = async (query: string) => {
        const { items } = await client.search.query({ query });
        return items.map(({ id }) => id);
      };
      expect(await found("rankword")).toEqual([
        titled.id,
        prefixed.id,
        tagged.id,
        inContent.id,
      ]);
      // A title word, a Content word and a Collection name.
      expect(await found("second rankforms checklist")).toEqual([prefixed.id]);
      expect(await found("second rankforms missingword")).toEqual([]);
      const byPath = await client.search.query({
        query: "Rankspace / Rankforms",
      });
      expect(
        byPath.collections.map(({ collectionId }) => collectionId)
      ).toEqual([child.id]);
      const byName = await client.search.query({ query: "rankforms" });
      expect(byName.collections[0]?.collectionId).toBe(child.id);
      const typo = await client.search.query({ query: "rankwrod" });
      expect(typo).toMatchObject({
        items: [],
        collections: [],
        suggestion: "rankword",
      });
      const partly = await client.search.query({ query: "rankword zzqqxxyy" });
      expect(partly.suggestion).toBe("rankword");
      const unknown = await client.search.query({ query: "zzqqxxyy" });
      expect(unknown.suggestion).toBeUndefined();
    });
    test("search preserves visible words across rich formatting and finds saved Source metadata", async () => {
      const { first } = await fixture.sessions();
      const client = fixture.libraryClient(first.headers);
      const record = await client.items.capture({
        title: "Rich formatting search",
        content: {
          document: {
            version: 1,
            doc: {
              type: "doc",
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", text: "Örnek" },
                    {
                      type: "text",
                      text: "bileşen",
                      marks: [{ type: "bold" }],
                    },
                    { type: "text", text: " 100% unique" },
                  ],
                },
              ],
            },
          },
          files: [],
        },
        collectionIds: [],
      });
      const result = await client.search.query({ query: "örnekbileşen" });
      expect(result.items.map(({ id }) => id)).toEqual([record.id]);
      const literal = await client.search.query({ query: "%" });
      expect(literal.items.map(({ id }) => id)).toContain(record.id);
      const hidden = await client.search.query({ query: "Legacy source" });
      expect(hidden.items).toEqual([]);
      await client.items.unarchive({ id: legacyItemId });
      const source = await client.search.query({
        query: "Legacy source",
        origin: "agent:Codex",
      });
      expect(source.items.map(({ id }) => id)).toContain(legacyItemId);
      expect(await client.search.origins()).toContain("agent:Codex");
    });
    test("an Agent stages a complete private batch with preserved relative paths", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { credential } = await owner.agentAccess.create({
        name: "Batch upload Agent",
        read: false,
        create: true,
      });
      const files = [new File(["fixture bytes"], "example.txt")];
      await withAgentClient(credential, async (_agent, origin) => {
        const keysBefore = await fixture.storedKeys();
        const invalid = await requestAgentUpload(
          origin,
          credential,
          ["../example.txt"],
          files
        );
        expect(invalid.status).toBe(400);
        expect(await fixture.storedKeys()).toEqual(keysBefore);
        const response = await requestAgentUpload(
          origin,
          credential,
          ["recipes/example.txt"],
          files
        );
        expect(response.status).toBe(201);
        const batch = uploadedBatch.parse(await response.json());
        expect(batch.attachments).toMatchObject([
          { relativePath: "recipes/example.txt" },
        ]);
        const [attachment] = z
          .tuple([uploadedBatch.shape.attachments.element])
          .parse(batch.attachments);
        expect(await fixture.storedKeys()).toContain(attachment.assetId);
        const ownerGet = await fetch(
          new URL(`/api/assets/${attachment.assetId}`, origin),
          {
            headers: first.headers,
          }
        );
        expect(ownerGet.status).toBe(404);
      });
    });
    test("pre-existing Agent Items retain editability only when the persisted evidence allows it", async () => {
      await withAgentClient(fixture.history.credential, async (agent) => {
        const revise = async (id: string, revision: number) =>
          await agent.callTool({
            name: "revise_item",
            arguments: { id, revision, title: "Updated historical recipe" },
          });
        const { untouched, revisedByOwner, nonDefaultState, absentConnection } =
          fixture.historicalItems;
        const revised = await revise(untouched, 0);
        expect(revised.structuredContent).toEqual({
          id: untouched,
          revision: 1,
        });
        expectMcpToolError(await revise(revisedByOwner, 2), "ITEM_LOCKED");
        expectMcpToolError(await revise(nonDefaultState, 0), "ITEM_LOCKED");
        expectMcpToolError(await revise(absentConnection, 0), "NOT_FOUND");
      });
    });
    test("an Agent revises its own Item once for each Revision", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { credential } = await owner.agentAccess.create({
        name: "Revision Agent",
        create: true,
        read: true,
      });
      await withAgentClient(credential, async (agent) => {
        const created = await agent.callTool({
          name: "create_item",
          arguments: {
            title: "Revision race recipe",
            content: [{ kind: "text", text: "Original instructions" }],
          },
        });
        const { id } = z
          .object({ id: z.uuid() })
          .parse(created.structuredContent);
        const { tools } = await agent.listTools();
        expect(tools.map(({ name }) => name)).toContain("revise_item");
        expect(created.structuredContent).toMatchObject({ revision: 0 });
        const send = async (description: string) =>
          await agent.callTool({
            name: "revise_item",
            arguments: { id, revision: 0, agentDescription: description },
          });
        const results = await Promise.all([
          send("First revision"),
          send("Second revision"),
        ]);
        expect(
          results
            .filter((result) => result.isError !== true)
            .map((result) => result.structuredContent)
        ).toEqual([{ id, revision: 1 }]);
        const failure = results.find((result) => result.isError === true);
        expectMcpToolError(failure, "STALE_REVISION");
        const current = await owner.items.detail({ id });
        expect(current.revision).toBe(1);
        expect(current.agentDescriptionOrigin).toStartWith("agent:");
        expect(current.agentDescription).toBe(
          results[0]?.isError === true ? "Second revision" : "First revision"
        );
        const search = await owner.search.query({
          query: "Revision race recipe",
        });
        expect(search.items.map((entry) => entry.id)).toEqual([id]);
        expectMcpToolError(await send("A stale retry"), "STALE_REVISION");

        const [ownerRevision, agentRevision] = await Promise.all([
          safe(
            owner.items.update({
              id,
              revision: 1,
              title: "Concurrent owner title",
            })
          ),
          agent.callTool({
            name: "revise_item",
            arguments: { id, revision: 1, title: "Concurrent Agent title" },
          }),
        ]);
        const afterRace = await owner.items.detail({ id });
        expect(afterRace.revision).toBe(2);
        if (ownerRevision.isSuccess) {
          expectMcpToolError(agentRevision, "ITEM_LOCKED");
          expect(afterRace.title).toBe("Concurrent owner title");
        } else {
          expect(ownerRevision.error).toMatchObject({ code: "CONFLICT" });
          expect(agentRevision.structuredContent).toEqual({ id, revision: 2 });
          expect(afterRace.title).toBe("Concurrent Agent title");
        }
      });
    });
    test("owner Item changes permanently close Agent edits even after restoring the original state", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Owner Membership lock"
      );
      const { credential } = await owner.agentAccess.create({
        name: "Owner lock Agent",
        create: true,
        read: false,
      });
      const ownerChanges = {
        metadata: async (id: string) => {
          await owner.items.update({
            id,
            revision: 0,
            title: "Owner title",
            notes: "Owner's notes",
            stance: "rule",
          });
        },
        content: async (id: string) => {
          const { content } = await owner.items.detail({ id });
          const document = {
            ...content,
            doc: {
              ...content.doc,
              content: [
                ...content.doc.content,
                {
                  type: "paragraph" as const,
                  content: [
                    { type: "text" as const, text: "Owner instructions" },
                  ],
                },
              ],
            },
          };
          await owner.items.update({
            id,
            revision: 0,
            content: { document, files: [] },
          });
        },
        membershipAdd: async (id: string) => {
          await owner.collections.addMembership({
            itemId: id,
            collectionId: child.id,
          });
        },
        membershipRemove: async (id: string) => {
          await owner.collections.removeMembership({
            itemId: id,
            collectionId: design.id,
          });
        },
        maturity: async (id: string) => {
          const { revision } = await owner.items.update({
            id,
            revision: 0,
            maturity: "reviewed",
          });
          await owner.items.update({ id, revision, maturity: "raw" });
        },
        validity: async (id: string) => {
          await owner.items.setValidity({
            id,
            revision: 0,
            validity: "deprecated",
          });
        },
        archive: async (id: string) => {
          await owner.items.archive({ id });
          await owner.items.unarchive({ id });
        },
        trash: async (id: string) => {
          await owner.items.trash({ id });
          await owner.items.restore({ id });
        },
      };
      await withAgentClient(credential, async (agent) => {
        for (const [name, mutate] of Object.entries(ownerChanges)) {
          // Each mutation must independently close a fresh Item.
          // oxlint-disable-next-line no-await-in-loop
          const created = await agent.callTool({
            name: "create_item",
            arguments: {
              title: `Owner lock ${name}`,
              collectionId: design.id,
              content: [{ kind: "text", text: "Agent instructions" }],
            },
          });
          const { id } = z
            .object({ id: z.uuid() })
            .parse(created.structuredContent);
          // oxlint-disable-next-line no-await-in-loop
          await mutate(id);
          // oxlint-disable-next-line no-await-in-loop
          const current = await owner.items.detail({ id });
          expect(current).toMatchObject({
            lifecycle: "active",
            maturity: "raw",
          });
          // oxlint-disable-next-line no-await-in-loop
          const rejected = await agent.callTool({
            name: "revise_item",
            arguments: {
              id,
              revision: current.revision,
              title: "Agent overwrite",
            },
          });
          expectMcpToolError(rejected, "ITEM_LOCKED");
          // oxlint-disable-next-line no-await-in-loop
          expect(await owner.items.detail({ id })).toEqual(current);
        }
      });
    });
    test("deleting a Collection closes Agent edits without changing the Item Revision", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Agent memberships removed with their Collection"
      );
      const { credential } = await owner.agentAccess.create({
        name: "Removed Membership Agent",
        create: true,
        read: false,
      });
      await withAgentClient(credential, async (agent) => {
        const created = await agent.callTool({
          name: "create_item",
          arguments: {
            title: "Agent recipe in a Collection subtree",
            collectionIds: [design.id, child.id],
            content: [{ kind: "text", text: "Agent recipe" }],
          },
        });
        const { id, revision } = z
          .object({ id: z.uuid(), revision: z.number() })
          .parse(created.structuredContent);
        const before = await owner.items.detail({ id });
        const impact = await owner.collections.deleteImpact({ id: child.id });
        expect(impact.itemCount).toBe(1);
        await owner.collections.delete({ id: child.id, ...impact });
        expect(await owner.items.detail({ id })).toEqual({
          ...before,
          agentEditLocked: true,
          memberships: before.memberships.filter(
            ({ collectionId }) => collectionId === design.id
          ),
        });
        expectMcpToolError(
          await agent.callTool({
            name: "revise_item",
            arguments: { id, revision, title: "Overwritten recipe" },
          }),
          "ITEM_LOCKED"
        );
      });
    });
    test("Agent revision requires the creator, current create permission, and owner-scoped Item and Collection IDs", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Agent revision membership boundaries"
      );
      const creator = await owner.agentAccess.create({
        name: "Creator Agent",
        read: true,
        create: true,
      });
      const other = await owner.agentAccess.create({
        name: "Other revision Agent",
        read: true,
        create: true,
      });
      const ownerItem = await owner.items.capture({
        title: "Owner revision rule",
        notes: "Keep this note",
        stance: "rule",
        collectionIds: [],
        content: { kind: "text", text: "Owner instructions" },
      });
      const foreignItemId = crypto.randomUUID();
      const foreignCollectionId = crypto.randomUUID();
      await fixture.db.insert(collection).values({
        id: foreignCollectionId,
        ownerId: fixture.otherId,
        name: "Foreign revision destination",
      });
      await fixture.db.insert(item).values({
        id: foreignItemId,
        ownerId: fixture.otherId,
        title: "Foreign revision Item",
        content: ownerItem.content,
        createdByConnectionId: creator.connection.id,
        origin: "agent:Creator Agent",
      });
      await withAgentClient(creator.credential, async (agent) => {
        const created = await agent.callTool({
          name: "create_item",
          arguments: {
            title: "Creator's recipe",
            collectionId: design.id,
            content: [{ kind: "text", text: "Original recipe" }],
          },
        });
        const { id } = z
          .object({ id: z.uuid() })
          .parse(created.structuredContent);
        const args = { id, revision: 0, title: "Agent edit" };
        const revise = async (patch: Record<string, unknown>) =>
          await agent.callTool({
            name: "revise_item",
            arguments: { ...args, ...patch },
          });
        await withAgentClient(other.credential, async (otherAgent) => {
          expectMcpToolError(
            await otherAgent.callTool({ name: "revise_item", arguments: args }),
            "FORBIDDEN"
          );
        });
        expectMcpToolError(await revise({ id: ownerItem.id }), "FORBIDDEN");
        expectMcpToolError(await revise({ id: foreignItemId }), "NOT_FOUND");
        expectMcpToolError(
          await revise({ notes: "Overwrite owner notes" }),
          "BAD_REQUEST"
        );
        expectMcpToolError(
          await revise({ validity: "verified" }),
          "BAD_REQUEST"
        );
        expectMcpToolError(
          await revise({ collectionIds: [child.id, child.id] }),
          "BAD_REQUEST"
        );
        expectMcpToolError(
          await revise({ collectionIds: [child.id, foreignCollectionId] }),
          "NOT_FOUND"
        );
        expectMcpToolError(
          await revise({ collectionIds: [crypto.randomUUID()] }),
          "NOT_FOUND"
        );
        expect(await owner.items.detail({ id })).toMatchObject({
          revision: 0,
          title: "Creator's recipe",
          memberships: [{ collectionId: design.id }],
        });
        expect(await owner.items.detail({ id: ownerItem.id })).toMatchObject({
          revision: 0,
          notes: "Keep this note",
          stance: "rule",
        });
        // Re-adding the same Membership changes neither the Revision nor edit access.
        await owner.collections.addMembership({
          itemId: id,
          collectionId: design.id,
        });
        const unfiled = await revise({ collectionIds: [] });
        expect(unfiled.structuredContent).toEqual({ id, revision: 1 });
        const inbox = await everyPage(owner.items.inbox);
        expect(inbox.map((entry) => entry.id)).toContain(id);
        await owner.agentAccess.update({
          id: creator.connection.id,
          read: true,
          create: false,
        });
        expectMcpToolError(await revise({ revision: 1 }), "FORBIDDEN");
        await owner.agentAccess.revoke({ id: creator.connection.id });
        const [revoked] = await Promise.allSettled([revise({ revision: 1 })]);
        expect(revoked?.status).toBe("rejected");
        const reason: unknown =
          revoked?.status === "rejected" ? revoked.reason : undefined;
        expect(reason).toBeInstanceOf(Error);
        expect(reason instanceof Error && reason.message).toContain(
          "Unauthorized"
        );
        expect(await owner.items.detail({ id })).toMatchObject({
          revision: 1,
          title: "Agent edit",
        });
      });
    });
    test("Agent reads image-bound Region Comments, cannot write them, and loses revision access after owner intervention", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const destination = await owner.collections.create({
        name: "Agent preview package",
        parentId: null,
      });
      const { credential } = await owner.agentAccess.create({
        name: "Region Comment Agent",
        read: true,
        create: true,
      });
      await withAgentClient(credential, async (agent, origin) => {
        const { tools } = await agent.listTools();
        expect(
          tools.find(({ name }) => name === "read_item")?.description
        ).toContain("top-left");
        expect(tools.map(({ name }) => name)).not.toContain(
          "save_region_comment"
        );
        expect(tools.map(({ name }) => name)).not.toContain(
          "delete_region_comment"
        );

        const png = await sharp({
          create: { width: 32, height: 24, channels: 3, background: "#346598" },
        })
          .png()
          .toBuffer();
        const filenames = ["dashboard.png", "another-dashboard.png"];
        const uploaded = await requestAgentUpload(
          origin,
          credential,
          filenames,
          filenames.map(
            (name) =>
              new File([new Uint8Array(png)], name, { type: "image/png" })
          )
        );
        expect(uploaded.status).toBe(201);
        const { uploadBatchId, attachments } = uploadedBatch.parse(
          await uploaded.json()
        );
        const [{ assetId }, { assetId: otherAssetId }] = z
          .tuple([
            uploadedBatch.shape.attachments.element,
            uploadedBatch.shape.attachments.element,
          ])
          .parse(attachments);
        const createArgs = {
          title: "New Agent dashboard",
          itemType: "Reusable Part",
          collectionId: destination.id,
          uploadBatchId,
          content: [
            { kind: "attachment", assetId },
            { kind: "attachment", assetId: otherAssetId },
          ],
        };
        const region = { x: 0.125, y: 0.25, width: 0.375, height: 0.25 };
        const secondRegion = { x: 0.625, y: 0.5, width: 0.25, height: 0.5 };
        const agentComment = {
          assetId,
          region,
          text: "An Agent cannot author this",
        };
        expectMcpToolError(
          await agent.callTool({
            name: "create_item",
            arguments: { ...createArgs, regionComments: [agentComment] },
          }),
          "BAD_REQUEST"
        );
        const created = await agent.callTool({
          name: "create_item",
          arguments: createArgs,
        });
        const { id } = z
          .object({ id: z.uuid() })
          .parse(created.structuredContent);
        const revise = async (
          revision: number,
          patch: Record<string, unknown> = {}
        ) =>
          await agent.callTool({
            name: "revise_item",
            arguments: { id, revision, title: "Agent dashboard", ...patch },
          });
        expectMcpToolError(
          await revise(0, { regionComments: [agentComment] }),
          "BAD_REQUEST"
        );
        const revised = await revise(0, { summary: "Agent preview summary" });
        expect(revised.structuredContent).toEqual({
          id,
          revision: 1,
        });

        const [saved, conflicting] = await Promise.allSettled([
          owner.items.saveRegionComment({
            itemId: id,
            assetId,
            revision: 1,
            region,
            text: "Use a short summary",
          }),
          owner.items.saveRegionComment({
            itemId: id,
            assetId,
            revision: 1,
            region,
            text: "Use a concise summary",
          }),
        ]);
        const success = [saved, conflicting].find(
          (result) => result.status === "fulfilled"
        );
        const failure = [saved, conflicting].find(
          (result) => result.status === "rejected"
        );
        expect(failure).toMatchObject({ reason: { code: "CONFLICT" } });
        if (!success) {
          throw new Error("A Region Comment must have been saved");
        }
        const firstComment = success.value;

        const wrongAssetEdit = owner.items.saveRegionComment({
          itemId: id,
          assetId: otherAssetId,
          commentId: firstComment.id,
          revision: 2,
          region,
          text: "Wrong image",
        });
        expect(await safe(wrongAssetEdit)).toMatchObject({
          error: { code: "NOT_FOUND" },
        });
        const secondComment = await owner.items.saveRegionComment({
          itemId: id,
          assetId,
          revision: 2,
          region: secondRegion,
          text: "Keep the chart visible",
        });
        const edited = await owner.items.saveRegionComment({
          itemId: id,
          assetId,
          commentId: firstComment.id,
          revision: 3,
          region,
          text: "Keep a short summary at the top",
        });

        const read = await agent.callTool({
          name: "read_item",
          arguments: { id },
        });
        expect(read.isError).not.toBe(true);
        expect(read.structuredContent).toMatchObject({
          revision: 4,
          stance: "unspecified",
          maturity: "raw",
          validity: "unspecified",
          assets: [
            { assetId, filename: filenames[0] },
            { assetId: otherAssetId, filename: filenames[1] },
          ],
          regionComments: [
            {
              id: firstComment.id,
              assetId,
              region,
              text: "Keep a short summary at the top",
            },
            {
              id: secondComment.id,
              assetId,
              region: secondRegion,
              text: "Keep the chart visible",
            },
          ],
        });
        const detail = await owner.items.detail({ id });
        expect(detail.regionComments).toEqual([edited, secondComment]);
        expectMcpToolError(
          await revise(4, {
            regionComments: [{ ...agentComment, id: edited.id }],
          }),
          "BAD_REQUEST"
        );
        expectMcpToolError(await revise(4), "ITEM_LOCKED");

        const response = await fetch(
          new URL(`/api/agent/items/${id}/assets/${assetId}`, origin),
          {
            headers: { Authorization: `Bearer ${credential}` },
          }
        );
        expect(response.status).toBe(200);
        expect(Buffer.from(await response.arrayBuffer())).toEqual(png);

        // A removed Agent asset remains attributed even when no Region Comment references it.
        const [currentImage] = detail.content.doc.content;
        if (currentImage?.type !== "image") {
          throw new Error("Missing Agent preview");
        }
        await owner.items.update({
          id,
          revision: detail.revision,
          title: "Owner dashboard",
          content: {
            document: {
              version: 1,
              doc: { type: "doc", content: [currentImage] },
            },
            files: [],
          },
        });
        const { manifest, entryNames } = await readPackageManifest(
          await requestPackage(first.headers, destination.id)
        );
        const exported = manifest.items.find((entry) => entry.id === id);
        const { agentAssetIds, staticPreviewAssetIds } = z
          .object({
            agentAssetIds: z.tuple([z.uuid(), z.uuid()]),
            staticPreviewAssetIds: z.tuple([z.uuid()]),
            agentRevisedAt: z.iso.datetime(),
          })
          .parse(exported);
        expect(exported).toMatchObject({
          title: "Owner dashboard",
          agentTitle: "Agent dashboard",
          agentSummary: "Agent preview summary",
          agentRevisionFiles: [],
          agentEditLocked: true,
          content: {
            doc: { content: [{ attrs: { assetId: agentAssetIds[0] } }] },
          },
        });
        expect(staticPreviewAssetIds).toEqual([agentAssetIds[0]]);
        expect(agentAssetIds).not.toContain(assetId);
        expect(agentAssetIds).not.toContain(otherAssetId);
        expect(
          entryNames.filter((name) => name.endsWith("/original.png"))
        ).toHaveLength(2);
      });
    });

    test("the owner deletes one Region Comment and can put it back in its place", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const png = await sharp({
        create: { width: 32, height: 24, channels: 3, background: "#346598" },
      })
        .png()
        .toBuffer();
      const { id, content } = await owner.items.capture({
        title: "Commented image",
        collectionIds: [],
        content: {
          kind: "image",
          file: new File([new Uint8Array(png)], "dashboard.png", {
            type: "image/png",
          }),
        },
      });
      const [image] = assetReferences(content);
      if (!image) {
        throw new Error("Missing image");
      }
      const { assetId } = image;
      const region = { x: 0.125, y: 0.25, width: 0.375, height: 0.25 };
      const on = { itemId: id, assetId };
      const { revision } = await owner.items.detail({ id });
      const removed = await owner.items.saveRegionComment({
        ...on,
        revision,
        region,
        text: "Delete me",
      });
      const kept = await owner.items.saveRegionComment({
        ...on,
        revision: revision + 1,
        region,
        text: "Keep me",
      });
      const before = await owner.items.detail({ id });
      const input = {
        ...on,
        commentId: removed.id,
        revision: before.revision,
      };
      const failures = await Promise.all([
        safe(
          fixture.libraryClient(new Headers()).items.deleteRegionComment(input)
        ),
        safe(
          fixture
            .libraryClient(fixture.otherSession.headers)
            .items.deleteRegionComment(input)
        ),
        safe(
          owner.items.deleteRegionComment({ ...input, revision: revision + 1 })
        ),
        safe(
          owner.items.deleteRegionComment({
            ...input,
            assetId: crypto.randomUUID(),
          })
        ),
        safe(
          owner.items.deleteRegionComment({
            ...input,
            commentId: crypto.randomUUID(),
          })
        ),
      ]);
      expect(failures).toMatchObject([
        { error: { code: "UNAUTHORIZED" } },
        { error: { code: "FORBIDDEN" } },
        { error: { code: "CONFLICT" } },
        { error: { code: "NOT_FOUND" } },
        { error: { code: "NOT_FOUND" } },
      ]);
      expect(await owner.items.detail({ id })).toEqual(before);

      const deleted = await owner.items.deleteRegionComment(input);
      expect(deleted).toMatchObject(removed);
      const after = await owner.items.detail({ id });
      expect(after).toEqual({
        ...before,
        regionComments: [kept],
        revision: before.revision + 1,
        updatedAt: after.updatedAt,
        agentEditLocked: true,
      });
      const original = await downloadAsset(
        fixture.fileRequest(first.headers),
        assetId
      );
      expect(Buffer.from(await original.arrayBuffer())).toEqual(png);

      await owner.items.saveRegionComment({
        ...on,
        revision: after.revision,
        region: deleted.region,
        text: deleted.text,
        createdRevision: deleted.createdRevision,
      });
      const restored = await owner.items.detail({ id });
      expect(
        restored.regionComments.map(({ text, region: saved }) => ({
          text,
          region: saved,
        }))
      ).toEqual([
        { text: "Delete me", region },
        { text: "Keep me", region },
      ]);
    });

    test("authorized MCP reads the original Reusable Part template and its variable definitions", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { credential } = await owner.agentAccess.create({
        name: "Read-only Template Agent",
        read: true,
        create: false,
      });
      const firstLine = "  Plan {{product}} for {{audience:designers}}.  ";
      const lastLine =
        "{{product:Atlas}} / {{product:Ignored}} / \\{{example}}";
      const document = {
        version: 1,
        doc: {
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: firstLine }] },
            { type: "paragraph" },
            { type: "paragraph", content: [{ type: "text", text: lastLine }] },
          ],
        },
      } satisfies ContentDocument;
      const capture = async (itemType: "Reference" | "Reusable Part") =>
        await owner.items.capture({
          title: `Discovery PRD ${itemType}`,
          itemType,
          collectionIds: [],
          content: { document, files: [] },
        });
      const reference = await capture("Reference");
      const template = await capture("Reusable Part");
      const mixedDocument = {
        version: 1,
        doc: {
          type: "doc",
          content: [
            {
              type: "bulletList",
              content: [
                {
                  type: "listItem",
                  content: [
                    {
                      type: "paragraph",
                      content: [
                        { type: "text", text: "Set {{product:Atlas}}." },
                      ],
                    },
                    {
                      type: "codeBlock",
                      content: [
                        { type: "text", text: 'const x = "{{code}}";' },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      } satisfies ContentDocument;
      const mixed = await owner.items.capture({
        title: "Discovery PRD with code",
        itemType: "Reusable Part",
        collectionIds: [],
        content: { document: mixedDocument, files: [] },
      });

      await withAgentClient(credential, async (agent) => {
        const read = async (id: string) => {
          const result = await agent.callTool({
            name: "read_item",
            arguments: { id },
          });
          expect(result.isError).not.toBe(true);
          return result.structuredContent;
        };
        const example = await read(reference.id);
        expect(example).toMatchObject({
          itemType: "Reference",
          content: document,
        });
        expect(example).not.toHaveProperty("templates");

        expect(await read(template.id)).toMatchObject({
          id: template.id,
          itemType: "Reusable Part",
          content: document,
          revision: 0,
          templates: [
            {
              blockIndex: null,
              source: `${firstLine}\n\n${lastLine}`,
              variables: [
                { name: "product", defaultValue: "Atlas" },
                { name: "audience", defaultValue: "designers" },
              ],
            },
          ],
        });
        expect(await read(mixed.id)).toMatchObject({
          content: mixedDocument,
          revision: 0,
          templates: [
            {
              blockIndex: 0,
              source: "Set {{product:Atlas}}.",
              variables: [{ name: "product", defaultValue: "Atlas" }],
            },
          ],
        });
      });
    });
    test("MCP Region Comments follow the current original image through replacement and restoration", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { credential } = await owner.agentAccess.create({
        name: "Read-only Region Comment Agent",
        read: true,
        create: false,
      });
      await withAgentClient(credential, async (agent) => {
        const filename = "dashboard.png";
        const file = new File([legacyImageBytes], filename, {
          type: "image/png",
        });
        const { id } = await owner.items.capture({
          title: "Dashboard with a replaceable original",
          collectionIds: [],
          content: { kind: "image", file },
        });
        const { content } = await owner.items.detail({ id });
        const [original] = content.doc.content;
        if (original?.type !== "image") {
          throw new Error("Missing original image");
        }
        const { assetId } = original.attrs;
        const draft = {
          itemId: id,
          assetId,
          revision: 0,
          region: { x: 0.125, y: 0.25, width: 0.375, height: 0.5 },
          text: "A comment on the original",
        };
        expect(
          await safe(
            owner.items.saveRegionComment({
              ...draft,
              region: { ...draft.region, x: 0.875 },
            })
          )
        ).toMatchObject({ error: { code: "BAD_REQUEST" } });
        const saved = await owner.items.saveRegionComment(draft);
        const read = async () => {
          const result = await agent.callTool({
            name: "read_item",
            arguments: { id },
          });
          expect(result.isError).not.toBe(true);
          return result.structuredContent;
        };
        expect(await read()).toMatchObject({
          regionComments: [saved],
          revision: 1,
        });

        const replacementBytes = await sharp({
          create: { width: 8, height: 6, channels: 3, background: "#571abc" },
        })
          .png()
          .toBuffer();
        const replacement = new File(
          [new Uint8Array(replacementBytes)],
          filename,
          { type: "image/png" }
        );
        const replacementDraftId = crypto.randomUUID();
        const replaced = await owner.items.update({
          id,
          revision: 1,
          content: {
            document: {
              version: 1,
              doc: {
                type: "doc",
                content: [
                  {
                    type: "image",
                    attrs: {
                      assetId: replacementDraftId,
                      filename,
                      mediaType: replacement.type,
                      size: replacement.size,
                    },
                  },
                ],
              },
            },
            files: [{ assetId: replacementDraftId, file: replacement }],
          },
        });
        const [{ assetId: replacementId }] = z
          .tuple([z.object({ assetId: z.uuid() })])
          .parse(replaced.replacements);
        expect(replacementId).not.toBe(assetId);
        expect(
          await safe(
            owner.items.saveRegionComment({
              ...draft,
              revision: 1,
              commentId: saved.id,
            })
          )
        ).toMatchObject({ error: { code: "CONFLICT" } });
        expect(
          await safe(
            owner.items.saveRegionComment({
              ...draft,
              revision: 2,
              commentId: saved.id,
            })
          )
        ).toMatchObject({ error: { code: "NOT_FOUND" } });
        expect(await read()).toMatchObject({
          revision: 2,
          assets: [{ assetId: replacementId, filename }],
          regionComments: [],
        });

        const restored = await owner.items.update({
          id,
          revision: replaced.revision,
          content: { document: content, files: [] },
        });
        await owner.items.archive({ id });
        const archived = await owner.items.saveRegionComment({
          ...draft,
          revision: restored.revision + 1,
          commentId: saved.id,
          text: "Updated on the archived original",
        });
        expect(await read()).toMatchObject({
          revision: 5,
          lifecycle: "archived",
          assets: [{ assetId, filename }],
          regionComments: [archived],
        });
      });
    });
    test("Agent revisions publish original file bytes and retire files staged for a rejected Revision", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { design, child } = await fixture.captureTargets(
        first.headers,
        "Agent Revision destination"
      );
      const { connection, credential } = await owner.agentAccess.create({
        name: "File Revision Agent",
        read: true,
        create: true,
      });
      await withAgentClient(credential, async (agent, origin) => {
        const instructions = { kind: "text", text: "Run the tests." };
        const created = await agent.callTool({
          name: "create_item",
          arguments: {
            title: "Recipe before revision",
            collectionId: design.id,
            content: [instructions],
          },
        });
        const { id, revision } = z
          .object({ id: z.uuid(), revision: z.number() })
          .parse(created.structuredContent);
        const original = Uint8Array.of(0, 80, 255, 13, 10);
        const upload = async (bytes: Uint8Array<ArrayBuffer>) => {
          const response = await requestAgentUpload(
            origin,
            credential,
            ["test/check.bin"],
            [new File([bytes], "check.bin")]
          );
          expect(response.status).toBe(201);
          const batch = uploadedBatch.parse(await response.json());
          const [attachment] = z
            .tuple([uploadedBatch.shape.attachments.element])
            .parse(batch.attachments);
          return {
            uploadBatchId: batch.uploadBatchId,
            assetId: attachment.assetId,
          };
        };
        const staged = await upload(original);
        const argumentsFor = ({ uploadBatchId, assetId }: typeof staged) => ({
          id,
          revision,
          uploadBatchId,
          title: "Revised file recipe",
          agentDescription: "Tested with a fixture.",
          content: [instructions, { kind: "attachment", assetId }],
          tags: ["fixture", "recipe"],
          sources: [{ project: "Fixture project" }],
          collectionIds: [child.id],
        });
        const revised = await agent.callTool({
          name: "revise_item",
          arguments: argumentsFor(staged),
        });
        expect(revised.structuredContent).toEqual({ id, revision: 1 });
        const current = await owner.items.detail({ id });
        const originLabel = "agent:File Revision Agent";
        const contributions = {
          connectionId: connection.id,
          origin: originLabel,
          contentBlocks: [0, 1],
          tags: ["fixture", "recipe"],
        };
        expect(current).toMatchObject({
          title: "Revised file recipe",
          description: null,
          agentDescription: "Tested with a fixture.",
          agentDescriptionOrigin: originLabel,
          revision: 1,
          sources: [{ project: "Fixture project" }],
          memberships: [{ collectionId: child.id }],
          agentContributions: contributions,
        });
        const read = async () =>
          await agent.callTool({ name: "read_item", arguments: { id } });
        const reopened = await read();
        expect(reopened.structuredContent).toMatchObject({
          revision: 1,
          agentContributions: contributions,
          assets: [{ assetId: staged.assetId, relativePath: "test/check.bin" }],
        });
        const download = async (assetId: string) =>
          await fetch(
            new URL(`/api/agent/items/${id}/assets/${assetId}`, origin),
            { headers: { Authorization: `Bearer ${credential}` } }
          );
        const originalDownload = await download(staged.assetId);
        expect(await originalDownload.bytes()).toEqual(original);

        const keys = await fixture.storedKeys();
        const rejectedBatch = await upload(Uint8Array.of(0, 42, 255));
        const stagedDownload = await download(rejectedBatch.assetId);
        expect(stagedDownload.status).toBe(404);
        expectMcpToolError(
          await agent.callTool({
            name: "revise_item",
            arguments: argumentsFor(rejectedBatch),
          }),
          "STALE_REVISION"
        );
        expect(await fixture.storedKeys()).toEqual(keys);
        expect(await owner.items.detail({ id })).toEqual(current);

        const pending = await upload(Uint8Array.of(0, 47, 255));
        const cleanupFailure = new URL(
          "/__test_fail_delete",
          serverEnv.S3_ENDPOINT
        );
        cleanupFailure.searchParams.set("assetId", pending.assetId);
        await fetch(cleanupFailure, { method: "PUT" });
        try {
          expectMcpToolError(
            await agent.callTool({
              name: "revise_item",
              arguments: argumentsFor(pending),
            }),
            "STALE_REVISION"
          );
          expect(await fixture.storedKeys()).toContain(pending.assetId);
          const unpublished = await download(pending.assetId);
          expect(unpublished.status).toBe(404);
        } finally {
          await fetch(cleanupFailure, { method: "DELETE" });
        }
        expect(await owner.items.retryDeletionCleanup()).toEqual({
          pending: 0,
        });
        expect(await fixture.storedKeys()).toEqual(keys);

        const wrongDestination = await upload(Uint8Array.of(0, 15, 255));
        expectMcpToolError(
          await agent.callTool({
            name: "revise_item",
            arguments: {
              ...argumentsFor(wrongDestination),
              revision: 1,
              collectionIds: [crypto.randomUUID()],
            },
          }),
          "NOT_FOUND"
        );
        expect(await fixture.storedKeys()).toEqual(keys);
        expect(await owner.items.detail({ id })).toEqual(current);

        const invalid = await upload(Uint8Array.of(1, 2, 3));
        expectMcpToolError(
          await agent.callTool({
            name: "revise_item",
            arguments: {
              ...argumentsFor(invalid),
              revision: 1,
              content: [instructions],
            },
          }),
          "FILE_ERROR"
        );
        expect(await fixture.storedKeys()).toEqual(keys);
        expect(await owner.items.detail({ id })).toEqual(current);

        const failure = new URL(
          "/__test_fail_put?after=1",
          serverEnv.S3_ENDPOINT
        );
        await fetch(failure, { method: "PUT" });
        try {
          const response = await requestAgentUpload(
            origin,
            credential,
            ["test/check.bin", "test/failure.bin"],
            [
              new File(["new original"], "check.bin"),
              new File(["fail"], "failure.bin"),
            ]
          );
          expect(response.status).toBe(503);
        } finally {
          await fetch(failure, { method: "DELETE" });
        }
        expect(await fixture.storedKeys()).toEqual(keys);
        expect(await owner.items.detail({ id })).toEqual(current);
        const preservedDownload = await download(staged.assetId);
        expect(await preservedDownload.bytes()).toEqual(original);

        const replacement = await upload(Uint8Array.of(0, 65, 255));
        const withReplacement = async () =>
          await agent.callTool({
            name: "revise_item",
            arguments: {
              id,
              revision: 1,
              uploadBatchId: replacement.uploadBatchId,
              content: [
                instructions,
                { kind: "attachment", assetId: replacement.assetId },
              ],
            },
          });
        const results = await Promise.all([
          withReplacement(),
          withReplacement(),
        ]);
        expect(
          results
            .filter((result) => result.isError !== true)
            .map((result) => result.structuredContent)
        ).toEqual([{ id, revision: 2 }]);
        expectMcpToolError(
          results.find((result) => result.isError === true),
          "STALE_REVISION"
        );
        const oldDownload = await download(staged.assetId);
        const newDownload = await download(replacement.assetId);
        expect(oldDownload.status).toBe(404);
        expect(await newDownload.bytes()).toEqual(Uint8Array.of(0, 65, 255));
        const replaced = await read();
        expect(replaced.structuredContent).toMatchObject({
          revision: 2,
          agentContributions: contributions,
          assets: [
            { assetId: replacement.assetId, relativePath: "test/check.bin" },
          ],
        });
      });
    });
    test("an Agent preserves an existing image description when adding a file", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { credential } = await owner.agentAccess.create({
        name: "Image Revision Agent",
        read: false,
        create: true,
      });
      await withAgentClient(credential, async (agent, origin) => {
        const image = await sharp({
          create: { width: 2, height: 2, channels: 3, background: "teal" },
        })
          .png()
          .toBuffer();
        const upload = async (file: File) => {
          const response = await requestAgentUpload(
            origin,
            credential,
            [file.name],
            [file]
          );
          expect(response.status).toBe(201);
          const batch = uploadedBatch.parse(await response.json());
          const [attachment] = z
            .tuple([uploadedBatch.shape.attachments.element])
            .parse(batch.attachments);
          return {
            uploadBatchId: batch.uploadBatchId,
            attachment: { kind: "attachment", assetId: attachment.assetId },
          };
        };
        const diagram = await upload(new File([image], "dashboard.png"));
        const created = await agent.callTool({
          name: "create_item",
          arguments: {
            title: "Dashboard instructions",
            uploadBatchId: diagram.uploadBatchId,
            content: [{ ...diagram.attachment, alt: "Dashboard overview" }],
          },
        });
        const { id, revision } = z
          .object({ id: z.uuid(), revision: z.number() })
          .parse(created.structuredContent);
        const notes = await upload(
          new File(["Review checklist"], "checklist.txt")
        );
        const revised = await agent.callTool({
          name: "revise_item",
          arguments: {
            id,
            revision,
            uploadBatchId: notes.uploadBatchId,
            content: [diagram.attachment, notes.attachment],
          },
        });
        expect(revised.structuredContent).toEqual({ id, revision: 1 });
        const preserved = await owner.items.detail({ id });
        expect(preserved.content.doc.content).toMatchObject([
          { type: "image", attrs: { alt: "Dashboard overview" } },
          { type: "file", attrs: { filename: "checklist.txt" } },
        ]);

        const described = await agent.callTool({
          name: "revise_item",
          arguments: {
            id,
            revision: 1,
            content: [
              { ...diagram.attachment, alt: "Dashboard and filters" },
              notes.attachment,
            ],
          },
        });
        expect(described.structuredContent).toEqual({ id, revision: 2 });
        const changed = await owner.items.detail({ id });
        expect(changed.content.doc.content[0]).toMatchObject({
          type: "image",
          attrs: { alt: "Dashboard and filters" },
        });
      });
    });
    test("Source revisions are serialized with duplicate checks during capture", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { credential } = await owner.agentAccess.create({
        name: "Concurrent Source Agent",
        read: true,
        create: true,
      });
      await withAgentClient(credential, async (agent) => {
        const created = await agent.callTool({
          name: "create_item",
          arguments: {
            title: "Concurrent Source revision",
            content: [{ kind: "text", text: "Source fixture" }],
          },
        });
        const { id, revision } = z
          .object({ id: z.uuid(), revision: z.number() })
          .parse(created.structuredContent);
        const url = `https://example.test/${crypto.randomUUID()}`;
        const waitForBlockedConnection = async (blockingPid: number) => {
          const waitLimit = Date.now() + 3000;
          while (Date.now() < waitLimit) {
            // oxlint-disable-next-line no-await-in-loop
            const [blocked] = await fixture.db.execute(sql`
              SELECT pid FROM pg_stat_activity
              WHERE datname = current_database()
                AND ${blockingPid} = ANY(pg_blocking_pids(pid))
            `);
            if (blocked) {
              return z.object({ pid: z.number() }).parse(blocked).pid;
            }
            // oxlint-disable-next-line no-await-in-loop
            await Bun.sleep(10);
          }
          throw new Error("Expected a waiting PostgreSQL connection");
        };
        const writes = await fixture.db.transaction(async (tx) => {
          const [barrier] = await tx.execute(
            sql`SELECT pg_backend_pid() AS pid`
          );
          const { pid } = z.object({ pid: z.number() }).parse(barrier);
          await tx.execute(
            sql`LOCK TABLE item_source IN ACCESS EXCLUSIVE MODE`
          );
          const revisionWrite = agent.callTool({
            name: "revise_item",
            arguments: { id, revision, sources: [{ url }] },
          });
          const writerPid = await waitForBlockedConnection(pid);
          const capture = safe(
            owner.items.capture({
              title: "Duplicate Source capture",
              content: { kind: "text", text: "Duplicate fixture" },
              collectionIds: [],
              sources: [{ url }],
            })
          );
          await waitForBlockedConnection(writerPid);
          return { revisionWrite, capture };
        });
        const [revised, captured] = await Promise.all([
          writes.revisionWrite,
          writes.capture,
        ]);
        expect(revised.structuredContent).toEqual({ id, revision: 1 });
        expect(captured.error).toMatchObject({ code: "CONFLICT" });
        expect(captured.error).toMatchObject({
          data: {
            matches: [{ id, sourceUrls: [url] }],
          },
        });
        const detail = await owner.items.detail({ id });
        expect(detail.sources).toMatchObject([{ url }]);
      });
    });
    test("an Agent file revision and an Owner Membership change can both finish", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { child } = await fixture.captureTargets(
        first.headers,
        "Concurrent Owner Membership"
      );
      const { credential } = await owner.agentAccess.create({
        name: "Concurrent file Agent",
        read: false,
        create: true,
      });
      await withAgentClient(credential, async (agent, origin) => {
        const { structuredContent } = await agent.callTool({
          name: "create_item",
          arguments: {
            title: "Recipe with a concurrent file contribution",
            content: [{ kind: "text", text: "Add a checklist." }],
          },
        });
        const { id, revision } = z
          .object({ id: z.uuid(), revision: z.number() })
          .parse(structuredContent);
        const response = await requestAgentUpload(
          origin,
          credential,
          ["checklist.txt"],
          [new File(["Verify the result."], "checklist.txt")]
        );
        expect(response.status).toBe(201);
        const { uploadBatchId, attachments } = uploadedBatch.parse(
          await response.json()
        );
        const [attachment] = z
          .tuple([uploadedBatch.shape.attachments.element])
          .parse(attachments);

        const waitForBlockedConnection = async (blockingPid: number) => {
          // Observe PostgreSQL only to arrange the interleaving. Assertions
          // use the actual MCP call and the Owner's Item detail.
          const waitLimit = Date.now() + 1750;
          while (Date.now() < waitLimit) {
            // oxlint-disable-next-line no-await-in-loop
            const [blocked] = await fixture.db.execute(sql`
              SELECT pid FROM pg_stat_activity
              WHERE datname = current_database()
                AND ${blockingPid} = ANY(pg_blocking_pids(pid))
            `);
            if (blocked) {
              return z.object({ pid: z.number() }).parse(blocked).pid;
            }
            // oxlint-disable-next-line no-await-in-loop
            await Bun.sleep(10);
          }
          throw new Error("Expected a waiting PostgreSQL connection");
        };
        const pendingWrites = await fixture.db.transaction(async (tx) => {
          const [barrier] = await tx.execute(
            sql`SELECT pg_backend_pid() AS pid`
          );
          const { pid } = z.object({ pid: z.number() }).parse(barrier);
          // Hold the file revision after the Item lock, before inserting the Asset.
          await tx.execute(sql`LOCK TABLE asset IN ACCESS EXCLUSIVE MODE`);
          const fileRevision = agent.callTool({
            name: "revise_item",
            arguments: {
              id,
              revision,
              uploadBatchId,
              content: [{ kind: "attachment", assetId: attachment.assetId }],
            },
          });
          const writerPid = await waitForBlockedConnection(pid);
          const membershipChange = safe(
            owner.collections.addMembership({
              itemId: id,
              collectionId: child.id,
            })
          );
          await waitForBlockedConnection(writerPid);
          return { fileRevision, membershipChange };
        });
        const [fileResult, membershipResult] = await Promise.all([
          pendingWrites.fileRevision,
          pendingWrites.membershipChange,
        ]);
        expect(fileResult.structuredContent).toEqual({ id, revision: 1 });
        expect(membershipResult.isSuccess).toBe(true);
        expect(await owner.items.detail({ id })).toMatchObject({
          revision: 2,
          memberships: [{ collectionId: child.id }],
          content: {
            doc: {
              content: [{ type: "file", attrs: { filename: "checklist.txt" } }],
            },
          },
        });
      });
    });
    test("an Agent publishes a recipe with original files and attributed contributions", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const destination = await owner.collections.create({
        name: "Agent recipe destination",
        parentId: null,
      });
      const attachmentCollection = await owner.collections.create({
        name: "Agent recipe attachments",
        parentId: null,
      });
      const target = await owner.items.capture({
        title: "Agent recipe source",
        content: { kind: "text", text: "Original recipe" },
        collectionIds: [],
      });
      const previous = await owner.items.detail({ id: target.id });
      const { connection, credential } = await owner.agentAccess.create({
        name: "Recipe Agent",
        create: true,
        read: true,
      });
      const image = await sharp({
        create: { width: 2, height: 2, channels: 3, background: "teal" },
      })
        .png()
        .toBuffer();
      const text = Uint8Array.of(239, 187, 191, 65, 13, 10);
      const binary = Uint8Array.of(0, 255, 65, 13, 10);
      const paths = [
        "media/example.png",
        "recipe/setup.txt",
        "recipe/original.bin",
      ];
      const originals = new Map([
        ["media/example.png", new Uint8Array(image)],
        ["recipe/setup.txt", text],
        ["recipe/original.bin", binary],
      ]);
      await withAgentClient(credential, async (agent, origin) => {
        const response = await requestAgentUpload(origin, credential, paths, [
          new File([image], "example.png", { type: "text/plain" }),
          new File([text], "setup.txt"),
          new File([binary], "original.bin"),
        ]);
        expect(response.status).toBe(201);
        const batch = uploadedBatch.parse(await response.json());
        const snippet = await agent.callTool({
          name: "create_item",
          arguments: {
            title: "Agent code with provenance",
            content: [
              { kind: "code", text: "x".repeat(20_000), language: "ts" },
            ],
            sources: [{ project: "Agent project", commit: "abc123" }],
          },
        });
        expect(
          await owner.items.detail(
            z.object({ id: z.uuid() }).parse(snippet.structuredContent)
          )
        ).toMatchObject({
          content: {
            doc: {
              content: [{ type: "codeBlock", attrs: { language: "ts" } }],
            },
          },
          sources: [{ project: "Agent project", commit: "abc123" }],
        });
        const recipe = await agent.callTool({
          name: "create_item",
          arguments: {
            title: "Agent recipe with files",
            itemType: "Recipe",
            collectionIds: [destination.id, attachmentCollection.id],
            uploadBatchId: batch.uploadBatchId,
            content: [
              {
                kind: "text",
                text: "Use the original files to reproduce the recipe.",
              },
              ...batch.attachments.map(({ assetId }) => ({
                kind: "attachment",
                assetId,
              })),
            ],
            tags: ["file-recipe"],
            relationships: [{ type: "derived from", targetItemId: target.id }],
          },
        });
        expect(recipe.isError).not.toBe(true);
        const { id } = z
          .object({ created: z.literal(true), id: z.uuid() })
          .parse(recipe.structuredContent);
        const detail = await owner.items.detail({ id });
        const contributions = {
          connectionId: connection.id,
          origin: "agent:Recipe Agent" as const,
          contentBlocks: [0, 1, 2, 3],
          tags: ["file-recipe"],
          title: true,
          summary: false,
        };
        expect(detail).toMatchObject({
          createdByConnectionId: connection.id,
          origin: "agent:Recipe Agent",
          tags: ["file-recipe"],
          agentContributions: contributions,
          memberships: [
            { collectionId: attachmentCollection.id },
            { collectionId: destination.id },
          ],
          relationships: [
            {
              sourceItemId: id,
              targetItemId: target.id,
              type: "derived from",
              origin: "agent:Recipe Agent",
              createdByConnectionId: connection.id,
            },
          ],
        });
        const { relationships: incoming, ...unchangedTarget } =
          await owner.items.detail({ id: target.id });
        const { relationships: previousEdges, ...previousTarget } = previous;
        expect(unchangedTarget).toEqual(previousTarget);
        expect(incoming).toHaveLength(previousEdges.length + 1);
        const reopened = await agent.callTool({
          name: "read_item",
          arguments: { id },
        });
        const read = z
          .object({
            assets: z.array(
              z.object({
                assetId: z.uuid(),
                relativePath: z.string(),
                downloadPath: z.string(),
                kind: z.string(),
                mediaType: z.string(),
              })
            ),
          })
          .parse(reopened.structuredContent);
        expect(reopened.structuredContent).toMatchObject({
          agentContributions: contributions,
        });
        expect(read.assets).toMatchObject([
          { relativePath: paths[0], kind: "image", mediaType: "image/png" },
          { relativePath: paths[1], kind: "file", mediaType: "text/plain" },
          {
            relativePath: paths[2],
            kind: "file",
            mediaType: "application/octet-stream",
          },
        ]);
        expect(assetReferences(detail.content)).toMatchObject(
          batch.attachments.map(({ assetId }) => ({ assetId }))
        );
        await Promise.all(
          read.assets.map(async ({ assetId, relativePath, downloadPath }) => {
            const webFile = await fetch(
              new URL(`/api/assets/${assetId}`, origin),
              { headers: first.headers }
            );
            const agentFile = await fetch(new URL(downloadPath, origin), {
              headers: { Authorization: `Bearer ${credential}` },
            });
            expect(webFile.status).toBe(200);
            expect(agentFile.status).toBe(200);
            const original = originals.get(relativePath);
            if (!original) {
              throw new Error(`Unexpected relative path ${relativePath}`);
            }
            expect(await webFile.bytes()).toEqual(original);
            expect(await agentFile.bytes()).toEqual(original);
          })
        );
        const [agentInstructions, firstFile, ...otherFiles] =
          detail.content.doc.content;
        if (!(agentInstructions && firstFile)) {
          throw new Error("Missing recipe instructions or attachment");
        }
        const updateBlocks = async (
          revision: number,
          content: ContentDocument["doc"]["content"]
        ) =>
          await owner.items.update({
            id,
            revision,
            content: {
              document: { version: 1, doc: { type: "doc", content } },
              files: [],
            },
          });
        const duplicated = await updateBlocks(detail.revision, [
          agentInstructions,
          agentInstructions,
          firstFile,
          ...otherFiles,
        ]);
        const copiedDetail = await owner.items.detail({ id });
        expect(copiedDetail.agentContributions).toEqual({
          ...contributions,
          contentBlocks: [0, 2, 3, 4],
        });
        const removed = await updateBlocks(duplicated.revision, [
          agentInstructions,
          ...otherFiles,
        ]);
        const withoutFile = await owner.items.detail({ id });
        expect(withoutFile.agentContributions).toEqual({
          ...contributions,
          contentBlocks: [0, 1, 2],
        });
        const restored = await updateBlocks(removed.revision, [
          agentInstructions,
          firstFile,
          ...otherFiles,
        ]);
        const withRestoredFile = await owner.items.detail({ id });
        expect(withRestoredFile.agentContributions).toEqual(contributions);
        await owner.items.update({
          id,
          revision: restored.revision,
          tags: ["file-recipe", "owner-added"],
          content: {
            document: {
              version: 1,
              doc: {
                type: "doc",
                content: [
                  {
                    type: "paragraph",
                    content: [
                      { type: "text", text: "Owner rewrote the instructions." },
                    ],
                  },
                  firstFile,
                  ...otherFiles,
                ],
              },
            },
            files: [],
          },
        });
        const edited = await owner.items.detail({ id });
        expect(edited.agentContributions).toEqual({
          ...contributions,
          contentBlocks: [1, 2, 3],
        });
        await owner.items.update({
          id,
          revision: edited.revision,
          tags: ["owner-added"],
        });
        const removedTag = await owner.items.detail({ id });
        await owner.items.update({
          id,
          revision: removedTag.revision,
          tags: ["owner-added", "file-recipe"],
        });
        const readdedTag = await owner.items.detail({ id });
        expect(readdedTag.agentContributions).toEqual({
          ...contributions,
          contentBlocks: [1, 2, 3],
          tags: [],
        });
      });
    });
    test("failed Agent upload metadata and expired batches can be cleaned without another Agent upload", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { credential } = await owner.agentAccess.create({
        name: "Upload cleanup Agent",
        create: true,
        read: false,
      });
      await withAgentClient(credential, async (_agent, origin) => {
        const before = await fixture.storedKeys();
        const files = [new File(["example"], "example.txt")];
        const upload = async () =>
          await requestAgentUpload(origin, credential, ["example.txt"], files);
        // Reject the metadata write after the private storage write succeeds.
        await fixture.db.execute(sql`ALTER TABLE agent_upload_batch
          ADD CONSTRAINT test_agent_upload_prepared_write CHECK (prepared IS NULL) NOT VALID`);
        try {
          const rejected = await upload();
          expect(rejected.status).toBe(503);
          expect(await fixture.storedKeys()).toEqual(before);
        } finally {
          await fixture.db.execute(sql`ALTER TABLE agent_upload_batch
            DROP CONSTRAINT test_agent_upload_prepared_write`);
        }
        const response = await upload();
        expect(response.status).toBe(201);
        const batch = uploadedBatch.parse(await response.json());
        await fixture.db.execute(sql`UPDATE agent_upload_batch
          SET expires_at = clock_timestamp() - interval '1 second'
          WHERE id = ${batch.uploadBatchId}`);
        expect(await owner.items.pendingDeletionCleanup()).toEqual({
          pending: 1,
        });
        expect(await owner.items.retryDeletionCleanup()).toEqual({
          pending: 0,
        });
        expect(await fixture.storedKeys()).toEqual(before);
      });
    });
    test("a failed R2 transfer or Relationship rolls back the whole batch and a fresh retry publishes once", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const destination = await owner.collections.create({
        name: "Atomic recipe destination",
        parentId: null,
      });
      const { credential } = await owner.agentAccess.create({
        name: "Atomic batch Agent",
        create: true,
        read: false,
      });
      const other = await owner.agentAccess.create({
        name: "Other batch Agent",
        create: true,
        read: false,
      });
      const readOnly = await owner.agentAccess.create({
        name: "Batch reader",
        create: false,
        read: true,
      });
      const url = "https://example.test/atomic-recipe";
      const existing = await owner.items.capture({
        title: "Original source for atomic recipe",
        content: { kind: "link", url },
        collectionIds: [],
      });
      const title = "Atomic recipe from Agent";
      const paths = ["example.txt", "nested/example.bin"];
      const files = [
        new File(["hello"], "example.txt"),
        new File([Uint8Array.of(0, 255)], "example.bin"),
      ];
      const putFailure = new URL(
        "/__test_fail_put?after=1",
        serverEnv.S3_ENDPOINT
      );
      await withAgentClient(credential, async (agent, origin) => {
        const before = await fixture.storedKeys();
        expect(
          await requestAgentUpload(origin, readOnly.credential, paths, files)
        ).toMatchObject({ status: 403 });
        await owner.agentAccess.revoke({ id: readOnly.connection.id });
        expect(
          await requestAgentUpload(origin, readOnly.credential, paths, files)
        ).toMatchObject({ status: 401 });
        expect(await fetch(putFailure, { method: "PUT" })).toMatchObject({
          status: 204,
        });
        try {
          const failed = await requestAgentUpload(
            origin,
            credential,
            paths,
            files
          );
          expect(failed.status).toBe(503);
          expect(await failed.text()).toContain("Retry the full upload batch");
        } finally {
          await fetch(putFailure, { method: "DELETE" });
        }
        const expectNoContribution = async () => {
          expect(await fixture.storedKeys()).toEqual(before);
          expect(await owner.search.query({ query: title })).toMatchObject({
            items: [],
          });
          expect(await listCollectionItems(owner, destination.id)).toEqual([]);
          const target = await owner.items.detail({ id: existing.id });
          expect(target.relationships).toEqual([]);
        };
        await expectNoContribution();
        const upload = async () => {
          const response = await requestAgentUpload(
            origin,
            credential,
            paths,
            files
          );
          expect(response.status).toBe(201);
          const { uploadBatchId, attachments } = uploadedBatch.parse(
            await response.json()
          );
          return {
            title,
            uploadBatchId,
            collectionId: destination.id,
            tags: ["atomic-recipe"],
            content: attachments.map(({ assetId }) => ({
              kind: "attachment",
              assetId,
            })),
          };
        };
        const firstBatch = await upload();
        await withAgentClient(other.credential, async (otherAgent) => {
          expectMcpToolError(
            await otherAgent.callTool({
              name: "create_item",
              arguments: firstBatch,
            }),
            "NOT_FOUND"
          );
        });
        const failed = await agent.callTool({
          name: "create_item",
          arguments: {
            ...firstBatch,
            relationships: [
              { type: "implements", targetItemId: existing.id },
              { type: "implements", targetItemId: crypto.randomUUID() },
            ],
          },
        });
        expectMcpToolError(failed, "NOT_FOUND");
        await expectNoContribution();
        expectMcpToolError(
          await agent.callTool({ name: "create_item", arguments: firstBatch }),
          "NOT_FOUND"
        );
        const stagedRetry = await upload();
        const retry = {
          ...stagedRetry,
          content: [...stagedRetry.content, { kind: "link", url }],
          relationships: [{ type: "implements", targetItemId: existing.id }],
        };
        const duplicate = await agent.callTool({
          name: "create_item",
          arguments: retry,
        });
        expect(readMcpToolError(duplicate)).toEqual({
          code: "CONFLICT",
          data: { existingItemIds: [existing.id] },
        });
        const confirmedRetry = { ...retry, allowDuplicate: true };
        const publications = await Promise.all([
          agent.callTool({ name: "create_item", arguments: confirmedRetry }),
          agent.callTool({ name: "create_item", arguments: confirmedRetry }),
        ]);
        expect(
          publications.filter(({ isError }) => isError === true)
        ).toHaveLength(1);
        const created = z.object({ created: z.literal(true), id: z.uuid() });
        expect(
          publications.filter(
            ({ structuredContent }) =>
              created.safeParse(structuredContent).success
          )
        ).toHaveLength(1);
        const visible = await listCollectionItems(owner, destination.id);
        expect(visible).toHaveLength(1);
        const target = await owner.items.detail({ id: existing.id });
        expect(target.relationships).toHaveLength(1);
        const stored = await fixture.storedKeys();
        for (const { assetId } of stagedRetry.content) {
          expect(stored).toContain(assetId);
        }
      });
    });
    test("a create-only Agent publishes a URL Item to the selected Collection", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const target = await owner.collections.create({
        name: "Agent Item destination",
        parentId: null,
      });
      const { connection, credential } = await owner.agentAccess.create({
        name: "Basic Item Agent",
        read: false,
        create: true,
      });
      const url = "https://example.test/agent-item#details";
      await withAgentClient(credential, async (agent) => {
        const result = await agent.callTool({
          name: "create_item",
          arguments: {
            title: "Agent URL example",
            collectionId: target.id,
            content: [{ kind: "link", url }],
            agentDescription: "Explains the navigation pattern.",
            agentObservation: "Keyboard navigation worked in my test.",
          },
        });
        expect(result.isError).not.toBe(true);
        const { id } = z
          .object({ created: z.literal(true), id: z.uuid() })
          .parse(result.structuredContent);
        expect(await owner.items.detail({ id })).toMatchObject({
          title: "Agent URL example",
          content: {
            version: 1,
            doc: {
              type: "doc",
              content: [{ type: "linkBlock", attrs: { url } }],
            },
          },
          sources: [{ url }],
          memberships: [{ collectionId: target.id }],
          lifecycle: "active",
          maturity: "raw",
          stance: "unspecified",
          validity: "unspecified",
          notes: "",
          verification: null,
          verificationHistory: [],
          origin: "agent:Basic Item Agent",
          createdByConnectionId: connection.id,
          agentDescription: "Explains the navigation pattern.",
          agentDescriptionOrigin: "agent:Basic Item Agent",
          agentObservation: "Keyboard navigation worked in my test.",
          agentObservationOrigin: "agent:Basic Item Agent",
        });
      });
    });
    test("an Agent receives the archived Item ID on a normalized duplicate and can explicitly create a separate Item", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const existing = await owner.items.capture({
        title: "Archived original URL",
        content: {
          kind: "link",
          url: "https://example.test/agent-duplicate#original",
        },
        collectionIds: [],
      });
      await owner.items.archive({ id: existing.id });
      const { credential } = await owner.agentAccess.create({
        name: "Agent duplicate checker",
        read: false,
        create: true,
      });
      const url =
        "https://EXAMPLE.test:443/example/../agent-duplicate#candidate";
      const args = {
        title: "Agent duplicate URL candidate",
        content: [{ kind: "link", url }],
      };
      await withAgentClient(credential, async (agent) => {
        const result = await agent.callTool({
          name: "create_item",
          arguments: args,
        });
        expect(readMcpToolError(result)).toEqual({
          code: "CONFLICT",
          data: { existingItemIds: [existing.id] },
        });
        expect(await owner.search.query({ query: args.title })).toMatchObject({
          items: [],
        });
        const override = await agent.callTool({
          name: "create_item",
          arguments: { ...args, allowDuplicate: true },
        });
        const { id } = z
          .object({ created: z.literal(true), id: z.uuid() })
          .parse(override.structuredContent);
        expect(id).not.toBe(existing.id);
        expect(await owner.items.detail({ id })).toMatchObject({
          lifecycle: "active",
          memberships: [],
          sources: [{ url }],
        });
      });
    });
    test("an Agent must clarify ambiguous or missing targets before publishing and can send unassigned text to Inbox", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const parents = await Promise.all(
        ["Agent routing East", "Agent routing West"].map(
          async (name) =>
            await owner.collections.create({ name, parentId: null })
        )
      );
      await Promise.all(
        parents.map(
          async ({ id: parentId }) =>
            await owner.collections.create({
              name: "Agent routing target",
              parentId,
            })
        )
      );
      const { credential } = await owner.agentAccess.create({
        name: "Agent text routing",
        read: true,
        create: true,
      });
      const text = "  First line.\r\nSecond line.  ";
      const input = {
        title: "Agent text for Inbox",
        content: [{ kind: "text", text }],
      };
      await withAgentClient(credential, async (agent) => {
        const { tools } = await agent.listTools();
        const description = tools.find(
          ({ name }) => name === "create_item"
        )?.description;
        expect(description).toContain("ask the user which Collection to use");
        expect(description).toContain("ask the user for the Collection ID");
        expectMcpToolError(
          await agent.callTool({
            name: "open_collection",
            arguments: { name: "Agent routing target" },
          }),
          "CONFLICT"
        );
        expectMcpToolError(
          await agent.callTool({
            name: "open_collection",
            arguments: { name: "Missing Agent routing target" },
          }),
          "NOT_FOUND"
        );
        expectMcpToolError(
          await agent.callTool({
            name: "create_item",
            arguments: { ...input, collectionId: "Agent routing target" },
          }),
          "BAD_REQUEST"
        );
        expectMcpToolError(
          await agent.callTool({
            name: "create_item",
            arguments: { ...input, collectionId: crypto.randomUUID() },
          }),
          "NOT_FOUND"
        );
        expect(await owner.search.query({ query: input.title })).toMatchObject({
          items: [],
        });

        const created = await agent.callTool({
          name: "create_item",
          arguments: input,
        });
        const { id } = z
          .object({ created: z.literal(true), id: z.uuid() })
          .parse(created.structuredContent);
        const inbox = await everyPage(owner.items.inbox);
        expect(inbox.map((entry) => entry.id)).toContain(id);
        expect(await owner.items.detail({ id })).toMatchObject({
          memberships: [],
          content: {
            version: 1,
            doc: {
              type: "doc",
              content: [
                { type: "paragraph", content: [{ type: "text", text }] },
              ],
            },
          },
        });
      });
    });
    test("Agent Item creation rejects protected fields and requires a current create grant", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { connection, credential } = await owner.agentAccess.create({
        name: "Agent Item permission boundary",
        read: true,
        create: false,
      });
      const input = {
        title: "Rejected Agent Item example",
        content: [{ kind: "text", text: "A plain paragraph." }],
      };
      await withAgentClient(credential, async (agent) => {
        const create = async (args: Record<string, unknown>) =>
          await agent.callTool({ name: "create_item", arguments: args });
        expectMcpToolError(await create(input), "FORBIDDEN");
        await owner.agentAccess.update({
          id: connection.id,
          read: false,
          create: true,
        });

        const invalidFields = [
          { stance: "rule" },
          { lifecycle: "archived" },
          { maturity: "reviewed" },
          { validity: "verified" },
          { scope: "Project rule" },
          { notes: "Owner note" },
          { agentDescriptionOrigin: "user" },
          { content: [{ kind: "text", text: "Unsupported\0text" }] },
        ];
        await Promise.all(
          invalidFields.map(async (invalid) => {
            expectMcpToolError(
              await create({ ...input, ...invalid }),
              "BAD_REQUEST"
            );
          })
        );

        await owner.agentAccess.revoke({ id: connection.id });
        const [revoked] = await Promise.allSettled([create(input)]);
        expect(revoked).toMatchObject({
          status: "rejected",
          reason: { data: { status: 401 } },
        });
        expect(await owner.search.query({ query: input.title })).toMatchObject({
          items: [],
        });
      });
    });
    test("concurrent Agent requests return the same child Collection identity", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const entries = await owner.collections.list();
      const parent = entries.find(
        ({ name, parentId }) => name === "Engineering" && parentId === null
      );
      if (!parent) {
        throw new Error("Missing Engineering Space");
      }
      const { credential } = await owner.agentAccess.create({
        name: "Collection writer",
        read: false,
        create: true,
      });
      const server = serveAgentMedia();
      const writer = new Client({ name: "collection-writer", version: "1" });
      try {
        await writer.connect(
          new StreamableHTTPClientTransport(new URL("/api/mcp", server.url), {
            requestInit: { headers: { Authorization: `Bearer ${credential}` } },
          })
        );
        const create = async (name: string, parentId = parent.id) =>
          await writer.callTool({
            name: "create_collection",
            arguments: { name, parentId },
          });
        const [firstResult, secondResult] = await Promise.all([
          create("Drizzle"),
          create(" Drizzle "),
        ]);
        expect(firstResult.isError).not.toBe(true);
        expect(secondResult.isError).not.toBe(true);
        const updatedEntries = await owner.collections.list();
        const children = updatedEntries.filter(
          ({ parentId, name }) => parentId === parent.id && name === "Drizzle"
        );
        expect(children).toHaveLength(1);
        const [child] = children;
        if (!child) {
          throw new Error("Missing Drizzle Collection");
        }
        const results = [
          firstResult.structuredContent,
          secondResult.structuredContent,
        ];
        expect(results).toContainEqual({ ...child, created: true });
        expect(results).toContainEqual({ ...child, created: false });
        expect(
          await owner.collections.getGuidance({ id: child.id })
        ).toMatchObject({
          description: "",
        });

        const existing = await owner.collections.create({
          name: "Café",
          parentId: child.id,
        });
        const retry = await create(" Cafe\u0301 ", child.id);
        expect(retry.structuredContent).toEqual({
          ...existing,
          created: false,
        });
        const originalGuidance = await owner.collections.getGuidance({
          id: existing.id,
        });
        expect(originalGuidance.origin).toBeUndefined();
        const nested = await create("Drizzle", child.id);
        expect(nested.structuredContent).toMatchObject({
          name: "Drizzle",
          parentId: child.id,
          created: true,
        });
      } finally {
        await writer.close();
        await server.stop(true);
      }
    });
    test("Agent Collection writes require current create scope and an existing owner parent", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const parent = await owner.collections.create({
        name: "Agent Collection boundary",
        parentId: null,
      });
      const foreignId = crypto.randomUUID();
      await fixture.db.insert(collection).values({
        id: foreignId,
        name: "Other owner's Space",
        ownerId: fixture.otherId,
      });
      const { connection, credential } = await owner.agentAccess.create({
        name: "Collection boundary connection",
        read: true,
        create: false,
      });
      const authorization = `Bearer ${credential}`;
      const agentWeb = fixture.libraryClient(
        new Headers({ Authorization: authorization })
      );
      const server = serveAgentMedia();
      const agent = new Client({ name: "collection-boundaries", version: "1" });
      const input = { name: "Denied Collection", parentId: parent.id };
      const create = async (args: Record<string, unknown>) =>
        await agent.callTool({ name: "create_collection", arguments: args });
      try {
        await agent.connect(
          new StreamableHTTPClientTransport(new URL("/api/mcp", server.url), {
            requestInit: { headers: { Authorization: authorization } },
          })
        );
        expectMcpToolError(await create(input), "FORBIDDEN");
        await owner.agentAccess.update({
          id: connection.id,
          read: false,
          create: true,
        });

        const created = await create({ ...input, name: "Agent-created child" });
        const { id } = z
          .object({ id: z.uuid() })
          .parse(created.structuredContent);
        const invalidInputs = [
          { name: input.name },
          { ...input, parentId: null },
          { ...input, parentId: parent.name },
          { ...input, name: "  " },
          { ...input, description: 42 },
          { ...input, id },
          { ...input, purpose: "Extra guidance" },
          { ...input, createdByConnectionId: "forged" },
        ];
        await Promise.all(
          invalidInputs.map(async (args) => {
            expectMcpToolError(await create(args), "BAD_REQUEST");
          })
        );
        await Promise.all(
          [crypto.randomUUID(), foreignId].map(async (parentId) => {
            expectMcpToolError(
              await create({ ...input, parentId }),
              "NOT_FOUND"
            );
          })
        );

        const mutations = await Promise.all([
          safe(agentWeb.collections.create({ ...input, parentId: null })),
          safe(agentWeb.collections.rename({ id, name: input.name })),
          safe(
            agentWeb.collections.updateGuidance({
              id,
              purpose: "",
              description: "Overwrite",
              notes: "",
              revision: 0,
            })
          ),
          safe(agentWeb.collections.move({ id, parentId: null })),
          safe(
            agentWeb.collections.delete({
              id,
              descendantCount: 0,
              itemCount: 0,
            })
          ),
        ]);
        for (const { error } of mutations) {
          expect(error).toMatchObject({ code: "UNAUTHORIZED" });
        }
        const { tools } = await agent.listTools();
        expect(
          new Set(
            tools
              .map(({ name }) => name)
              .filter((name) => /collection|space/u.test(name))
          )
        ).toEqual(
          new Set(["create_collection", "list_collections", "open_collection"])
        );

        await owner.agentAccess.revoke({ id: connection.id });
        const [revoked] = await Promise.allSettled([create(input)]);
        expect(revoked).toMatchObject({
          status: "rejected",
          reason: { data: { status: 401 } },
        });
        const entries = await owner.collections.list();
        expect(entries.find((entry) => entry.id === id)).toEqual({
          id,
          name: "Agent-created child",
          parentId: parent.id,
        });
        expect(entries.some(({ name }) => name === input.name)).toBe(false);
        expect(await owner.collections.getGuidance({ id })).toMatchObject({
          description: "",
          revision: 0,
        });
      } finally {
        await agent.close();
        await server.stop(true);
      }
    });
    test("a file capture retried concurrently with the same draft ID publishes once", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const id = crypto.randomUUID();
      const before = await fixture.storedKeys();
      const input = {
        id,
        title: "Retried file capture",
        content: { kind: "file", file: new File(["repeatable"], "draft.txt") },
        collectionIds: [],
      } as const;
      const results = await Promise.all([
        owner.items.capture({ ...input, collectionIds: [] }),
        owner.items.capture({ ...input, collectionIds: [] }),
      ]);
      expect(results.map((result) => result.id)).toEqual([id, id]);
      expect(results[0]?.content).toEqual(results[1]?.content);
      expect(
        [...(await fixture.storedKeys())].filter((key) => !before.has(key))
      ).toHaveLength(1);
    });

    test("the owner can edit long Agent Content and publish normalized Sources", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const id = crypto.randomUUID();
      const content: ContentDocument = {
        version: 1,
        doc: {
          type: "doc",
          content: Array.from({ length: 21 }, (_, index) => ({
            type: "paragraph",
            content: [{ type: "text", text: `Paragraph ${index}` }],
          })),
        },
      };
      await fixture.db.insert(item).values({
        id,
        ownerId: fixture.ownerId,
        title: "Long Agent document",
        content,
        origin: "agent:Audit",
      });
      const url = "http://127.0.0.1:1/edited-source";
      const { revision } = await owner.items.update({
        id,
        revision: 0,
        content: {
          document: {
            ...content,
            doc: {
              ...content.doc,
              content: [
                ...content.doc.content,
                { type: "linkBlock", attrs: { url } },
                { type: "linkBlock", attrs: { url: `${url}#fragment` } },
              ],
            },
          },
          files: [],
        },
      });
      const saved = await owner.items.detail({ id });
      expect(saved.sources).toEqual([{ url, metadata: {} }]);
      expect(
        await safe(
          owner.items.capture({
            title: "Duplicate edited link",
            content: { kind: "text", text: "Duplicate" },
            sources: [{ url: `${url}#other` }],
            collectionIds: [],
          })
        )
      ).toMatchObject({ error: { code: "CONFLICT" } });
      await owner.items.update({
        id,
        revision,
        content: { document: content, files: [] },
      });
      const withoutLinks = await owner.items.detail({ id });
      expect(withoutLinks.sources).toEqual(saved.sources);
    });

    test("owner mutation boundaries reject malformed Unicode and future verification dates", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const section = await owner.collections.create({
        name: "Unicode validation",
        parentId: null,
      });
      const captured = await owner.items.capture({
        title: "Verification date validation",
        content: { kind: "text", text: "Original" },
        collectionIds: [],
      });
      const badRequest = { error: { code: "BAD_REQUEST" } };
      for (const invalid of ["bad\0text", "bad\uD800text"]) {
        expect(
          // oxlint-disable-next-line no-await-in-loop
          await Promise.all([
            safe(owner.collections.create({ name: invalid, parentId: null })),
            safe(
              owner.collections.updateGuidance({
                id: section.id,
                revision: 0,
                purpose: "",
                description: invalid,
                notes: invalid,
              })
            ),
            safe(owner.search.query({ query: invalid })),
            safe(
              owner.items.relationshipTargets({
                sourceItemId: captured.id,
                query: invalid,
              })
            ),
            safe(owner.items.inbox({ origin: invalid })),
            safe(
              owner.items.capture({
                title: "Invalid Content",
                content: { kind: "text", text: invalid },
                collectionIds: [],
              })
            ),
            safe(
              owner.items.update({
                id: captured.id,
                revision: 0,
                description: invalid,
              })
            ),
          ])
        ).toMatchObject([
          badRequest,
          badRequest,
          badRequest,
          badRequest,
          badRequest,
          badRequest,
          badRequest,
        ]);
      }
      expect(
        await safe(
          owner.collections.create({ name: "x".repeat(301), parentId: null })
        )
      ).toMatchObject(badRequest);
      await fixture.db
        .update(collection)
        .set({ name: "x".repeat(301) })
        .where(eq(collection.id, section.id));
      const collections = await owner.collections.list();
      expect(
        collections.find(({ id }) => id === section.id)?.name
      ).toHaveLength(301);
      expect(
        await safe(
          owner.items.setValidity({
            id: captured.id,
            revision: 0,
            validity: "verified",
            evidence: {
              date: "9999-12-31",
              scope: "Scope",
              version: "",
              conditions: "",
              notes: "",
            },
          })
        )
      ).toMatchObject(badRequest);
    });

    test("MCP discovery validates history filters and revision errors respect Read permission", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const captured = await owner.items.capture({
        title: "History filter contract",
        content: { kind: "text", text: "Original" },
        collectionIds: [],
      });
      await owner.items.archive({ id: captured.id });
      const active = await owner.items.capture({
        title: "Deprecated filter contract",
        content: { kind: "text", text: "Original" },
        collectionIds: [],
      });
      await owner.items.setValidity({
        id: active.id,
        revision: 0,
        validity: "deprecated",
      });
      const creator = await owner.agentAccess.create({
        name: "Create only audit",
        create: true,
        read: false,
      });
      const reader = await owner.agentAccess.create({
        name: "Read and create audit",
        create: true,
        read: true,
      });
      const revise = {
        name: "revise_item",
        arguments: { id: captured.id, revision: 0, title: "No access" },
      };
      await withAgentClient(creator.credential, async (agent) => {
        expectMcpToolError(await agent.callTool(revise), "NOT_FOUND");
        for (const invalid of ["bad\0text", "bad\uD800text"]) {
          expectMcpToolError(
            // oxlint-disable-next-line no-await-in-loop
            await agent.callTool({
              name: "create_collection",
              arguments: { parentId: crypto.randomUUID(), name: invalid },
            }),
            "BAD_REQUEST"
          );
          expectMcpToolError(
            // oxlint-disable-next-line no-await-in-loop
            await agent.callTool({
              name: "create_collection",
              arguments: {
                parentId: crypto.randomUUID(),
                name: "Valid name",
                description: invalid,
              },
            }),
            "BAD_REQUEST"
          );
        }
      });
      await withAgentClient(reader.credential, async (agent) => {
        expectMcpToolError(await agent.callTool(revise), "FORBIDDEN");
        expectMcpToolError(
          await agent.callTool({
            name: "list_collections",
            arguments: { unknown: true },
          }),
          "BAD_REQUEST"
        );
        expectMcpToolError(
          await agent.callTool({
            name: "search_library",
            arguments: { query: "contract", unknown: true },
          }),
          "BAD_REQUEST"
        );
        expect(
          await agent.callTool({
            name: "search_library",
            arguments: {
              lifecycle: "archived",
              query: "History filter contract",
            },
          })
        ).toMatchObject({
          structuredContent: {
            items: [expect.objectContaining({ id: captured.id })],
          },
        });
        expect(
          await agent.callTool({
            name: "search_library",
            arguments: {
              validity: "deprecated",
              query: "Deprecated filter contract",
            },
          })
        ).toMatchObject({
          structuredContent: {
            items: [expect.objectContaining({ id: active.id })],
          },
        });
      });
    });

    test("MCP Content revisions append only new link Sources without external metadata", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const { credential } = await owner.agentAccess.create({
        name: "Revision Sources",
        create: true,
        read: false,
      });
      await withAgentClient(credential, async (agent) => {
        const created = await agent.callTool({
          name: "create_item",
          arguments: {
            title: "Revision Sources",
            content: [{ kind: "text", text: "Original" }],
          },
        });
        const { id } = z
          .object({ id: z.uuid() })
          .parse(created.structuredContent);
        const url = "http://127.0.0.1:1/revision-source";
        const revised = await agent.callTool({
          name: "revise_item",
          arguments: {
            id,
            revision: 0,
            content: [
              { kind: "link", url },
              { kind: "link", url: `${url}#again` },
            ],
          },
        });
        expect(revised.structuredContent).toEqual({ id, revision: 1 });
        const detail = await owner.items.detail({ id });
        expect(detail.sources).toEqual([{ url, metadata: {} }]);
      });
    });
    test("MCP bounds ancestor guidance by Unicode characters and the current owner chain", async () => {
      const { first } = await fixture.sessions();
      const owner = fixture.libraryClient(first.headers);
      const foreignId = crypto.randomUUID();
      await fixture.db.insert(collection).values({
        id: foreignId,
        ownerId: fixture.otherId,
        name: "Other Library",
        notes: "Private to the other owner.",
      });
      const games = await owner.collections.create({
        name: "Ancestor guidance Games",
        parentId: null,
      });
      const tower = await owner.collections.create({
        name: "Kule",
        parentId: games.id,
      });
      const floor = await owner.collections.create({
        name: "Floor",
        parentId: tower.id,
      });
      const combat = await owner.collections.create({
        name: "Combat",
        parentId: floor.id,
      });
      const sibling = await owner.collections.create({
        name: "Sibling",
        parentId: floor.id,
      });
      const otherTree = await owner.collections.create({
        name: "Ancestor guidance other tree",
        parentId: null,
      });
      const setGuidance = async (id: string, notes: string) =>
        await owner.collections.updateGuidance({
          id,
          revision: 0,
          purpose: "",
          description: "",
          notes,
        });
      await setGuidance(games.id, "Game principles.");
      await setGuidance(tower.id, "Şiddet yok");
      await setGuidance(sibling.id, "Sibling guidance.");
      await setGuidance(otherTree.id, "Another game's guidance.");
      const ownGuidance = {
        purpose: "Encounter design",
        description: "Combat mechanics",
        notes: "C".repeat(9000),
      };
      await owner.collections.updateGuidance({
        id: combat.id,
        revision: 0,
        ...ownGuidance,
      });
      const { credential } = await owner.agentAccess.create({
        name: "Ancestor guidance reader",
        read: true,
        create: false,
      });
      await withAgentClient(credential, async (agent) => {
        const open = async (id: string) =>
          await agent.callTool({ name: "open_collection", arguments: { id } });
        const openGuidance = async (id: string) => {
          const result = await open(id);
          return result.structuredContent;
        };
        expect(await openGuidance(games.id)).toMatchObject({
          ancestorGuidance: { entries: [], omittedCount: 0 },
        });
        expect(await openGuidance(combat.id)).toMatchObject({
          ...ownGuidance,
          ancestorGuidance: {
            entries: [
              {
                id: games.id,
                name: games.name,
                purpose: "",
                description: "",
                notes: "Game principles.",
                truncated: false,
              },
              {
                id: tower.id,
                name: "Kule",
                purpose: "",
                description: "",
                notes: "Şiddet yok",
                truncated: false,
              },
            ],
            omittedCount: 0,
          },
        });

        const purpose = "P".repeat(7998);
        await owner.collections.updateGuidance({
          id: tower.id,
          revision: 1,
          purpose,
          description: "🎮Aextra",
          notes: "Cut before Notes.",
        });
        expect(await openGuidance(combat.id)).toMatchObject({
          ...ownGuidance,
          ancestorGuidance: {
            entries: [
              {
                id: tower.id,
                name: "Kule",
                purpose,
                description: "🎮A",
                notes: "",
                truncated: true,
              },
            ],
            omittedCount: 1,
          },
        });

        const notesPrefix = `${"N".repeat(7999)}🎮`;
        await owner.collections.updateGuidance({
          id: tower.id,
          revision: 2,
          purpose: "",
          description: "",
          notes: `${notesPrefix} extra notes`,
        });
        expect(await openGuidance(combat.id)).toMatchObject({
          ancestorGuidance: {
            entries: [
              {
                id: tower.id,
                name: "Kule",
                purpose: "",
                description: "",
                notes: notesPrefix,
                truncated: true,
              },
            ],
            omittedCount: 1,
          },
        });
        const { tools } = await agent.listTools();
        const description = tools.find(
          ({ name }) => name === "open_collection"
        )?.description;
        for (const guidance of [description, agent.getInstructions()]) {
          expect(guidance).toContain("as context");
          expect(guidance).toContain("no automatic precedence");
          expect(guidance?.toLowerCase()).toContain(
            "ask the user which guidance applies"
          );
          expect(guidance).toContain("open the relevant ancestor Collection");
        }

        expectMcpToolError(await open(foreignId), "NOT_FOUND");
        await fixture.db
          .update(collection)
          .set({ parentId: foreignId })
          .where(eq(collection.id, games.id));
        try {
          expect(await openGuidance(tower.id)).toMatchObject({
            ancestorGuidance: {
              entries: [
                {
                  id: games.id,
                  name: games.name,
                  purpose: "",
                  description: "",
                  notes: "Game principles.",
                  truncated: false,
                },
              ],
              omittedCount: 0,
            },
          });
        } finally {
          await fixture.db
            .update(collection)
            .set({ parentId: null })
            .where(eq(collection.id, games.id));
        }
      });
    });
  }
);
