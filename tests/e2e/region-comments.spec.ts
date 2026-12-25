import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import sharp from "sharp";

import { test } from "./fixtures/browser";
import { editItem } from "./fixtures/item-page";
import { ownerClient } from "./fixtures/owner-client";

const dragRegion = async (
  page: Page,
  image: Locator,
  [startX, startY, endX, endY]: [number, number, number, number]
) => {
  await image.scrollIntoViewIfNeeded();
  const bounds = await image.boundingBox();
  if (!bounds || bounds.height === 0) {
    throw new Error(
      "The original image must be visible before selecting a region"
    );
  }
  await page.mouse.move(
    bounds.x + bounds.width * startX,
    bounds.y + bounds.height * startY
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds.x + bounds.width * endX,
    bounds.y + bounds.height * endY,
    { steps: 4 }
  );
  await page.mouse.up();
};

const dashboard = async () =>
  await sharp(
    Buffer.from(
      '<svg width="1440" height="960" viewBox="0 0 480 320"><path fill="#ecf2fa" d="M0 0h480v320H0z"/><path fill="#293b54" d="M0 0h70v320H0z"/><path fill="#356ddb" d="M96 98h144v92H96z"/><path fill="#4b9c88" d="M266 140h185v132H266z"/></svg>'
    )
  )
    .png()
    .toBuffer();

