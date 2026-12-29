import { expect } from "@playwright/test";

import { connectAgent } from "./fixtures/agent-client";
import { test } from "./fixtures/browser";
import { ownerClient } from "./fixtures/owner-client";

test.use({ trace: "off", screenshot: "off", video: "off" });
test.skip(
  process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
  "Requires the isolated owner fixture"
);

test("Agent discovers Spaces and pages through direct child Collections", async ({
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const name = `000 Collection discovery ${crypto.randomUUID()}`;
  const space = await owner.collections.create({ name, parentId: null });
  const children = await Promise.all(
    Array.from(
      { length: 25 },
      async (_, index) =>
        await owner.collections.create({
          name: `Patterns ${String(index).padStart(2, "0")}`,
          parentId: space.id,
        })
    )
  );
  const [child] = children;
  if (!child) {
    throw new Error("Missing test Collection");
  }
  await owner.collections.updateGuidance({
    id: child.id,
    purpose: "",
    description: "Accessible navigation patterns.",
    notes: "Guidance loaded when the Collection opens.",
    revision: 0,
  });
  const nested = await owner.collections.create({
    name: "Breadcrumb",
    parentId: child.id,
  });
  const connection = await owner.agentAccess.create({
    name,
    read: true,
    create: false,
  });

  const client = await connectAgent(baseURL, connection.credential);
  const list = async (args: { parentId?: string; page?: number }) => {
    const { structuredContent } = await client.callTool({
      name: "list_collections",
      arguments: args,
    });
    return structuredContent;
  };
  try {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toContain("list_collections");
    expect(await list({})).toMatchObject({
      collections: expect.arrayContaining([
        { ...space, path: [name], description: "" },
      ]),
    });
    expect(await list({ parentId: space.id })).toEqual({
      collections: children.slice(0, 24).map((entry) => ({
        ...entry,
        path: [name, entry.name],
        description:
          entry.id === child.id ? "Accessible navigation patterns." : "",
      })),
      hasNext: true,
    });
    expect(await list({ parentId: space.id, page: 1 })).toEqual({
      collections: [
        { ...children[24], description: "", path: [name, "Patterns 24"] },
      ],
      hasNext: false,
    });
    expect(await list({ parentId: child.id })).toEqual({
      collections: [
        { ...nested, description: "", path: [name, child.name, "Breadcrumb"] },
      ],
      hasNext: false,
    });
    expect(await list({ parentId: nested.id })).toEqual({
      collections: [],
      hasNext: false,
    });
  } finally {
    await client.close();
  }
});

test("Agent opens the same Collection guidance and direct Active Items as the web", async ({
  context,
  baseURL,
  page,
}) => {
  const owner = await ownerClient(context, baseURL);
  const name = `Breadcrumb ${crypto.randomUUID()}`;
  const space = await owner.collections.create({
    name: `Design / ${name}`,
    parentId: null,
  });
  const breadcrumb = await owner.collections.create({
    name,
    parentId: space.id,
  });
  const nested = await owner.collections.create({
    name: "Examples",
    parentId: breadcrumb.id,
  });
  const guidance = {
    purpose: "Find accessible navigation patterns.",
    description: "Breadcrumb examples across screen sizes.",
    notes: "Prefer keyboard-accessible examples.",
  };
  await owner.collections.updateGuidance({
    id: breadcrumb.id,
    revision: 0,
    ...guidance,
  });
  await owner.collections.setDefaultView({
    id: breadcrumb.id,
    defaultView: "gallery",
  });
  const capture = async (title: string, collectionIds: string[]) =>
    await owner.items.capture({
      title,
      itemType: "Recipe",
      content: { kind: "text", text: "Original Content" },
      collectionIds,
    });
  const shared = await capture("A keyboard-accessible breadcrumb", [
    breadcrumb.id,
    nested.id,
  ]);
  const archived = await capture("Archived example", [breadcrumb.id]);
  await owner.items.archive({ id: archived.id });
  const trashed = await capture("Trashed example", [breadcrumb.id]);
  await owner.items.trash({ id: trashed.id });
  await capture("Nested only example", [nested.id]);
  await owner.items.setValidity({
    id: shared.id,
    revision: 0,
    validity: "deprecated",
  });
  const connection = await owner.agentAccess.create({
    name,
    read: true,
    create: false,
  });

  await page.goto(`/collections/${breadcrumb.id}`);
  await expect(page.getByText(guidance.purpose, { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Collection actions" }).click();
  await page.getByRole("menuitem", { name: "Collection guidance" }).click();
  const sheet = page.getByRole("dialog", { name: "Collection guidance" });
  await expect(
    sheet.getByText(guidance.description, { exact: true })
  ).toBeVisible();
  await expect(sheet.getByText(guidance.notes, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Default view: Gallery")).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Collection Items" }).getByRole("link")
  ).toHaveText([shared.title]);

  const client = await connectAgent(baseURL, connection.credential);
  const open = async (args: {
    id?: string;
    name?: string;
    itemPage?: number;
  }) => await client.callTool({ name: "open_collection", arguments: args });
  try {
    const opened = await open({ name });
    expect(opened.structuredContent).toEqual({
      ...breadcrumb,
      ...guidance,
      ancestorGuidance: { entries: [], omittedCount: 0 },
      path: [space.name, name],
      defaultView: "gallery",
      children: [
        { ...nested, description: "", path: [space.name, name, "Examples"] },
      ],
      hasMoreChildren: false,
      items: [
        {
          id: shared.id,
          title: shared.title,
          itemType: "Recipe",
          description: null,
          createdAt: expect.any(String),
          validity: "deprecated",
          supersededBy: [],
          supersededByCount: 0,
        },
      ],
      hasMoreItems: false,
    });
    const emptyPage = await open({ id: breadcrumb.id, itemPage: 1 });
    expect(emptyPage.structuredContent).toMatchObject({
      id: breadcrumb.id,
      ancestorGuidance: null,
      items: [],
      hasMoreItems: false,
    });

    const missing = await open({ name: `Missing ${name}` });
    expect(missing).toMatchObject({
      isError: true,
      content: [
        { type: "text", text: expect.stringContaining('"code":"NOT_FOUND"') },
      ],
    });
    const invalid = await open({ name, id: breadcrumb.id });
    expect(invalid).toMatchObject({
      isError: true,
      content: [
        { type: "text", text: expect.stringContaining('"code":"BAD_REQUEST"') },
      ],
    });
    await owner.collections.create({ name, parentId: null });
    const ambiguous = await open({ name });
    expect(ambiguous).toMatchObject({
      isError: true,
      content: [
        { type: "text", text: expect.stringContaining('"code":"CONFLICT"') },
      ],
    });
    const byId = await open({ id: breadcrumb.id });
    expect(byId.structuredContent).toEqual(opened.structuredContent);

    const moreItems = await Promise.all(
      Array.from(
        { length: 24 },
        async (_, index) =>
          await capture(`Direct example ${index}`, [breadcrumb.id])
      )
    );
    const firstPage = await open({ id: breadcrumb.id });
    expect(firstPage.structuredContent).toMatchObject({
      hasMoreItems: true,
      items: expect.arrayContaining(
        moreItems.map(({ id }) => expect.objectContaining({ id }))
      ),
    });
    const secondPage = await open({ id: breadcrumb.id, itemPage: 1 });
    expect(secondPage.structuredContent).toMatchObject({
      ancestorGuidance: null,
      items: [{ id: shared.id }],
      hasMoreItems: false,
    });
  } finally {
    await client.close();
  }
});

test("Agent reads the current ancestor guidance separately from the opened Collection", async ({
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const games = await owner.collections.create({
    name: `Games ${crypto.randomUUID()}`,
    parentId: null,
  });
  const tower = await owner.collections.create({
    name: "Kule",
    parentId: games.id,
  });
  const combat = await owner.collections.create({
    name: "Combat",
    parentId: tower.id,
  });
  const arena = await owner.collections.create({
    name: "Arena",
    parentId: games.id,
  });
  const guidance = { purpose: "", description: "", notes: "Şiddet yok" };
  const arenaGuidance = { purpose: "", description: "", notes: "Use teams." };
  const combatGuidance = {
    purpose: "Design encounters",
    description: "Combat mechanics",
    notes: "Keep controls readable.",
  };
  await owner.collections.updateGuidance({
    id: tower.id,
    revision: 0,
    ...guidance,
  });
  await owner.collections.updateGuidance({
    id: combat.id,
    revision: 0,
    ...combatGuidance,
  });
  await owner.collections.updateGuidance({
    id: arena.id,
    revision: 0,
    ...arenaGuidance,
  });
  const { credential } = await owner.agentAccess.create({
    name: games.name,
    read: true,
    create: false,
  });
  const agent = await connectAgent(baseURL, credential);
  const openCombat = async () => {
    const result = await agent.callTool({
      name: "open_collection",
      arguments: { id: combat.id },
    });
    return result.structuredContent;
  };
  try {
    expect(await openCombat()).toMatchObject({
      ...combatGuidance,
      ancestorGuidance: {
        entries: [
          { id: tower.id, name: "Kule", ...guidance, truncated: false },
        ],
        omittedCount: 0,
      },
    });
    await owner.collections.move({ id: combat.id, parentId: arena.id });
    expect(await openCombat()).toMatchObject({
      ...combatGuidance,
      path: [games.name, "Arena", "Combat"],
      ancestorGuidance: {
        entries: [
          { id: arena.id, name: "Arena", ...arenaGuidance, truncated: false },
        ],
        omittedCount: 0,
      },
    });
  } finally {
    await agent.close();
  }
});

test("Collection tools use the current read permission of a connected Agent", async ({
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const name = `Read scope ${crypto.randomUUID()}`;
  const space = await owner.collections.create({ name, parentId: null });
  const connection = await owner.agentAccess.create({
    name,
    read: false,
    create: true,
  });
  const client = await connectAgent(baseURL, connection.credential);
  const list = { name: "list_collections", arguments: { parentId: space.id } };
  const open = { name: "open_collection", arguments: { id: space.id } };

  try {
    const forbidden = {
      isError: true,
      content: [
        { type: "text", text: expect.stringContaining('"code":"FORBIDDEN"') },
      ],
    };
    expect(await client.callTool(list)).toMatchObject(forbidden);
    expect(await client.callTool(open)).toMatchObject(forbidden);

    await owner.agentAccess.update({
      id: connection.connection.id,
      read: true,
      create: false,
    });
    const listed = await client.callTool(list);
    expect(listed.structuredContent).toEqual({
      collections: [],
      hasNext: false,
    });
    const opened = await client.callTool(open);
    expect(opened.structuredContent).toMatchObject({
      id: space.id,
    });

    await owner.agentAccess.revoke({ id: connection.connection.id });
    await expect(client.callTool(open)).rejects.toMatchObject({
      data: { status: 401 },
    });
  } finally {
    await client.close();
  }
});

test("a child Collection shows its original Agent connection in the web Library", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const entries = await owner.collections.list();
  const parent = entries.find(
    ({ name, parentId }) => name === "Engineering" && parentId === null
  );
  if (!parent) {
    throw new Error("Missing Engineering Space");
  }
  const suffix = crypto.randomUUID();
  const name = `Drizzle ${suffix}`;
  const creator = await owner.agentAccess.create({
    name: `Drizzle Agent ${suffix}`,
    read: false,
    create: true,
  });
  const second = await owner.agentAccess.create({
    name: `Drizzle retry ${suffix}`,
    read: false,
    create: true,
  });
  const creatingAgent = await connectAgent(baseURL, creator.credential);
  const retryingAgent = await connectAgent(baseURL, second.credential);
  const description = "PostgreSQL schema and query examples.";
  try {
    const created = await creatingAgent.callTool({
      name: "create_collection",
      arguments: { name, parentId: parent.id, description },
    });
    const updatedEntries = await owner.collections.list();
    const child = updatedEntries.find(
      (entry) => entry.name === name && entry.parentId === parent.id
    );
    if (!child) {
      throw new Error("Missing Agent-created Collection");
    }
    expect(created.structuredContent).toEqual({ ...child, created: true });
    const repeated = await retryingAgent.callTool({
      name: "create_collection",
      arguments: {
        name,
        parentId: parent.id,
        description: "Different description for the same Collection.",
      },
    });
    expect(repeated.structuredContent).toEqual({
      ...child,
      created: false,
    });

    await owner.agentAccess.revoke({ id: creator.connection.id });
    expect(await owner.collections.getGuidance({ id: child.id })).toMatchObject(
      {
        origin: {
          connectionId: creator.connection.id,
          name: creator.connection.name,
        },
      }
    );
    await page.goto(`/collections/${parent.id}`);
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(`/collections/${child.id}`);
    await expect(
      page.getByRole("heading", { name, exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Collection actions" }).click();
    await page.getByRole("menuitem", { name: "Collection guidance" }).click();
    const guidance = page.getByRole("dialog", { name: "Collection guidance" });
    await expect(
      guidance.getByText(description, { exact: true })
    ).toBeVisible();
    await expect(guidance.getByText("Origin", { exact: true })).toBeVisible();
    await expect(
      guidance.getByText(creator.connection.name, { exact: true })
    ).toBeVisible();
    const creatorId = guidance.getByText(
      `Agent connection ID ${creator.connection.id}`,
      { exact: true }
    );
    await expect(creatorId).toBeVisible();
    await expect(
      guidance.getByText(`Agent connection ID ${second.connection.id}`, {
        exact: true,
      })
    ).toHaveCount(0);

    await guidance
      .getByRole("button", { name: "Edit guidance", exact: true })
      .click();
    await guidance.getByLabel("Description").fill("Updated guidance.");
    await guidance
      .getByRole("button", { name: "Done", exact: true })
      .press("Enter");
    await expect(guidance.getByText("Updated guidance.")).toBeVisible();
    await expect(
      guidance.getByText(creator.connection.name, { exact: true })
    ).toBeVisible();
    await expect(creatorId).toBeVisible();
  } finally {
    await creatingAgent.close();
    await retryingAgent.close();
  }
});
