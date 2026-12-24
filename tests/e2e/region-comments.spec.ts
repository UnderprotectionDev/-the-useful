import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import sharp from "sharp";

import { test } from "./fixtures/browser";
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
  await openViewer();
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
