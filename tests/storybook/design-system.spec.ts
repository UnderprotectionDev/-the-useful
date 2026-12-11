import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { z } from "zod";

// Each entry preserves the requirement of a numbered Paper board, without
// duplicating the original presentation order or static pseudo-state cells.
const paperCoverage = {
  "F01 Colour": ["foundations-color-roles--docs", "foundations-theme--colors"],
  "F02 Typography": [
    "foundations-typography--docs",
    "foundations-theme--typography",
  ],
  "F03 Space and shape": [
    "foundations-spacing-and-shape--docs",
    "foundations-theme--spacing",
  ],
  "F04 Icons and motion": [
    "foundations-motion--docs",
    "foundations-theme--motion",
  ],
  "F05 Principles": [
    "foundations-interaction--docs",
    "foundations-theme--interaction",
  ],
  "F06 Implementation": [
    "foundations-implementation--docs",
    "foundations-theme--colors",
    "foundations-theme--interaction",
  ],
  "C01 Buttons": [
    "components-button--default",
    "components-button--pending",
    "components-button--destructive",
    "components-button-group--split",
    "components-toggle-group--density",
    "components-toggle-group--format",
    "components-toggle-group--disabled",
  ],
  "C02 Dialogs": [
    "components-dialog--opened",
    "components-alert-dialog--opened",
    "components-sheet--opened",
    "components-drawer--copy-options",
    "components-drawer--opened",
  ],
  "C03 Cards and items": [
    "components-card--items",
    "components-item--rows",
    "components-empty--examples",
  ],
  "C04 Sidebar": [
    "components-sidebar--tree",
    "components-sidebar--expanded",
    "components-sidebar--rail",
  ],
  "C05 Text inputs": [
    "components-input--invalid",
    "components-textarea--default",
    "components-textarea--with-count",
    "components-label--variations",
    "components-dialog--capture-form",
    "components-dialog--capture-form-opened",
    "components-input-otp--pairing",
    "components-input-group--examples",
    "components-field--validation",
  ],
  "C06 Floating": [
    "components-popover--stance",
    "components-hover-card--principle",
    "components-tooltip--icon",
    "components-tooltip--hovered",
    "components-popover--opened",
    "components-hover-card--previewed",
  ],
  "C07 Badges and avatars": [
    "components-badge--states",
    "components-avatar--owner-and-agents",
    "components-avatar--sizes",
    "components-badge--origins",
    "components-badge--types",
    "components-badge--stances",
    "components-badge--counts",
  ],
  "C08 Navigation": [
    "components-tabs--line",
    "components-breadcrumb--collapsed",
    "components-pagination--next-page",
  ],
  "C09 Selection": [
    "components-checkbox--collections",
    "components-radio-group--stance",
    "components-switch--settings",
    "components-slider--threshold",
    "components-slider--range",
  ],
  "C10 Menus": [
    "components-dropdown-menu--opened",
    "components-context-menu--actions",
    "components-menubar--file",
    "components-navigation-menu--documentation",
    "components-navigation-menu--opened",
  ],
  "C11 Tables": ["components-table--statistics", "components-table--items"],
  "C12 Disclosure and layout": [
    "components-accordion--details",
    "components-collapsible--revision",
    "components-resizable--panels",
    "components-scroll-area--examples",
    "components-separator--examples",
  ],
  "C13 Select and combobox": [
    "components-native-select--sort",
    "components-select--open",
    "components-select--placeholder",
    "components-select--invalid",
    "components-combobox--collections",
    "components-combobox--filtering",
    "components-combobox--no-matches",
  ],
  "C14 Command and toast": [
    "components-command--filtered",
    "components-toast--undo",
  ],
  "C15 Charts and dates": [
    "components-chart--parts",
    "components-chart--weekly",
    "components-calendar--date-range",
    "components-calendar--date-picker",
    "components-calendar--month",
  ],
  "C16 Feedback": [
    "components-alert--success",
    "components-alert--information",
    "components-progress--syncing",
    "components-progress--importing",
    "components-progress--verification",
    "components-skeleton--list-and-detail",
    "components-skeleton--loading",
    "components-spinner--loading",
  ],
  "C17 Media and typography": [
    "components-carousel--next-slide",
    "components-aspect-ratio--preview",
    "foundations-theme--content-typography",
    "components-code-block--source",
  ],
};

