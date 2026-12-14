import { expect } from "@playwright/test";
import { z } from "zod";

import { connectAgent } from "./fixtures/agent-client";
import { test } from "./fixtures/browser";
import { ownerClient } from "./fixtures/owner-client";

test("reviewing an Agent Item in the web app permanently closes Agent edits", async ({
  page,
  baseURL,
  context,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const { credential } = await owner.agentAccess.create({
    name: "Web Revision Agent",
    create: true,
    read: true,
  });
  const agent = await connectAgent(baseURL, credential);
  try {
    const title = `Reviewable recipe ${crypto.randomUUID()}`;
    const instructions = { kind: "text", text: "Agent's test instructions" };
    const created = await agent.callTool({
      name: "create_item",
      arguments: { title, content: [instructions] },
    });
    const { id } = z.object({ id: z.uuid() }).parse(created.structuredContent);
    const filename = "revision-checklist.txt";
    const form = new FormData();
    form.set("paths", JSON.stringify([filename]));
    form.append("files", new File(["Check the recipe."], filename));
    const upload = await fetch(new URL("/api/agent/uploads", baseURL), {
      method: "POST",
      headers: { Authorization: `Bearer ${credential}` },
      body: form,
    });
    expect(upload.status).toBe(201);
    const {
      uploadBatchId,
      attachments: [{ assetId }],
    } = z
      .object({
        uploadBatchId: z.uuid(),
        attachments: z.tuple([z.object({ assetId: z.uuid() })]),
      })
      .parse(await upload.json());
    const updated = await agent.callTool({
      name: "revise_item",
      arguments: {
        id,
        revision: 0,
        tags: ["recipe-revision"],
        uploadBatchId,
        content: [instructions, { kind: "attachment", assetId }],
      },
    });
    expect(updated.structuredContent).toEqual({ id, revision: 1 });
    await page.goto(`/items/${id}`);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByText("Agent's test instructions")).toBeVisible();
    const content = page.getByRole("region", { name: "Content", exact: true });
    await expect(
      content
        .locator('div:has(> p:text-is("Web Revision Agent (Agent)"))')
        .filter({
          has: page.getByRole("button", { name: `Download ${filename}` }),
        })
    ).toBeVisible();
    await page.getByRole("button", { name: "Mark as reviewed" }).click();
    const raw = page.getByRole("button", { name: "Mark as raw" });
    await expect(raw).toBeVisible();
    await page.getByRole("button", { name: "Other properties" }).click();
    await expect(
      page.getByText("recipe-revision · Web Revision Agent (Agent)", {
        exact: true,
      })
    ).toBeVisible();
    await raw.click();
    await expect(
      page.getByRole("button", { name: "Mark as reviewed" })
    ).toBeVisible();
    const locked = await agent.callTool({
      name: "revise_item",
      arguments: { id, revision: 3, title: "Rejected rewrite" },
    });
    expect(locked.isError).toBe(true);
    expect(locked.content).toEqual([
      expect.objectContaining({
        type: "text",
        text: expect.stringContaining('"code":"ITEM_LOCKED"'),
      }),
    ]);
    await page.reload();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Maturity" })
        .getByText("Raw", { exact: true })
    ).toBeVisible();
  } finally {
    await agent.close();
  }
});
