/* oxlint-disable eslint/no-await-in-loop -- Items keep the order they are added in. */
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import type { RouterClient } from "@orpc/server";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import sharp from "sharp";

import { getDatabase } from "@/db/client.server";
import {
  account,
  session,
  user as userTable,
  verification,
} from "@/db/schema/auth";
import { serverEnv } from "@/env.server";
import type { CaptureInput } from "@/features/items/schemas";
import type { rpcRouter } from "@/server/orpc/router.server";

// The disposable database's owner; returns a session cookie.
export const ownerCookie = async () => {
  const db = getDatabase();
  const { BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: baseURL } = serverEnv;
  const { OWNER_ID: ownerId, OWNER_GOOGLE_SUBJECT: subject } = serverEnv;
  if (
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1" ||
    !db ||
    ownerId === undefined ||
    subject === undefined
  ) {
    throw new Error("Configure the disposable test services");
  }
  const { test } = await betterAuth({
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { account, session, user: userTable, verification },
    }),
    baseURL,
    secret,
    plugins: [testUtils()],
    logger: { disabled: true },
  }).$context;
  const [owner] = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(eq(userTable.id, ownerId));
  if (!owner) {
    await test.saveUser(
      test.createUser({
        id: ownerId,
        email: "owner@example.test",
        emailVerified: true,
      })
    );
    await db.insert(account).values({
      id: crypto.randomUUID(),
      userId: ownerId,
      accountId: subject,
      providerId: "google",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }
  const { headers } = await test.login({ userId: ownerId });
  const cookie = headers.get("cookie");
  if (cookie === null) {
    throw new Error("Missing session cookie");
  }
  return cookie;
};

const prose =
  "Keep the reading column narrow and let the content carry the page. ";
const paragraphs = (count: number, prefix: string) =>
  Array.from({ length: count }, (_, index) => ({
    type: "listItem" as const,
    content: [
      {
        type: "paragraph" as const,
        content: [
          { type: "text" as const, text: `${prefix} ${index}. ` },
          {
            type: "text" as const,
            text: prose.repeat(3),
            marks: [{ type: "italic" as const }],
          },
        ],
      },
    ],
  }));
const code = (lines: number) =>
  Array.from(
    { length: lines },
    (_, index) =>
      `export const value${index} = (input: string) => ({ id: ${index}, label: \`\${input}-${index}\` });`
  ).join("\n");
const starts = (kind: string) => ({
  type: "paragraph" as const,
  content: [{ type: "text" as const, text: `Marker ${kind} begins here.` }],
});

const image = async (index: number) => {
  const width = 1600;
  const height = 1000;
  // Noise keeps the files as heavy as real screenshots.
  const bytes = await sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 40 * index, g: 90, b: 160 },
      noise: { type: "gaussian", mean: 128, sigma: 12 },
    },
  })
    .png()
    .toBuffer();
  return new File([new Uint8Array(bytes)], `screen-${index}.png`, {
    type: "image/png",
  });
};

export const itemKinds = ["short", "long", "code", "images", "files"] as const;
export type ItemKind = (typeof itemKinds)[number];

const document = (
  content: object[],
  files: { assetId: string; file: File }[] = []
) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Capture validates the document.
  ({
    document: { version: 1, doc: { type: "doc", content } },
    files,
  }) as Extract<CaptureInput["content"], { document: unknown }>;
const stored = (type: "image" | "file", file: File, relativePath?: string) => {
  const assetId = crypto.randomUUID();
  return {
    node: {
      type,
      attrs: {
        assetId,
        filename: file.name,
        mediaType: file.type,
        size: file.size,
        ...(relativePath !== undefined && { relativePath }),
      },
    },
    entry: { assetId, file },
  };
};

const contents = async (
  kind: ItemKind
): Promise<Extract<CaptureInput["content"], { document: unknown }>> => {
  switch (kind) {
    case "short": {
      return document([starts(kind)]);
    }
    case "long": {
      return document([
        starts(kind),
        ...Array.from({ length: 8 }, (_, index) => [
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: `Section ${index}` }],
          },
          { type: "bulletList", content: paragraphs(40, `Point ${index}`) },
        ]).flat(),
      ]);
    }
    case "code": {
      return document([
        starts(kind),
        ...["typescript", "tsx", "javascript"].map((language) => ({
          type: "codeBlock",
          attrs: { language },
          content: [{ type: "text", text: code(300) }],
        })),
      ]);
    }
    case "images": {
      const images = await Promise.all(
        Array.from({ length: 8 }, async (_, index) =>
          stored("image", await image(index))
        )
      );
      return document(
        [starts(kind), ...images.map(({ node }) => node)],
        images.map(({ entry }) => entry)
      );
    }
    case "files": {
      const files = Array.from({ length: 18 }, (_, index) =>
        stored(
          "file",
          new File([code(120)], `module-${index}.ts`, { type: "text/plain" }),
          `src/part-${index % 4}/module-${index}.ts`
        )
      );
      return document(
        [starts(kind), ...files.map(({ node }) => node)],
        files.map(({ entry }) => entry)
      );
    }
    default: {
      throw new Error("Unknown Item kind");
    }
  }
};

export const itemTitle = (kind: ItemKind) => `Performance ${kind}`;

// One Item of each kind over a Library of ordinary size.
export const seedLibrary = async (client: RouterClient<typeof rpcRouter>) => {
  const collections = await client.collections.list();
  const name = "Performance";
  const space =
    collections.find((entry) => entry.name === name) ??
    (await client.collections.create({ name, parentId: null }));
  const page = await client.collections.listItems({ id: space.id, page: 0 });
  const seeded = new Map(page.items.map((entry) => [entry.title, entry.id]));
  if (seeded.size === 0) {
    for (let index = 0; index < 60; index += 1) {
      await client.items.capture({
        title: `Filler ${index}`,
        content: { kind: "text", text: prose },
        collectionIds: index % 2 === 0 ? [] : [collections[0]?.id ?? space.id],
      });
    }
    for (const kind of itemKinds) {
      const { id } = await client.items.capture({
        title: itemTitle(kind),
        content: await contents(kind),
        collectionIds: [space.id],
        tags: ["performance"],
      });
      seeded.set(itemTitle(kind), id);
    }
  }
  return {
    spaceId: space.id,
    itemId: (kind: ItemKind) => {
      const id = seeded.get(itemTitle(kind));
      if (id === undefined) {
        throw new Error(`Missing ${kind} Item`);
      }
      return id;
    },
  };
};
