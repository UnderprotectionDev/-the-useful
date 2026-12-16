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
  const image = content.getByRole("img", { name: filename });
  await expect(image).toBeVisible();

  await content.getByRole("button", { name: "Add comment" }).click();
  await dragRegion(page, image, [0.125, 0.25, 0.375, 0.5]);
  await content
    .getByRole("textbox", { name: "Comment" })
    .fill("Group the totals");
  await content.getByRole("button", { name: "Save", exact: true }).click();
  const first = content.getByRole("button", { name: /Group the totals/u });
  await expect(first).toBeVisible();

  await content.getByRole("button", { name: "Add comment" }).click();
  await dragRegion(page, image, [0.875, 0.875, 0.625, 0.625]);
  await content
    .getByRole("textbox", { name: "Comment" })
    .fill("Keep the trend visible");
  await content.getByRole("button", { name: "Save", exact: true }).click();
  const second = content.getByRole("button", {
    name: /Keep the trend visible/u,
  });
  await expect(second).toBeVisible();

  await first.click();
  const edit = content.getByRole("button", { name: "Edit comment" });
  await edit.evaluate((button) => {
    button.scrollIntoView({ block: "end" });
  });
  await edit.press("Enter");
  const comment = content.getByRole("textbox", { name: "Comment" });
  await expect(comment).toBeFocused();
  await expect(comment).toBeInViewport();
  await comment.fill("Group totals at the top");
  await content.getByRole("spinbutton", { name: "Width" }).fill("35");
  await content.getByRole("button", { name: "Save", exact: true }).click();

  const edited = content.getByRole("button", {
    name: /Group totals at the top/u,
  });
  await expect(edited).toBeVisible();
  await expect(edit).toBeFocused();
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

  await content
    .getByRole("button", { name: `Inspect image: ${filename}` })
    .click();
  const viewer = page.getByRole("dialog", { name: `Inspect ${filename}` });
  const zoomedImage = viewer.getByRole("img", { name: filename });
  const secondRegion = viewer.getByText("2", { exact: true }).locator("..");
  await expect(secondRegion).toBeVisible();
  const frameWidth = async () => {
    const bounds = await zoomedImage.boundingBox();
    return bounds?.width ?? 0;
  };
  const initialWidth = await frameWidth();
  await viewer.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect.poll(frameWidth).toBeGreaterThan(initialWidth);
  const [imageBounds, regionBounds] = await Promise.all([
    zoomedImage.boundingBox(),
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
