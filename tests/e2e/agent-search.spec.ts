import { expect } from "@playwright/test";

import { connectAgent } from "./fixtures/agent-client";
import { test } from "./fixtures/browser";
import { ownerClient } from "./fixtures/owner-client";

test.use({ trace: "off", screenshot: "off", video: "off" });
test.skip(
  process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
  "Requires the isolated owner fixture"
);

test("Agent searches by task and pages through compact results in web search order", async ({
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const query = `sidebar ${crypto.randomUUID()}`;
  const body = "Use arrow keys to navigate. ".repeat(24);
  const capture = async (title: string) =>
    await owner.items.capture({
      title,
      itemType: "Recipe",
      content: { kind: "text", text: body },
      collectionIds: [],
    });
  const exact = await capture(query);
  await Promise.all(
    Array.from(
      { length: 24 },
      async (_, index) => await capture(`${query} example ${index}`)
    )
  );
  const connection = await owner.agentAccess.create({
    name: query,
    read: true,
    create: false,
  });
  const client = await connectAgent(baseURL, connection.credential);
  const search = async (args: { query: string; page?: number }) =>
    await client.callTool({ name: "search_library", arguments: args });

  try {
    const { tools } = await client.listTools();
    expect(tools.find(({ name }) => name === "search_library")).toMatchObject({
      description: expect.stringContaining("explicitly requested by the user"),
      annotations: { readOnlyHint: true },
    });
    const checkPage = async (page: number, size: number, hasNext: boolean) => {
      const result = await search(page === 0 ? { query } : { query, page });
      const web = await owner.search.query({ query, page });
      expect(web.items).toHaveLength(size);
      expect(result.structuredContent).toEqual({
        hasNext,
        collections: [],
        items: web.items.map(
          ({
            id,
            title,
            itemType,
            description,
            summary,
            lifecycle,
            validity,
            stance,
            origin,
            maturity,
            memberships,
            supersededBy,
            supersededByCount,
          }) => ({
            id,
            title,
            itemType,
            description,
            summary,
            lifecycle,
            validity,
            stance,
            origin,
            maturity,
            memberships,
            supersededBy,
            supersededByCount,
          })
        ),
      });
      return web.items[0];
    };
    const first = await checkPage(0, 24, true);
    expect(first).toMatchObject({ id: exact.id, title: query });
    expect(first?.summary.length).toBeLessThanOrEqual(300);
    await checkPage(1, 1, false);
    expect(
      await client.callTool({ name: "search_library", arguments: {} })
    ).toMatchObject({ isError: true });
  } finally {
    await client.close();
  }
});

test("Agent search uses web Membership scope and independent history filters", async ({
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const token = crypto.randomUUID();
  const query = `sidebar ${token}`;
  const space = await owner.collections.create({
    name: `Design ${token}`,
    parentId: null,
  });
  const patterns = await owner.collections.create({
    name: `Sidebar patterns ${token}`,
    parentId: space.id,
  });
  const examples = await owner.collections.create({
    name: `Sidebar examples ${token}`,
    parentId: patterns.id,
  });
  const capture = async (
    label: string,
    collectionIds: string[],
    stance?: "alternative" | "avoid"
  ) =>
    await owner.items.capture({
      title: `${query} ${label}`,
      content: { kind: "text", text: "Accessible sidebar navigation." },
      collectionIds,
      stance,
    });
  const shared = await capture("shared", [space.id, patterns.id]);
  const nested = await capture("nested", [examples.id]);
  const archived = await capture("old", [space.id], "alternative");
  const deprecated = await capture("superseded", [space.id], "avoid");
  const trashed = await capture("discarded", [space.id], "avoid");
  await capture("out of scope", []);
  await owner.items.archive({ id: archived.id });
  await owner.items.setValidity({
    id: deprecated.id,
    revision: 0,
    validity: "deprecated",
  });
  await owner.items.trash({ id: trashed.id });

  const connection = await owner.agentAccess.create({
    name: query,
    read: true,
    create: false,
  });
  const client = await connectAgent(baseURL, connection.credential);
  const search = async (
    filters: Parameters<typeof owner.search.query>[0],
    expectedItemIds: string[],
    expectedCollectionIds: string[]
  ) => {
    const args = { ...filters, query, collectionId: space.id };
    const web = await owner.search.query(args);
    expect(web.items).toHaveLength(expectedItemIds.length);
    expect(new Set(web.items.map(({ id }) => id))).toEqual(
      new Set(expectedItemIds)
    );
    expect(
      new Set(web.collections.map(({ collectionId }) => collectionId))
    ).toEqual(new Set(expectedCollectionIds));
    const result = await client.callTool({
      name: "search_library",
      arguments: args,
    });
    expect(result.structuredContent).toMatchObject({
      items: web.items.map(({ id, lifecycle, stance, validity }) => ({
        id,
        lifecycle,
        stance,
        validity,
      })),
      collections: web.collections,
      hasNext: false,
    });
    return result.structuredContent;
  };

  try {
    await search({}, [shared.id, nested.id], [examples.id, patterns.id]);
    await search({ directOnly: true }, [shared.id], [patterns.id]);
    const archivedResults = await search(
      { directOnly: true, includeArchived: true },
      [archived.id, shared.id],
      [patterns.id]
    );
    expect(archivedResults).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({
          id: archived.id,
          lifecycle: "archived",
          stance: "alternative",
        }),
      ]),
    });
    const deprecatedResults = await search(
      { directOnly: true, includeDeprecated: true },
      [deprecated.id, shared.id],
      [patterns.id]
    );
    expect(deprecatedResults).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({
          id: deprecated.id,
          validity: "deprecated",
          stance: "avoid",
        }),
      ]),
    });
    await search(
      { includeArchived: true, includeDeprecated: true },
      [archived.id, deprecated.id, shared.id, nested.id],
      [examples.id, patterns.id]
    );
  } finally {
    await client.close();
  }
});

test("Agent search separates empty results, current read permission and revocation", async ({
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const query = `Missing sidebar ${crypto.randomUUID()}`;
  const connection = await owner.agentAccess.create({
    name: query,
    read: false,
    create: true,
  });
  const client = await connectAgent(baseURL, connection.credential);
  const search = async () =>
    await client.callTool({ name: "search_library", arguments: { query } });

  try {
    const forbidden = {
      isError: true,
      content: [
        { type: "text", text: expect.stringContaining('"code":"FORBIDDEN"') },
      ],
    };
    expect(await search()).toMatchObject(forbidden);
    await owner.agentAccess.update({
      id: connection.connection.id,
      read: true,
      create: false,
    });
    const empty = await search();
    expect(empty.structuredContent).toEqual({
      items: [],
      collections: [],
      hasNext: false,
    });
    await owner.agentAccess.update({
      id: connection.connection.id,
      read: false,
      create: true,
    });
    expect(await search()).toMatchObject(forbidden);
    await owner.agentAccess.revoke({ id: connection.connection.id });
    await expect(search()).rejects.toMatchObject({ data: { status: 401 } });
  } finally {
    await client.close();
  }
});