test("the owner can add and edit two regions across an original dashboard image", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const filename = "dashboard.png";
  const original = await dashboard();
  const { id } = await owner.items.capture({
    title: "Dashboard region comments",
    collectionIds: [],
    content: {
      kind: "image",
      file: new File([new Uint8Array(original)], filename, {
        type: "image/png",
      }),
    },
  });

  await page.goto(`/items/${id}`);
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(content.getByRole("img", { name: filename })).toBeVisible();
  // Region comments live in the image viewer (Paper 05.4).
  const inspect = content.getByRole("button", {
    name: `Inspect image: ${filename}`,
  });
  const canvas = page.getByRole("region", { name: "Original image" });
  const details = page.getByRole("complementary", { name: "Image details" });
  const image = canvas.getByRole("img", { name: filename });
  // Retries the click: the development server may still be hydrating.
  const openViewer = async () => {
    await expect(async () => {
      await inspect.click();
      await expect(image).toBeVisible({ timeout: 1000 });
    }).toPass();
  };
  await openViewer();
  // The viewer has its own address: a reload keeps it and Back leaves it.
  await page.reload();
  await expect(image).toBeVisible();
  await page.goBack();
  await expect(inspect).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/items/${id}$`, "u"));
  await openViewer();
  await details.getByRole("tab", { name: /Region comments/u }).click();
  const save = details.getByRole("button", { name: "Save", exact: true });
  const add = details.getByRole("button", { name: "Add comment", exact: true });
  const comment = details.getByRole("textbox", { name: "Comment" });

  await add.click();
  await dragRegion(page, image, [0.125, 0.25, 0.375, 0.5]);
  await comment.fill("Group the totals");
  await save.click();
  const first = details.getByRole("button", { name: /Group the totals/u });
  await expect(first).toBeVisible();

  await add.click();
  await dragRegion(page, image, [0.875, 0.875, 0.625, 0.625]);
  await comment.fill("Keep the trend visible");
  await save.click();
  const second = details.getByRole("button", {
    name: /Keep the trend visible/u,
  });
  await expect(second).toBeVisible();

  await canvas.getByRole("button", { name: "Select region 1" }).click();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  const edit = first
    .locator("..")
    .getByRole("button", { name: "Edit comment" });
  await edit.press("Enter");
  await expect(comment).toBeFocused();
  await expect(comment).toBeInViewport();
  const regionEditor = canvas.getByRole("group", { name: "Adjust region 1" });
  const selection = regionEditor.locator(
    '[data-slot="image-cropper-selection"]'
  );
  const previousBounds = await selection.boundingBox();
  expect(previousBounds).not.toBeNull();
  await selection.press("ArrowRight");
  await expect
    .poll(async () => {
      const bounds = await selection.boundingBox();
      return bounds?.x ?? 0;
    })
    .toBeGreaterThan(previousBounds?.x ?? 0);
  await selection.press("ArrowLeft");
  await dragRegion(page, image, [0.375, 0.375, 0.45, 0.375]);
  await expect
    .poll(async () => {
      const bounds = await selection.boundingBox();
      return bounds?.width ?? 0;
    })
    .toBeGreaterThan(previousBounds?.width ?? 0);
  await comment.fill("Group totals at the top");
  await details.getByRole("button", { name: "Region in percent" }).click();
  await details.getByRole("spinbutton", { name: "Width" }).fill("35");
  await save.click();

  const edited = details.getByRole("button", {
    name: /Group totals at the top/u,
  });
  await expect(edited).toBeVisible();
  await expect(
    edited.locator("..").getByRole("button", { name: "Edit comment" })
  ).toBeFocused();
  await page.reload();
  await expect(edited).toBeVisible();
  await expect(second).toBeVisible();
  await expect(first).toHaveCount(0);
  const src = await image.getAttribute("src");
  if (src === null) {
    throw new Error("Missing original image URL");
  }
  const servedImage = await context.request.get(src);
  expect(servedImage.ok()).toBe(true);
  expect(await servedImage.body()).toEqual(original);
  const detail = await owner.items.detail({ id });
  expect(detail.stance).toBe("unspecified");
  const [firstComment, secondComment] = detail.regionComments;
  expect(firstComment?.region.width).toBe(0.35);
  expect(firstComment?.region.x).toBeCloseTo(0.125, 2);
  expect(secondComment?.region.x).toBeCloseTo(0.625, 2);
  expect(secondComment?.region.y).toBeCloseTo(0.625, 2);
  expect(secondComment?.region.width).toBeCloseTo(0.25, 2);
  expect(secondComment?.region.height).toBeCloseTo(0.25, 2);

  const secondRegion = canvas.getByText("2", { exact: true }).locator("..");
  await expect(secondRegion).toBeVisible();
  const frameWidth = async () => {
    const bounds = await image.boundingBox();
    return bounds?.width ?? 0;
  };
  const initialWidth = await frameWidth();
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect.poll(frameWidth).toBeGreaterThan(initialWidth);
  const [imageBounds, regionBounds] = await Promise.all([
    image.boundingBox(),
    secondRegion.boundingBox(),
  ]);
  if (!(imageBounds && regionBounds)) {
    throw new Error("The zoomed image and its region must both be visible");
  }
  expect((regionBounds.x - imageBounds.x) / imageBounds.width).toBeCloseTo(
    0.625,
    2
  );
  expect((regionBounds.y - imageBounds.y) / imageBounds.height).toBeCloseTo(
    0.625,
    2
  );
  expect(regionBounds.width / imageBounds.width).toBeCloseTo(0.25, 2);
});

test("the owner deletes a region comment and Undo returns it in its place", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const filename = "dashboard.png";
  const { id } = await owner.items.capture({
    title: "Dashboard comment deletion",
    collectionIds: [],
    content: {
      kind: "image",
      file: new File([new Uint8Array(await dashboard())], filename, {
        type: "image/png",
      }),
    },
  });
  const comments = async () => {
    const { regionComments } = await owner.items.detail({ id });
    return regionComments.map(({ text, region }) => ({ text, region }));
  };
  const { content, revision } = await owner.items.detail({ id });
  const [image] = content.doc.content;
  if (image?.type !== "image") {
    throw new Error("Missing original image");
  }
  const { assetId } = image.attrs;
  const [first, second] = [
    {
      text: "Group the totals",
      region: { x: 0.125, y: 0.25, width: 0.375, height: 0.25 },
    },
    {
      text: "Keep the trend visible",
      region: { x: 0.625, y: 0.5, width: 0.25, height: 0.5 },
    },
  ];
  await owner.items.saveRegionComment({
    itemId: id,
    assetId,
    revision,
    ...first,
  });
  await owner.items.saveRegionComment({
    itemId: id,
    assetId,
    revision: revision + 1,
    ...second,
  });

  await page.goto(`/items/${id}`);
  const details = page.getByRole("complementary", { name: "Image details" });
  await expect(async () => {
    await page
      .getByRole("button", { name: `Inspect image: ${filename}` })
      .click();
    await expect(details).toBeVisible({ timeout: 1000 });
  }).toPass();
  const rows = details
    .getByRole("list", { name: "Region comments" })
    .getByRole("listitem");
  await rows
    .filter({ hasText: first.text })
    .getByRole("button", { name: "Delete comment" })
    .press("Enter");
  await expect(rows).toHaveCount(1);
  await expect(
    details.getByRole("button", { name: "Add comment" })
  ).toBeFocused();
  expect(await comments()).toEqual([second]);
  await page.getByRole("button", { name: "Undo deleting comment" }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText(first.text);
  expect(await comments()).toEqual([first, second]);
});

test("leaving the image asks before a typed comment is lost", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Unsaved comment ${crypto.randomUUID()}`,
    collectionIds: [],
    content: await pictureFile("draft.png"),
  });
  await page.goto(`/items/${id}`);
  const canvas = page.getByRole("region", { name: "Original image" });
  const inspect = page.getByRole("button", {
    name: "Inspect image: draft.png",
  });
  await expect(async () => {
    await inspect.click();
    await expect(canvas).toBeVisible({ timeout: 1000 });
  }).toPass();
  const details = page.getByRole("complementary", { name: "Image details" });
  await details.getByRole("tab", { name: /Region comments/u }).click();
  const add = details.getByRole("button", { name: "Add comment", exact: true });
  const comment = details.getByRole("textbox", { name: "Comment" });
  const question = page.getByRole("alertdialog", {
    name: "Discard this draft?",
  });

  // Nothing typed: nothing to ask.
  await add.click();
  await comment.press("Escape");
  await expect(add).toBeVisible();
  await add.click();
  await comment.fill("Half a thought");
  await comment.press("Escape");
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(question).toHaveCount(0);
  await expect(comment).toHaveValue("Half a thought");
  await page.goBack();
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(question).toHaveCount(0);
  await expect(comment).toHaveValue("Half a thought");
  await expect(comment).toBeFocused();
  await page.goBack();
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(inspect).toBeVisible();
  await expect(canvas).toHaveCount(0);
});

