import { expect } from "@playwright/test";
import { z } from "zod";

import { connectAgent } from "./fixtures/agent-client";
import { test } from "./fixtures/browser";
import { inspector, openInspectorTab } from "./fixtures/item-page";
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
  const agentName = `Web Revision Agent ${crypto.randomUUID().slice(0, 8)}`;
  const { credential } = await owner.agentAccess.create({
    name: agentName,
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
        summary: "Agent summary of the recipe",
        content: [
          instructions,
          {
            kind: "text",
            format: "markdown",
            text: "## Agent steps\n\n- Check the recipe",
          },
          { kind: "attachment", assetId },
        ],
      },
    });
    expect(updated.structuredContent).toEqual({ id, revision: 1 });
    await page.goto(`/items/${id}`);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByText("Agent's test instructions")).toBeVisible();
    // Agent text is Markdown; the summary reads under the title.
    await expect(
      page.getByRole("heading", { name: "Agent steps", level: 2 })
    ).toBeVisible();
    await expect(page.getByText("Agent summary of the recipe")).toBeVisible();
    await expect(
      page.getByRole("region", { name: "How this Item got here" })
    ).toContainText(`${agentName} added ${filename}`);
    const content = page.getByRole("region", { name: "Content", exact: true });
    // Every block is the Agent's, so the stored text file previews inline and names its origin.
    await expect(
      content.getByText("Check the recipe.", { exact: true })
    ).toBeVisible();
    await expect(
      content
        .locator("div")
        .filter({
          hasText: filename,
          has: page.getByRole("button", { name: `Copy ${filename}` }),
        })
        .last()
    ).toContainText(agentName);
    // Reviewing in the web app protects the Item from further Agent edits.
    const origin = inspector(page).getByRole("region", {
      name: "Origin",
      exact: true,
    });
    await expect(origin).toContainText("Tag recipe-revision");
    await expect(
      inspector(page)
        .getByRole("region", { name: "Tags", exact: true })
        .getByText("recipe-revision", { exact: true })
    ).toBeVisible();
    await expect(origin).not.toContainText("Protected from agent edits");
    await openInspectorTab(page, "Organize");
    const maturity = page.getByRole("region", { name: "Maturity" });
    const reviewed = maturity.getByRole("radio", {
      name: "Reviewed",
      exact: true,
    });
    const raw = maturity.getByRole("radio", { name: "Raw", exact: true });
    await reviewed.click();
    await expect(reviewed).toBeChecked();
    await raw.click();
    await expect(raw).toBeChecked();
    await openInspectorTab(page, "Details");
    await expect(origin).toContainText("Protected from agent edits");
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
    await openInspectorTab(page, "Organize");
    await expect(
      page
        .getByRole("region", { name: "Maturity" })
        .getByRole("radio", { name: "Raw", exact: true })
    ).toBeChecked();
  } finally {
    await agent.close();
  }
});