test("every Paper board has a workshop entry", async ({ request }) => {
  const response = await request.get("/index.json");
  expect(response.ok()).toBe(true);
  const index = z
    .object({ entries: z.record(z.string(), z.unknown()) })
    .parse(await response.json());
  for (const [board, ids] of Object.entries(paperCoverage)) {
    expect(
      ids.filter((id) => !Object.hasOwn(index.entries, id)),
      board
    ).toEqual([]);
  }
});

const openStory = async (page: Page, id: string) => {
  // Vitest runs Storybook's automatic a11y checks; this suite owns its own
  // axe scans so the two runners cannot overlap in the same document.
  await page.goto(
    `/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true`
  );
  await expect(
    page.getByRole("main", { name: "Component workshop" })
  ).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
};
// Exact semantic values exported from Paper DS · Foundations.
const colors = {
  "--background": "#151515",
  "--sidebar": "#0e0e0e",
  "--card": "#1e1e1e",
  "--accent": "#262626",
  "--popover": "#2f2f2f",
  "--selection": "#383838",
  "--highlight": "#ffffff1a",
  "--pressed": "#ffffff26",
  "--secondary": "#ffffff0f",
  "--muted": "#1e1e1e",
  "--code": "#090909",
  "--foreground": "#f0f0f0",
  "--sidebar-foreground": "#d2d2d2",
  "--card-foreground": "#f0f0f0",
  "--popover-foreground": "#f0f0f0",
  "--secondary-foreground": "#f0f0f0",
  "--accent-foreground": "#f0f0f0",
  "--muted-foreground": "#c7c7c7",
  "--subtle-foreground": "#a3a3a3",
  "--text-selection": "#494949",
  "--divider": "#ffffff14",
  "--border": "#ffffff1f",
  "--border-raised": "#ffffff2e",
  "--border-badge": "#646464",
  "--input": "#858585",
  "--border-strong": "#858585",
  "--ring": "#a5a5a5",
  "--focus-ring": "#ff48b0",
  "--scrim": "#0000008c",
  "--primary": "#ff48b0",
  "--primary-foreground": "#1a0610",
  "--primary-hover": "#ff62bb",
  "--primary-pressed": "#e842a0",
  "--link": "#ff7ac4",
  "--destructive": "#f65058",
  "--destructive-foreground": "#1a0606",
  "--destructive-hover": "#fd6064",
  "--destructive-pressed": "#e7424c",
  "--destructive-border": "#f65058bf",
  "--destructive-ghost-hover": "#382221",
  "--destructive-ghost-pressed": "#422423",
  "--warning": "#ffb511",
  "--warning-foreground": "#1a1206",
  "--success": "#3dbe77",
  "--success-foreground": "#06140c",
  "--info": "#6cb4ff",
  "--sidebar-primary": "#ff48b0",
  "--sidebar-primary-foreground": "#1a0610",
  "--sidebar-accent": "#383838",
  "--sidebar-accent-foreground": "#f0f0f0",
  "--sidebar-border": "#ffffff14",
  "--sidebar-ring": "#ff48b0",
  "--code-foreground": "#dbd8d9",
  "--code-line-number": "#929292",
  "--syntax-comment": "#9e9c9b",
  "--syntax-keyword": "#7db6ec",
  "--syntax-string": "#82d8d5",
  "--syntax-function": "#f1e16b",
  "--syntax-literal": "#f6a04d",
  "--diff-added": "#0f2e1b",
  "--diff-removed": "#3d1b18",
  "--space-orchid": "#cd8ee6",
  "--space-cornflower": "#659ff4",
  "--space-yellow": "#f1e16b",
  "--space-mint": "#4cd7c8",
  "--space-moss": "#97c25b",
  "--space-apricot": "#fea668",
  "--space-sky": "#87dffe",
  "--space-periwinkle": "#d3cefd",
  "--space-foreground": "#141414",
  "--chart-1": "#659ff4",
  "--chart-2": "#cd8ee6",
  "--chart-3": "#f1e16b",
  "--chart-4": "#4cd7c8",
  "--chart-5": "#f0f0f0",
  "--space-rose": "#fa89a3",
  "--space-seafoam": "#93f1a8",
  "--space-azure": "#2fc5fa",
  "--space-iris": "#a6b2f7",
  "--space-peony": "#fea8f6",
  "--space-teal": "#1db4b3",
  "--space-tangerine": "#f28058",
};