test("a phone uncovers the image while a region is drawn", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const filename = "phone.png";
  const { id } = await owner.items.capture({
    title: "Phone region comments",
    collectionIds: [],
    content: {
      kind: "image",
      file: new File([new Uint8Array(await dashboard())], filename, {
        type: "image/png",
      }),
    },
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/items/${id}`);
  const canvas = page.getByRole("region", { name: "Original image" });
  const image = canvas.getByRole("img", { name: filename });
  await expect(async () => {
    await page
      .getByRole("button", { name: `Inspect image: ${filename}` })
      .click();
    await expect(image).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByRole("button", { name: "Inspector", exact: true }).click();
  const details = page.getByRole("dialog", { name: "Image details" });
  await details.getByRole("tab", { name: /Region comments/u }).click();
  await details.getByRole("button", { name: "Add comment" }).click();
  await expect(details).toHaveCount(0);
  await expect(
    page.getByRole("toolbar", { name: "Region comment" })
  ).toContainText("Drag over the image");
  await dragRegion(page, image, [0.2, 0.2, 0.6, 0.6]);
  const comment = details.getByRole("textbox", { name: "Comment" });
  await expect(comment).toBeFocused();
  // The keyboard takes the lower half; the text and Save stay above it.
  await page.setViewportSize({ width: 390, height: 500 });
  await expect(comment).toBeInViewport({ ratio: 1 });
  await expect(
    details.getByRole("button", { name: "Save", exact: true })
  ).toBeInViewport({ ratio: 1 });
  await page.keyboard.type("Drawn on a phone");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(
    details.getByRole("button", { name: /Drawn on a phone/u })
  ).toBeVisible();
});

test("typing over a selected image keeps it", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Selected image ${crypto.randomUUID()}`,
    collectionIds: [],
    content: {
      kind: "file",
      file: new File([new Uint8Array(await dashboard())], "selected.png", {
        type: "image/png",
      }),
    },
  });
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  const picture = editor.getByRole("img").first();
  await picture.locator("..").click();
  await page.keyboard.type("Below the image");
  await expect(editor.locator(":scope > p")).toHaveText("Below the image");
  await expect(picture).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Content", exact: true })
  ).toContainText("Below the image");
  const saved = await owner.items.detail({ id });
  expect(saved.content.doc.content.map(({ type }) => type)).toEqual([
    "image",
    "paragraph",
  ]);
});

test("a removed image says so and Undo returns it in its place", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Removed image ${crypto.randomUUID()}`,
    collectionIds: [],
    content: [
      { kind: "text", text: "Above" },
      {
        kind: "file",
        file: new File([new Uint8Array(await dashboard())], "removed.png", {
          type: "image/png",
        }),
      },
      { kind: "text", text: "Below" },
    ],
  });
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  const picture = editor.getByRole("img").first();
  await picture.locator("..").click();
  await page.keyboard.press("Backspace");
  await expect(picture).toHaveCount(0);
  const undo = page.getByRole("button", { name: "Undo removing image" });
  // Undo in the editor also answers the notice.
  await expect(undo).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(picture).toBeVisible();
  await expect(undo).toHaveCount(0);
  await picture.locator("..").click();
  await page.keyboard.press("Backspace");
  await undo.click();
  await expect(picture).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Content", exact: true })
  ).toContainText("Below");
  const saved = await owner.items.detail({ id });
  expect(saved.content.doc.content.map(({ type }) => type)).toEqual([
    "paragraph",
    "image",
    "paragraph",
  ]);
});

const pictureFile = async (name: string) => ({
  kind: "file" as const,
  file: new File([new Uint8Array(await dashboard())], name, {
    type: "image/png",
  }),
});

const pictureItem = async (
  owner: Awaited<ReturnType<typeof ownerClient>>,
  title: string
) =>
  await owner.items.capture({
    title: `${title} ${crypto.randomUUID()}`,
    collectionIds: [],
    content: [
      { kind: "text", text: "Above" },
      {
        kind: "file",
        file: new File([new Uint8Array(await dashboard())], "moved.png", {
          type: "image/png",
        }),
      },
      { kind: "text", text: "Below" },
    ],
  });

test("an image removed before leaving Edit can still be put back", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await pictureItem(owner, "Left image");
  const order = async () => {
    const { content } = await owner.items.detail({ id });
    return content.doc.content.map(({ type }) => type);
  };
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  await editor.getByRole("button", { name: "Remove block" }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(content).toContainText("Below");
  await expect(content.getByRole("img")).toHaveCount(0);
  await expect.poll(order).toEqual(["paragraph", "paragraph"]);
  await page.getByRole("button", { name: "Undo removing image" }).click();
  await expect(content.getByRole("img").first()).toBeVisible();
  await expect.poll(order).toEqual(["paragraph", "image", "paragraph"]);

  // The same holds for an image added in this session, on another page.
  await editItem(page);
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "fresh.png",
      mimeType: "image/png",
      buffer: Buffer.from(await dashboard()),
    });
  const fresh = page.getByText(/^fresh\.png/u);
  await expect(fresh).toBeVisible();
  await expect.poll(order).toHaveLength(4);
  await editor
    .locator("[data-node-view-wrapper]")
    .filter({ has: fresh })
    .getByRole("button", { name: "Remove block" })
    .click();
  await page.getByRole("link", { name: "All Items", exact: true }).click();
  await expect(page).toHaveURL(/all-items/u);
  await expect.poll(order).toHaveLength(3);
  await page.getByRole("button", { name: "Undo removing image" }).click();
  await expect.poll(order).toHaveLength(4);
});

test("an image moves by cut and paste and by dragging", async ({
  page,
  context,
  baseURL,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const owner = await ownerClient(context, baseURL);
  const { id } = await pictureItem(owner, "Moved image");
  const order = async () => {
    const { content } = await owner.items.detail({ id });
    return content.doc.content.map(({ type }) => type);
  };
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  const picture = editor.getByRole("img").first();
  await picture.locator("..").click();
  await page.keyboard.press("ControlOrMeta+x");
  await expect(picture).toHaveCount(0);
  await editor.getByText("Below", { exact: true }).click();
  await page.keyboard.press("End");
  await page.keyboard.press("ControlOrMeta+v");
  await expect(picture).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Undo removing image" })
  ).toHaveCount(0);
  await expect.poll(order).toEqual(["paragraph", "paragraph", "image"]);

  const from = await picture.boundingBox();
  const to = await editor.getByText("Above", { exact: true }).boundingBox();
  if (!from || !to) {
    throw new Error("The image or its target is not visible.");
  }
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + 20, to.y + 30, { steps: 8 });
  // Height decides, wherever along the line the pointer is.
  await page.mouse.move(to.x + to.width / 2, to.y + 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(order).toEqual(["image", "paragraph", "paragraph"]);

  // Another Item keeps its own files: the copy is refused, not half saved.
  await picture.locator("..").click();
  await page.keyboard.press("ControlOrMeta+c");
  const other = await owner.items.capture({
    title: `Other Item ${crypto.randomUUID()}`,
    collectionIds: [],
    content: { kind: "text", text: "Mine" },
  });
  await page.goto(`/items/${other.id}`);
  await editItem(page);
  await editor.getByText("Mine", { exact: true }).click();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(page.getByRole("alert")).toContainText(
    "Images and files stay with their own Item."
  );
  await expect(picture).toHaveCount(0);
  await expect(editor).toContainText("Mine");
});

test("Undo after discarding an unsaved removal adds no second image", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await pictureItem(owner, "Discarded removal");
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  const pictures = editor.getByRole("img");
  await expect(pictures).toHaveCount(1);
  await page.route("**/api/rpc/items/update", async (route) => {
    await route.abort("failed");
  });
  await editor.getByRole("button", { name: "Remove block" }).click();
  // Discarding closes Edit, and the image was never gone from the Item.
  await page.getByRole("button", { name: "Discard edits and reload" }).click();
  await expect(page.getByRole("heading", { name: "Edit Item" })).toHaveCount(0);
  await page.unroute("**/api/rpc/items/update");
  const read = page.waitForResponse("**/api/rpc/items/detail**");
  await page.getByRole("button", { name: "Undo removing image" }).click();
  await read;
  // Long enough for a save that should not come.
  await page.waitForTimeout(1500);
  const { content } = await owner.items.detail({ id });
  expect(content.doc.content.map(({ type }) => type)).toEqual([
    "paragraph",
    "image",
    "paragraph",
  ]);
});

test("Undo returns every removed image, also into an Edit opened again", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Two images ${crypto.randomUUID()}`,
    collectionIds: [],
    content: [
      await pictureFile("one.png"),
      { kind: "text", text: "Between" },
      await pictureFile("two.png"),
    ],
  });
  const order = async () => {
    const { content } = await owner.items.detail({ id });
    return content.doc.content.map((node) =>
      node.type === "image" ? node.attrs.filename : node.type
    );
  };
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  const remove = editor.getByRole("button", { name: "Remove block" });
  await remove.first().click();
  await expect(page.getByText("Image removed")).toBeVisible();
  await remove.first().click();
  await expect(page.getByText("2 images removed")).toBeVisible();
  await expect(page.getByText("Image removed")).toHaveCount(0);
  const done = page.getByRole("button", { name: "Done", exact: true });
  await done.click();
  await expect.poll(order).toEqual(["paragraph"]);

  // Edit opens again and has newer text when the images come back.
  await editItem(page);
  await editor.getByText("Between").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" both");
  await page.getByRole("button", { name: "Undo removing images" }).click();
  await expect(editor.getByRole("img")).toHaveCount(2);
  await expect(editor).toContainText("Between both");
  await expect.poll(order).toEqual(["one.png", "paragraph", "two.png"]);
  await expect(page.getByText("Revision conflict")).toHaveCount(0);
  // Its original is served again after the save, without a reload.
  await expect
    .poll(
      async () =>
        await editor
          .getByRole("img")
          .evaluateAll((images) =>
            images.every(
              (image) =>
                image instanceof HTMLImageElement && image.naturalWidth > 0
            )
          )
    )
    .toBe(true);
  await done.click();
  await expect(page.getByRole("heading", { name: "Edit Item" })).toHaveCount(0);
});