test("Paper theme is dark in both OS color schemes and all semantic colors resolve", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openStory(page, "foundations-theme--colors");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/u);
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(21, 21, 21)"
  );
  await expect(page.locator("body")).toHaveCSS("font-size", "15px");
  await expect(page.locator("body")).toHaveCSS(
    "font-variation-settings",
    '"MONO" 0'
  );
  const values = await page.evaluate((names) => {
    const style = getComputedStyle(document.documentElement);
    return Object.fromEntries(
      names.map((name) => [
        name,
        style.getPropertyValue(name).trim().toLowerCase(),
      ])
    );
  }, Object.keys(colors));
  expect(values).toEqual(colors);
  expect(
    await page.evaluate(() =>
      [...document.fonts].some(
        (font) => font.family === "Google Sans Code" && font.status === "loaded"
      )
    )
  ).toBe(true);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(21, 21, 21)"
  );
});

test("Foundation control sizes, typography and real button states match Paper", async ({
  page,
}) => {
  await openStory(page, "components-button--large");
  const save = page
    .getByRole("button", { name: "Save Item", exact: true })
    .first();
  await expect(save).toHaveCSS("height", "40px");
  await expect(save).toHaveCSS("border-radius", "6px");
  await expect(save).toHaveCSS("padding-inline-start", "16px");
  await expect(save).toHaveCSS("column-gap", "8px");
  await expect(save).toHaveCSS("font-size", "13px");
  await expect(save).toHaveCSS("line-height", "18px");
  await expect(save).toHaveCSS("font-weight", "600");
  await expect(save).toHaveCSS("background-color", "rgb(255, 72, 176)");
  await expect(save.locator("svg")).toHaveCSS("width", "16px");
  await expect(save.locator("svg")).toHaveCSS("stroke-width", "1.75px");
  await openStory(page, "components-button--default");
  const accept = page
    .getByRole("button", { name: "Save", exact: true })
    .first();
  await expect(accept).toHaveCSS("height", "32px");
  await expect(accept).toHaveCSS("color", "rgb(26, 6, 16)");
  await accept.hover();
  await expect(accept).toHaveCSS("background-color", "rgb(255, 98, 187)");
  await page.mouse.down();
  await expect(accept).toHaveCSS("background-color", "rgb(232, 66, 160)");
  await page.mouse.up();
  await page.keyboard.press("Tab");
  await accept.focus();
  await expect(accept).toBeFocused();
  expect(
    await accept.evaluate((element) => element.matches(":focus-visible"))
  ).toBe(true);
  await expect(accept).toHaveCSS("outline-style", "solid");
  await expect(accept).toHaveCSS("outline-width", "2px");
  await expect(accept).toHaveCSS("outline-offset", "2px");
  await expect(accept).toHaveCSS("outline-color", "rgb(255, 72, 176)");
});