test("a failed Undo can be tried again", async ({ page, context, baseURL }) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await pictureItem(owner, "Offline image");
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  await editor.getByRole("button", { name: "Remove block" }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(content).toContainText("Below");
  await page.route("**/api/rpc/items/update", async (route) => {
    await route.abort();
  });
  await page.getByRole("button", { name: "Undo removing image" }).click();
  await expect(page.getByText("Unable to put it back")).toBeVisible();
  await page.unroute("**/api/rpc/items/update");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Put back")).toBeVisible();
  await expect(content.getByRole("img").first()).toBeVisible();
});

test("the space below the Content takes a dragged image", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await pictureItem(owner, "Dropped below");
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  const picture = editor.getByRole("img").first();
  // The cursor stays in the text while the image is dragged.
  await editor.getByText("Above", { exact: true }).click();
  await picture.scrollIntoViewIfNeeded();
  const from = await picture.boundingBox();
  const last = await editor.getByText("Below", { exact: true }).boundingBox();
  if (!from || !last) {
    throw new Error("The image or the last line is not visible.");
  }
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(last.x + 40, last.y + 60, { steps: 8 });
  await page.mouse.move(last.x + 60, last.y + last.height + 40, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => {
      const saved = await owner.items.detail({ id });
      return saved.content.doc.content.map(({ type }) => type);
    })
    .toEqual(["paragraph", "paragraph", "image"]);
  await expect(editor.getByRole("img")).toHaveCount(1);
  // Removing it keeps the keyboard in the editor.
  await editor.getByRole("button", { name: "Remove block" }).click();
  await expect(picture).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(picture).toBeVisible();
});

test("a block and an outside file can be dropped on another block", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Dropped on code ${crypto.randomUUID()}`,
    collectionIds: [],
    content: [
      await pictureFile("only.png"),
      { kind: "code", text: "const a = 1;", language: "ts" },
    ],
  });
  const order = async () => {
    const { content } = await owner.items.detail({ id });
    return content.doc.content.map((node) =>
      node.type === "file" ? node.attrs.filename : node.type
    );
  };
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  const picture = editor.getByRole("img").first();
  await expect(picture).toBeVisible();
  const usage = editor.getByRole("textbox", { name: "Usage" });
  const from = await picture.boundingBox();
  const to = await usage.boundingBox();
  if (!from || !to) {
    throw new Error("The image or the code block is not visible.");
  }
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y - 20, { steps: 8 });
  await page.mouse.move(to.x + 60, to.y + to.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(order).toEqual(["codeBlock", "image"]);

  const box = await usage.boundingBox();
  const transfer = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(["a,b"], "data.csv", { type: "text/csv" }));
    return data;
  });
  await usage.dispatchEvent("drop", {
    dataTransfer: transfer,
    clientX: (box?.x ?? 0) + 60,
    clientY: (box?.y ?? 0) + 5,
  });
  await expect.poll(order).toEqual(["codeBlock", "data.csv", "image"]);

  // The field under the pointer takes the selection; the image still moves
  // instead of leaving a copy.
  const start = await picture.boundingBox();
  const field = await editor
    .getByRole("textbox", { name: "Filename" })
    .boundingBox();
  if (!start || !field) {
    throw new Error("The image or the code block is not visible.");
  }
  await page.mouse.move(start.x + 100, start.y + 60);
  await page.mouse.down();
  await page.mouse.move(start.x + 115, start.y + 52, { steps: 4 });
  await page.mouse.move(field.x + 40, field.y + 4, { steps: 12 });
  await page.waitForTimeout(300);
  await page.mouse.move(field.x + 42, field.y + 4);
  await page.mouse.up();
  await expect.poll(order).toEqual(["image", "codeBlock", "data.csv"]);
});

test("the dragged block moves, not the selected one beside it", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Neighbours ${crypto.randomUUID()}`,
    collectionIds: [],
    content: [
      await pictureFile("first.png"),
      await pictureFile("second.png"),
      { kind: "text", text: "Last line" },
    ],
  });
  await page.setViewportSize({ width: 1440, height: 1400 });
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  const pictures = editor.getByRole("img");
  await expect(pictures).toHaveCount(2);
  await pictures.last().locator("..").click();
  const from = await pictures.first().boundingBox();
  const last = editor.getByText("Last line", { exact: true });
  const to = await last.boundingBox();
  if (!from || !to) {
    throw new Error("The images or the last line are not visible.");
  }
  // Right of the middle, next to the edge both images share.
  await page.mouse.move(from.x + from.width - 5, from.y + from.height - 5);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y - 20, { steps: 8 });
  await page.mouse.move(to.x + 60, to.y + to.height - 2, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => {
      const { content } = await owner.items.detail({ id });
      return content.doc.content.map((node) =>
        node.type === "image" ? node.attrs.filename : node.type
      );
    })
    .toEqual(["second.png", "paragraph", "first.png"]);
});