const focusStories = [
  ["components-checkbox--collections", "checkbox"],
  ["components-radio-group--stance", "radio-group-item"],
  ["components-switch--settings", "switch"],
  ["components-input--default", "input"],
  ["components-textarea--default", "textarea"],
  ["components-toggle--default", "toggle"],
  ["components-select--default", "select-trigger"],
  ["components-tabs--line", "tabs-trigger"],
] as const;
for (const [id, slot] of focusStories) {
  test(`keyboard focus: ${slot}`, async ({ page }) => {
    await openStory(page, id);
    await page.keyboard.press("Tab");
    const control = page
      .locator(
        `[data-slot="${slot}"]:visible:not([disabled]):not([data-disabled])`
      )
      .first();
    await control.focus();
    await expect(control).toBeFocused();
    await expect
      .poll(
        async () =>
          await control.evaluate((element) => {
            const style = getComputedStyle(element);
            return (
              element.matches(":focus-visible") &&
              ((style.outlineStyle !== "none" &&
                style.outlineWidth === "2px" &&
                style.outlineOffset === "2px" &&
                style.outlineColor === "rgb(255, 72, 176)") ||
                style.boxShadow.includes("rgb(255, 72, 176)"))
            );
          })
      )
      .toBe(true);
  });
}
test("selected controls are pink, pointer hover shows a halo and menus highlight clearly", async ({
  page,
}) => {
  await openStory(page, "components-checkbox--collections");
  const pink = "rgb(255, 72, 176)";
  const live = ":not([inert] *):not([aria-hidden='true'] *)";
  const selection = page.locator("#storybook-root");
  await expect(
    selection.locator(`[data-slot=checkbox][data-checked]${live}`).first()
  ).toHaveCSS("background-color", pink);
  await openStory(page, "components-radio-group--stance");
  const checkedRadio = selection
    .locator(`[data-slot=radio-group-item][data-checked]${live}`)
    .first();
  await expect(checkedRadio).toHaveCSS("border-color", pink);
  await expect(
    checkedRadio.locator("[data-slot=radio-group-indicator] span")
  ).toHaveCSS("background-color", pink);
  await openStory(page, "components-switch--settings");
  await expect(
    selection.locator(`[data-slot=switch][data-checked]${live}`).first()
  ).toHaveCSS("background-color", pink);

  await openStory(page, "components-radio-group--stance");
  const radio = selection
    .locator(
      `[data-slot=radio-group-item]:not([data-checked]):not([data-disabled])${live}`
    )
    .first();
  await radio.hover();
  // Pointer hover keeps the neutral border and adds the soft halo.
  await expect(radio).toHaveCSS("border-color", "rgb(133, 133, 133)");
  await expect
    .poll(
      async () => await radio.evaluate((e) => getComputedStyle(e).boxShadow)
    )
    .toContain("0px 0px 0px 4px");
  // Hover halo never imitates the solid, offset keyboard ring.
  await expect(radio).toHaveCSS("outline-style", "none");

  await openStory(page, "components-dialog--capture");
  // Same field frame in a dialog and a form; Cancel is an outline button.
  await page
    .getByRole("button", { name: "Open dialog", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "Capture to Inbox" });
  await expect(dialog).toBeVisible();
  // Rest the pointer off the fields so their resting frame is measured.
  await page.mouse.move(0, 0);
  const strong = "rgb(133, 133, 133)";
  await expect(dialog.locator("textarea")).toHaveCSS("border-color", strong);
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  await expect(cancel).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect
    .poll(
      async () => await cancel.evaluate((e) => getComputedStyle(e).boxShadow)
    )
    .toContain("rgb(133, 133, 133)");
  await page.keyboard.press("Escape");
  await openStory(page, "components-textarea--default");
  await expect(page.locator("textarea").first()).toHaveCSS(
    "border-color",
    strong
  );

  await openStory(page, "components-button-group--split");
  const trigger = page
    .getByRole("button", { name: /More .* options/u })
    .first();
  await trigger.click();
  const menu = page.locator("[data-slot=dropdown-menu-content]");
  await expect(menu).toHaveCSS("padding-top", "6px");
  await page.keyboard.press("ArrowDown");
  await expect(
    menu.locator("[data-slot=dropdown-menu-item][data-highlighted]")
  ).toHaveCSS("background-color", "rgba(255, 255, 255, 0.1)");
  await page.keyboard.press("Escape");
});

test("slider has Paper thumb and track dimensions, a hover halo and a distinct focus ring", async ({
  page,
}) => {
  await openStory(page, "components-slider--threshold");
  const slider = page.locator('[data-slot="slider"]').first();
  const thumb = slider.locator('[data-slot="slider-thumb"]').first();
  const track = slider.locator('[data-slot="slider-track"]');
  await expect(track).toHaveCSS("height", "4px");
  await expect(track).toHaveCSS("background-color", "rgb(133, 133, 133)");
  await expect(slider.locator('[data-slot="slider-range"]')).toHaveCSS(
    "background-color",
    "rgb(255, 72, 176)"
  );
  await expect(thumb).toHaveCSS("width", "16px");
  await expect(thumb).toHaveCSS("height", "16px");
  const paperRing =
    "rgb(30, 30, 30) 0px 0px 0px 2px, rgb(255, 72, 176) 0px 0px 0px 4px";
  await thumb.hover();
  // Pointer hover is the soft halo, never the offset keyboard ring.
  await expect
    .poll(
      async () => await thumb.evaluate((e) => getComputedStyle(e).boxShadow)
    )
    .toContain("0px 0px 0px 4px");
  await expect(thumb).not.toHaveCSS("box-shadow", paperRing);
  await page.mouse.move(0, 0);
  const input = slider.getByRole("slider").first();
  await page.keyboard.press("Tab");
  await input.focus();
  await expect(input).toBeFocused();
  await expect(thumb).toHaveCSS("box-shadow", paperRing);
  const initial = await input.getAttribute("aria-valuenow");
  await page.keyboard.press("ArrowLeft");
  await expect(input).not.toHaveAttribute("aria-valuenow", initial ?? "");
});