test("Insert adds a block below a selected image", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Insert below ${crypto.randomUUID()}`,
    collectionIds: [],
    content: [
      await pictureFile("kept.png"),
      { kind: "text", text: "A sentence" },
    ],
  });
  const order = async () => {
    const { content } = await owner.items.detail({ id });
    return content.doc.content.map(({ type }) => type);
  };
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  const insert = async (name: string) => {
    await page.getByRole("button", { name: "Insert", exact: true }).click();
    await page.getByRole("menuitem", { name, exact: true }).click();
  };
  // Edit opens with the image selected.
  await expect(editor.getByRole("img")).toBeVisible();
  await insert("Table");
  await expect.poll(order).toEqual(["image", "table", "paragraph"]);
  await editor.getByRole("img").locator("..").click();
  await insert("Quote");
  await page.keyboard.type("Quoted");
  await expect
    .poll(order)
    .toEqual(["image", "blockquote", "table", "paragraph"]);
  // Text that is no address stays when a link is added after it.
  await editor.getByText("A sentence", { exact: true }).click();
  await insert("Link block");
  const url = `https://example.test/${crypto.randomUUID()}`;
  await expect(editor.getByRole("textbox", { name: "Link URL" })).toBeFocused();
  await page.keyboard.type(url);
  await expect
    .poll(order)
    .toEqual(["image", "blockquote", "table", "paragraph", "linkBlock"]);
  // A selected link stays too.
  await editor.getByText("Link", { exact: true }).click();
  await insert("Code block");
  await editor.getByRole("img").locator("..").click();
  await page
    .getByRole("combobox", { name: "Block style" })
    .selectOption("Heading 1");
  await page.keyboard.type("Title");
  // A table goes after the sentence the caret is in.
  await editor.getByText("A sentence", { exact: true }).click();
  await page.keyboard.press("ArrowLeft");
  await insert("Table");
  await expect
    .poll(order)
    .toEqual([
      "image",
      "heading",
      "blockquote",
      "table",
      "paragraph",
      "table",
      "linkBlock",
      "codeBlock",
    ]);
  await expect(editor.getByText("A sentence", { exact: true })).toBeVisible();
});

test("Undo returns an Item's only block without an empty line", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Only image ${crypto.randomUUID()}`,
    collectionIds: [],
    content: await pictureFile("only.png"),
  });
  const order = async () => {
    const { content } = await owner.items.detail({ id });
    return content.doc.content.map(({ type }) => type);
  };
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  await editor.getByRole("button", { name: "Remove block" }).click();
  await expect(editor.getByRole("img")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo removing image" }).click();
  await expect(editor.getByRole("img").first()).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Edit Item" })).toHaveCount(0);
  await expect.poll(order).toEqual(["image"]);
});

test("Enter in a code block's Usage writes below the code", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Usage field ${crypto.randomUUID()}`,
    collectionIds: [],
    content: [
      { kind: "code", text: "const a = 1;", language: "ts" },
      { kind: "code", text: "const b = 2;", language: "ts" },
    ],
  });
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  await editor.getByRole("textbox", { name: "Usage" }).first().press("Enter");
  await page.keyboard.type("Next line");
  await expect
    .poll(async () => {
      const saved = await owner.items.detail({ id });
      return saved.content.doc.content.map((node) =>
        "content" in node ? JSON.stringify(node.content) : node.type
      );
    })
    .toEqual([
      expect.stringContaining('"const a = 1;"'),
      expect.stringContaining('"Next line"'),
      expect.stringContaining('"const b = 2;"'),
    ]);
});

test("a Link block's field continues below on Enter and names an invalid URL", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const address = `https://example.test/${crypto.randomUUID()}`;
  const { id } = await owner.items.capture({
    title: `Link field ${crypto.randomUUID()}`,
    collectionIds: [],
    content: { kind: "link", url: address },
  });
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  const links = editor.getByRole("textbox", { name: "Link URL" });
  const url = links.first();
  await url.press("Enter");
  await page.keyboard.type("Next line");
  await expect(editor.getByText("Next line", { exact: true })).toBeVisible();
  // A new Link block takes the address at once and isn't wrong before it.
  await page.keyboard.press("Enter");
  await page.keyboard.type("/link");
  await page.keyboard.press("Enter");
  await expect(links).toHaveCount(2);
  await expect(links.last()).toBeFocused();
  await expect(editor.getByRole("alert")).toHaveCount(0);
  await page.keyboard.type(`${address}/second`);
  await expect(links.last()).toHaveValue(`${address}/second`);
  await expect(url).toHaveValue(address);
  await url.fill("not a url");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(url).toBeFocused();
  await expect(url).toHaveAccessibleDescription(/Enter a full URL/u);
  await url.fill(`${address}/fixed`);
  await expect(url).toHaveAccessibleDescription("");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Edit Item" })).toHaveCount(0);
});

test("New Item offers Undo for a removed image inside its dialog", async ({
  page,
  context,
  baseURL,
}) => {
  await ownerClient(context, baseURL);
  await page.goto("/all-items");
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await dialog
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "draft.png",
      mimeType: "image/png",
      buffer: Buffer.from(await dashboard()),
    });
  await expect(dialog.getByRole("img").first()).toBeVisible();
  await dialog.getByRole("button", { name: "Remove block" }).click();
  await expect(dialog.getByRole("img")).toHaveCount(0);
  await expect(dialog.getByText("Image removed")).toBeVisible();
  await dialog.getByRole("button", { name: "Undo removing image" }).click();
  await expect(dialog.getByRole("img").first()).toBeVisible();
  await expect(dialog.getByText("Image removed")).toHaveCount(0);
});