test("split button menu has room for unwrapped options and restores keyboard focus", async ({
  page,
}) => {
  await openStory(page, "components-button-group--split");
  const split = page
    .locator("[data-slot=button-group]")
    .filter({
      has: page.getByRole("button", { name: "Copy for agent", exact: true }),
    })
    .first();
  const trigger = split.locator('[aria-haspopup="menu"]').first();
  await trigger.click();
  const menu = page.getByRole("menu").first();
  await expect(menu).toBeVisible();
  const item = menu.getByRole("menuitem", { name: /Copy as Markdown/u });
  await expect(item).toBeVisible();
  await expect(item).toHaveCSS("height", "32px");
  expect(
    await item.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return (
        range.getBoundingClientRect().height <= 32 &&
        element.scrollWidth <= element.clientWidth
      );
    })
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("Paper disclosure revision expands and collapses its diff", async ({
  page,
}) => {
  await openStory(page, "components-collapsible--revision");
  await expect(
    page.getByText("REVISION · cx-agent", { exact: true }).first()
  ).toBeVisible();
  await expect(
    page
      .getByText("Update rate-limit caveat on search_items", { exact: true })
      .first()
  ).toBeVisible();
  const hideChanges = page
    .getByRole("button", { name: /Hide changes/u })
    .first();
  const removed = page.getByText(/Limit is 60 requests per minute/u).first();
  const added = page.getByText(/Limit is 120 requests per minute/u).first();
  const burst = page.getByText(/Burst of 20 allowed/u).first();
  await expect(removed).toBeVisible();
  await expect(removed).toHaveCSS("background-color", "rgb(61, 27, 24)");
  await expect(added).toHaveCSS("background-color", "rgb(15, 46, 27)");
  await expect(burst).toHaveCSS("color", "rgb(219, 216, 217)");
  await hideChanges.click();
  await expect(removed).toBeHidden();
  await page
    .getByRole("button", { name: /Show changes/u })
    .first()
    .click();
  await expect(removed).toBeVisible();
});

test("Paper dialog, command, pagination and carousel are live primitives", async ({
  page,
}) => {
  await openStory(page, "components-dialog--capture");
  const open = page
    .getByRole("button", { name: "Open dialog", exact: true })
    .first();
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Capture to Inbox" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS("border-radius", "12px");
  await expect(dialog).toHaveCSS("background-color", "rgb(47, 47, 47)");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
  await openStory(page, "components-command--palette");
  const command = page.locator("#storybook-root");
  await expect(command.getByText("9 results", { exact: true })).toBeVisible();
  await command.getByRole("combobox").first().fill("Linear");
  await expect(
    command.getByRole("option", { name: /Review states in Linear/u })
  ).toBeVisible();
  await expect(
    command.getByRole("option", { name: /review-pr/u })
  ).toBeHidden();
  await openStory(page, "components-pagination--pages");
  const pages = page.getByRole("navigation", { name: "All Items pages" });
  await pages.getByRole("button", { name: "Next", exact: true }).click();
  await expect(pages.locator('[aria-current="page"]')).toHaveText("2");
  await openStory(page, "components-carousel--screenshots");
  const media = page.locator("#storybook-root");
  await media.getByRole("button", { name: "Next slide" }).click();
  await expect(
    media.getByRole("button", { name: "Go to slide 2" })
  ).toHaveAttribute("aria-current", "true");
  await media.getByRole("button", { name: "Previous slide" }).click();
  await expect(
    media.getByRole("button", { name: "Go to slide 1" })
  ).toHaveAttribute("aria-current", "true");
});

for (const id of ["foundations-theme--interaction", "components-card--items"]) {
  test(`responsive and accessible: ${id}`, async ({ page }) => {
    await openStory(page, id);
    const desktop = await new AxeBuilder({ page }).analyze();
    expect(desktop.violations).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(
        async () =>
          await page.evaluate(() => document.documentElement.scrollWidth)
      )
      .toBe(390);
    const mobile = await new AxeBuilder({ page }).analyze();
    expect(mobile.violations).toEqual([]);
  });
}

test("static Select portal inherits the dark theme and real menu geometry", async ({
  page,
}) => {
  await openStory(page, "components-select--default");
  const trigger = page.getByRole("combobox", { name: "Collection" });
  await trigger.click();
  const popup = page.locator('[data-slot="select-content"]');
  await expect(popup).toBeVisible();
  await expect(popup).toHaveCSS("background-color", "rgb(47, 47, 47)");
  await expect(popup).toHaveCSS("padding-top", "6px");
  const option = popup.getByRole("option", { name: "Type" });
  await expect(option).toHaveCSS("height", "32px");
  // Opens below the trigger, start-aligned and at least as wide; selected
  // rows are medium weight so the check is not the only signal.
  const triggerBox = await trigger.boundingBox();
  const popupBox = await popup.boundingBox();
  expect(popupBox?.x).toBeCloseTo(triggerBox?.x ?? Number.NaN, 0);
  expect(popupBox?.y).toBeGreaterThan(
    (triggerBox?.y ?? 0) + (triggerBox?.height ?? 0)
  );
  expect(popupBox?.width).toBeGreaterThanOrEqual(triggerBox?.width ?? 0);
  await expect(popup.getByRole("option", { name: "UI" })).toHaveCSS(
    "font-weight",
    "500"
  );
  await expect(option).toHaveCSS("font-weight", "400");
  await option.click();
  await expect(trigger.locator('[data-slot="select-value"]')).toHaveText(
    "Design / Type"
  );
  await expect(trigger).toBeFocused();
});

test("menu separator spans the popup and rows use the shared height", async ({
  page,
}) => {
  await openStory(page, "components-dropdown-menu--actions");
  await page.getByRole("button", { name: "More actions" }).click();
  const popup = page.getByRole("menu");
  const separator = popup.getByRole("separator");
  await expect(popup).toBeVisible();
  const popupBox = await popup.boundingBox();
  const separatorBox = await separator.boundingBox();
  expect(separatorBox?.width).toBe(popupBox?.width);
  await expect(separator).toHaveCSS("height", "1px");
  await expect(
    popup.getByRole("menuitem", { name: "Move to Trash" })
  ).toHaveCSS("height", "32px");
});

test("owner avatar is neutral; pink stays for actions, focus and selection", async ({
  page,
}) => {
  await openStory(page, "components-avatar--owner-and-agents");
  const owner = page.locator(
    '[data-slot="avatar-fallback"][data-variant="owner"]'
  );
  await expect(owner).toHaveCSS("background-color", "rgb(240, 240, 240)");
  await expect(owner).toHaveCSS("color", "rgb(21, 21, 21)");
});

test("combobox marks the selected Collection with medium weight", async ({
  page,
}) => {
  await openStory(page, "components-combobox--collections");
  await page.getByRole("combobox", { name: "Collection to link" }).click();
  const selected = page.locator('[data-slot="combobox-item"][data-selected]');
  await expect(selected).toHaveCount(1);
  await expect(selected).toHaveCSS("font-weight", "500");
});

test("command input shows the pink focus ring on its field", async ({
  page,
}) => {
  await openStory(page, "components-command--palette");
  await page.keyboard.press("Tab");
  const input = page.locator('[data-slot="command-input"]');
  await input.focus();
  const field = page
    .locator('[data-slot="input-group"]')
    .filter({ has: input });
  await expect(field).toHaveCSS("outline-style", "solid");
  await expect(field).toHaveCSS("outline-width", "2px");
  await expect(field).toHaveCSS("outline-color", "rgb(255, 72, 176)");
});

test("toasts stay below an open dialog so its actions remain clickable", async ({
  page,
}) => {
  await openStory(page, "components-toast--over-dialog");
  await page.getByRole("button", { name: "Open dialog" }).click();
  const dialog = page.getByRole("dialog", { name: "Save Item" });
  await dialog.getByRole("button", { name: "Show toast" }).click();
  const viewport = page.locator('[data-slot="toast-viewport"]');
  await expect(viewport.getByText("Saved Item")).toBeVisible();
  const zIndex = async (target: typeof viewport) =>
    Number(
      await target.evaluate((element) => getComputedStyle(element).zIndex)
    );
  expect(await zIndex(viewport)).toBeLessThan(await zIndex(dialog));
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
});

test("popovers opened from a sheet stay below toasts", async ({ page }) => {
  await openStory(page, "components-sheet--inspector");
  const layer = async () =>
    await page.evaluate(() =>
      getComputedStyle(document.body)
        .getPropertyValue("--floating-layer")
        .trim()
    );
  expect(await layer()).toBe("50");
  await page.getByRole("button", { name: "Open sheet" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(Number(await layer())).toBeGreaterThan(60);
  expect(Number(await layer())).toBeLessThan(65);
});

test("pending primary remains fully inked while disabled is dimmed", async ({
  page,
}) => {
  await openStory(page, "components-button--pending");
  const pending = page.getByRole("button", { name: "Saving…" });
  await expect(pending).toBeDisabled();
  await expect(pending).toHaveCSS("opacity", "1");
  await expect(pending).toHaveCSS("background-color", "rgb(255, 72, 176)");
  await openStory(page, "components-button--disabled");
  await expect(page.getByRole("button", { name: "Save" })).toHaveCSS(
    "opacity",
    "0.45"
  );
});

test("all Paper Space inks are visible in the Foundations workshop", async ({
  page,
}) => {
  await openStory(page, "foundations-theme--colors");
  await Promise.all(
    Object.keys(colors)
      .filter((role) => role.startsWith("--space-"))
      .map(async (name) => {
        await expect(page.getByText(name, { exact: true })).toBeVisible();
      })
  );
});

test("slider value is derived from real keyboard changes", async ({ page }) => {
  await openStory(page, "components-slider--threshold");
  await expect(page.getByText("0.72", { exact: true })).toBeVisible();
  const thumb = page.getByRole("slider");
  await thumb.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("0.73", { exact: true })).toBeVisible();
});

test("date picker sets the formatted value and calendar distinguishes today and selection", async ({
  page,
}) => {
  await openStory(page, "components-calendar--date-picker");
  await page.getByRole("button", { name: /Reverify by Pick a date/u }).click();
  const day = page.locator('[data-day="2026-12-04"] button');
  await day.click();
  await expect(
    page.getByRole("button", { name: /Reverify by Dec 4, 2026/u })
  ).toBeVisible();
  await openStory(page, "components-calendar--month");
  await expect(page.locator('[data-selected-single="true"]')).toHaveCSS(
    "background-color",
    "rgb(240, 240, 240)"
  );
});

test("open Collection combobox and custom date range are accessible", async ({
  page,
}) => {
  await openStory(page, "components-combobox--collections");
  await page.getByRole("combobox", { name: "Collection to link" }).click();
  await expect(
    page.getByRole("dialog", { name: "Choose a Collection" })
  ).toBeVisible();
  const collection = await new AxeBuilder({ page }).analyze();
  expect(collection.violations).toEqual([]);
  await openStory(page, "components-calendar--date-range");
  await page.getByRole("button", { name: /Added · range/u }).click();
  await page.getByRole("button", { name: "Custom range…" }).click();
  await expect(
    page.getByRole("button", { name: "Apply range" })
  ).toBeDisabled();
  await page.locator('[data-day="2026-12-04"] button').click();
  await page.locator('[data-day="2026-12-10"] button').click();
  await page.getByRole("button", { name: "Apply range" }).click();
  await expect(
    page.getByRole("button", { name: /Added · range Dec 4 – Dec 10/u })
  ).toBeVisible();
});

test("creating a Collection in Combobox closes it and restores keyboard focus", async ({
  page,
}) => {
  await openStory(page, "components-combobox--collections");
  const trigger = page.getByRole("combobox", { name: "Collection to link" });
  await trigger.click();
  await page
    .getByRole("combobox", { name: "Find a Collection" })
    .fill("kubernetes");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Create “kubernetes” in Design" })
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Choose a Collection" })
  ).toBeHidden();
  await expect(trigger).toHaveText("Design / kubernetes");
  await expect(trigger).toBeFocused();
});

test("readonly input group keeps its Paper surface on hover and exposes the copy action", async ({
  page,
}) => {
  await openStory(page, "components-input--read-only");
  const field = page.locator('[data-slot="input-group"]');
  await expect(field).toHaveCSS("background-color", "rgb(30, 30, 30)");
  const border = await field.evaluate(
    (element) => getComputedStyle(element).borderTopColor
  );
  await field.hover();
  await expect(field).toHaveCSS("border-top-color", border);
  await expect(
    page.getByRole("button", { name: "Copy source URL" })
  ).toBeEnabled();
});

test("textarea grows to eight lines and scrolls instead of stretching the form", async ({
  page,
}) => {
  await openStory(page, "components-textarea--with-count");
  const note = page.getByRole("textbox", { name: "Why it matters" });
  await note.fill(
    Array.from({ length: 12 }, () => "A line of notes").join("\n")
  );
  await expect(note).toHaveCSS("height", "162px");
  expect(
    await note.evaluate(
      (element) => element.scrollHeight > element.clientHeight
    )
  ).toBe(true);
});

const navigationSentinel =
  'span[data-base-ui-focus-guard][aria-hidden="true"][tabindex="0"]:empty';

for (const width of [390, 1280]) {
  test(`navigation menu preserves both tab directions and accessible open state at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await openStory(page, "components-navigation-menu--documentation");
    const docs = page.getByRole("button", { name: "Docs", exact: true });
    const mcp = page.getByRole("button", { name: "MCP", exact: true });
    const gettingStarted = page.getByRole("link", { name: /Getting started/u });
    const spaces = page.getByRole("link", { name: /Spaces & Collections/u });
    const stance = page.getByRole("link", { name: /Stance & Maturity/u });
    const permissions = page.getByRole("link", { name: /Agent permissions/u });

    await docs.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(gettingStarted).toBeFocused();
    await expect(gettingStarted).toHaveCSS(
      "outline-color",
      "rgb(255, 72, 176)"
    );
    await page.keyboard.press("Tab");
    await expect(spaces).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(stance).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(permissions).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(mcp).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(permissions).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(stance).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(spaces).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(gettingStarted).toBeFocused();

    // ACT 6cfa84, passed example 4: focus sentinels that immediately
    // redirect focus are not a violation. Keep the raw scan, and accept
    // only this rule on the exact empty Base UI elements verified above.
    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const unexpected = await Promise.all(
      accessibility.violations.flatMap(({ id, nodes }) =>
        nodes.map(async ({ target, html }) => {
          const [selector] = target;
          if (
            id === "aria-hidden-focus" &&
            target.length === 1 &&
            typeof selector === "string"
          ) {
            const node = page.locator(selector);
            if (
              (await node.count()) === 1 &&
              (await node.evaluate(
                (element, expected) => element.matches(expected),
                navigationSentinel
              ))
            ) {
              return null;
            }
          }
          return { id, target, html };
        })
      )
    );
    expect(unexpected.filter((violation) => violation !== null)).toEqual([]);

    await page.keyboard.press("Shift+Tab");
    await expect(docs).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(gettingStarted).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(docs).toBeFocused();
    await expect(gettingStarted).toBeHidden();
  });
}

test("copied toast displays size as trailing mono metadata", async ({
  page,
}) => {
  await openStory(page, "components-toast--copied");
  await page.getByRole("button", { name: "Copy for agent" }).click();
  const toast = page.locator('[data-slot="toast"]');
  const title = toast.locator('[data-slot="toast-title"]');
  const size = toast.locator('[data-slot="toast-description"]');
  await expect(size).toHaveText("3.2 KB");
  await expect(size).toHaveCSS("font-variation-settings", '"MONO" 1');
  const titleBox = await title.boundingBox();
  const sizeBox = await size.boundingBox();
  expect(sizeBox?.x).toBeGreaterThan(titleBox?.x ?? 0);
});

test("destructive button appearance", async ({ page }) => {
  await openStory(page, "components-button--destructive");
  const button = page.locator("#storybook-root").getByRole("button").first();
  await expect(button).toHaveScreenshot("destructive-button.png");
});
