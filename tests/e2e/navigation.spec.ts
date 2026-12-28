import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { test } from "./fixtures/browser";
import { startArchive } from "./fixtures/item-page";
import { ownerClient } from "./fixtures/owner-client";

test("a long page history can reopen Items beyond one batch and from Recently closed", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const capture = async (title: string) =>
    await owner.items.capture({
      title,
      content: { kind: "text", text: title },
      collectionIds: [],
    });
  const open = await capture("Open past the first batch");
  const closed = await capture("Recently closed past the first batch");
  const staleIds = Array.from({ length: 200 }, () => crypto.randomUUID());
  await page.addInitScript(
    ({ openIds, recentId }) => {
      sessionStorage.setItem(
        "useful-parts.pages",
        JSON.stringify({ open: openIds, recent: [recentId] })
      );
    },
    { openIds: [...staleIds, open.id], recentId: closed.id }
  );
  await page.goto("/");
  await page.getByRole("button", { name: /open pages?$/u }).click();
  const pages = page.getByRole("dialog", { name: "Pages", exact: true });
  const find = pages.getByRole("textbox", { name: "Find a page" });
  await find.fill(open.title);
  await expect(pages.getByRole("link", { name: /^Open past/u })).toBeVisible();
  await pages.getByRole("button", { name: "Recently closed" }).click();
  await find.fill(closed.title);
  await expect(
    pages.getByRole("link", { name: /^Recently closed past/u })
  ).toBeVisible();
  await find.press("Enter");
  await expect(page).toHaveURL(`/items/${closed.id}`);
});

// locator.press focuses programmatically; this proves Tab reaches the target.
const openByTab = async (page: Page, target: Locator, key = "Tab") => {
  await expect(target).toBeVisible();
  await expect(async () => {
    await page.keyboard.press(key);
    await expect(target).toBeFocused({ timeout: 50 });
  }).toPass({ intervals: [0], timeout: 15_000 });
  await page.keyboard.press("Enter");
};

test("owner opens All Items from the Library and finds each Active Item once with its Collection context", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const space = await client.collections.create({
    name: `Navigation ${suffix}`,
    parentId: null,
  });
  const child = await client.collections.create({
    name: "Examples",
    parentId: space.id,
  });
  const capture = async (title: string, collectionIds: string[] = []) =>
    await client.items.capture({
      title: `${title} ${suffix}`,
      content: { kind: "text", text: title },
      collectionIds,
      itemType: "Note",
    });
  const archived = await capture("Archived");
  await client.items.archive({ id: archived.id });
  const trashed = await capture("Trashed");
  await client.items.trash({ id: trashed.id });
  const inbox = await capture("Unfiled");
  const shared = await capture("Shared", [space.id, child.id]);
  const updated = await client.items.update({
    id: shared.id,
    revision: 0,
    description: "A useful navigation example",
  });
  await client.items.setValidity({
    id: shared.id,
    revision: updated.revision,
    validity: "deprecated",
  });

  await page.goto("/");
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  await expect(
    page.getByRole("navigation", { name: "Main navigation" })
  ).toHaveCount(0);
  const spaces = page.getByRole("list", { name: "Spaces" });
  await expect(
    spaces.getByRole("link", { name: space.name, exact: true })
  ).toHaveAccessibleDescription("1 Collection · 1 Item");
  await expect(
    page
      .getByRole("region", { name: /Items? in Inbox/u })
      .getByRole("link", { name: inbox.title, exact: true })
  ).toBeVisible();
  const recent = page.getByRole("region", { name: "Recently added to Spaces" });
  await expect(
    recent.getByRole("link", { name: shared.title, exact: true })
  ).toBeVisible();
  await expect(
    recent.getByRole("link", {
      name: `Open Collection ${space.name} / Examples`,
      exact: true,
    })
  ).toHaveAttribute("href", `/collections/${child.id}`);
  const navigation = page.getByRole("navigation", {
    name: "Library navigation",
  });
  await openByTab(
    page,
    navigation.getByRole("link", { name: "All Items", exact: true })
  );
  await expect(
    page.getByRole("heading", { name: "All Items", exact: true })
  ).toBeVisible();
  await expect(page).toHaveURL(/\/all-items(?:\?.*)?$/u);
  await page.setViewportSize({ width: 320, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  const list = page.getByRole("region", { name: "All Items", exact: true });
  const rowOf = (title: string) =>
    list.getByRole("listitem").filter({
      has: page.getByRole("link", { name: title, exact: true }),
    });
  // Deprecated Items are kept apart from current ones.
  await expect(
    list.getByRole("link", { name: shared.title, exact: true })
  ).toHaveCount(0);
  await expect(rowOf(inbox.title)).toContainText("No collections · in Inbox");
  await expect(
    list.getByRole("link", { name: archived.title, exact: true })
  ).toHaveCount(0);
  await expect(
    list.getByRole("link", { name: trashed.title, exact: true })
  ).toHaveCount(0);
  await list.getByRole("link", { name: /^Deprecated/u }).click();
  await expect(page).toHaveURL(/type=deprecated/u);
  const sharedLink = list.getByRole("link", {
    name: shared.title,
    exact: true,
  });
  await expect(sharedLink).toHaveCount(1);
  await expect(sharedLink).toHaveAttribute("href", `/items/${shared.id}`);
  const row = rowOf(shared.title);
  await expect(row).toContainText(`${space.name} / Examples`);
  await expect(row).toContainText(`Also in ${space.name}`);
  await expect(row).toContainText("A useful navigation example");
  await expect(
    row.getByText("Note", { exact: true }).filter({ visible: true })
  ).toBeVisible();
  await expect(row.getByText("Deprecated", { exact: true })).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  // All Items opens the Item over the list; "Open as page" reaches its page.
  await sharedLink.press("Enter");
  await page
    .getByRole("dialog", { name: shared.title })
    .getByRole("link", { name: "Open as page" })
    .click();
  await expect(page).toHaveURL(`/items/${shared.id}`);
  await expect(
    page.getByRole("heading", { level: 1, name: shared.title, exact: true })
  ).toBeVisible();
  const archive = await startArchive(page);
  await archive
    .getByRole("button", { name: "Archive", exact: true })
    .press("Enter");
  await expect(
    page.getByText("Archived", { exact: true }).first()
  ).toBeVisible();
  // Hold the replacement query after Archive so a transient stale row is
  // observable, rather than only asserting its eventual disappearance.
  const allItemsRpc = "**/api/rpc/items/allItems";
  const refresh = Promise.withResolvers<undefined>();
  const requested = page.waitForRequest(allItemsRpc);
  await page.route(allItemsRpc, async (request) => {
    await refresh.promise;
    await request.continue();
  });
  try {
    await navigation
      .getByRole("link", { name: "All Items", exact: true })
      .press("Enter");
    await requested;
    await expect(
      page.getByRole("heading", { name: "All Items", exact: true })
    ).toBeFocused();
    // The cached Deprecated list must not show the Archived Item while its
    // refresh is held.
    await list.getByRole("link", { name: /^Deprecated/u }).click();
    await expect(sharedLink).toHaveCount(0, { timeout: 1000 });
  } finally {
    refresh.resolve(undefined);
    await page.unrouteAll({ behavior: "wait" });
  }
  await expect(sharedLink).toHaveCount(0);
  await list.getByRole("link", { name: /^All \d/u }).click();
  await expect(
    list.getByRole("link", { name: inbox.title, exact: true })
  ).toBeVisible();
});

test("owner navigates Spaces, Collections, search and detail with meaningful keyboard focus", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  test.setTimeout(60_000);
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const space = await client.collections.create({
    name: `Keyboard Space ${suffix}`,
    parentId: null,
  });
  const child = await client.collections.create({
    name: "Keyboard Collection",
    parentId: space.id,
  });
  const other = await client.collections.create({
    name: `Other Space ${suffix}`,
    parentId: null,
  });
  await client.collections.create({
    name: child.name,
    parentId: other.id,
  });
  const record = await client.items.capture({
    title: `Keyboard navigation ${suffix}`,
    content: { kind: "text", text: "Discoverable through navigation" },
    collectionIds: [child.id],
  });
  await page.goto("/");
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  const navigation = page.getByRole("navigation", {
    name: "Library navigation",
  });
  await openByTab(
    page,
    page.getByRole("link", { name: space.name, exact: true })
  );
  await expect(page).toHaveURL(`/collections/${space.id}`);
  await expect(
    page.getByRole("heading", { name: space.name, exact: true })
  ).toBeFocused();
  const pin = page.getByRole("button", { name: "Pin", exact: true });
  await expect(pin).toBeEnabled();
  await page.keyboard.press("Tab");
  await expect(pin).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: /^Search in /u })
  ).toBeFocused();

  const childLink = page
    .getByRole("region", { name: "Collections", exact: true })
    .getByRole("link", { name: child.name, exact: true });
  await openByTab(page, childLink);
  await expect(page).toHaveURL(`/collections/${child.id}`);
  await expect(
    page.getByRole("heading", { name: child.name, exact: true })
  ).toBeFocused();

  await openByTab(
    page,
    page
      .getByRole("navigation", { name: "breadcrumb" })
      .getByRole("link", { name: space.name, exact: true })
  );
  await expect(page).toHaveURL(`/collections/${space.id}`);
  await expect(
    page.getByRole("heading", { name: space.name, exact: true })
  ).toBeFocused();
  await openByTab(page, childLink);
  await expect(page).toHaveURL(`/collections/${child.id}`);
  await expect(
    page.getByRole("heading", { name: child.name, exact: true })
  ).toBeFocused();

  const scopedSearch = page.getByRole("button", { name: /^Search in /u });
  const search = page.getByRole("region", { name: "Search", exact: true });
  const searchHeading = search.getByRole("heading", {
    name: "Search",
    exact: true,
  });
  const input = search.getByRole("combobox", { name: "Search Library" });
  const scopeMenu = search.getByRole("button", { name: /^Search in:/u });
  const palette = page.getByRole("dialog", { name: "Command Palette" });
  const paletteInput = palette.getByRole("combobox", {
    name: "Search Items and Collections",
  });
  const viewAll = palette.getByRole("option", { name: "View all results" });
  const viewAllResults = async () => {
    await expect(viewAll).toBeVisible();
    await paletteInput.press("End");
    await expect(viewAll).toHaveAttribute("aria-selected", "true");
    await paletteInput.press("Enter");
    await expect(searchHeading).toBeFocused();
  };
  await openByTab(page, scopedSearch);
  await expect(paletteInput).toBeFocused();
  await paletteInput.fill(record.title);
  await viewAllResults();
  await expect(scopeMenu).toContainText(child.name);
  await page.getByRole("link", { name: "Close Search page" }).press("Enter");
  await expect(search).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: child.name, exact: true })
  ).toBeFocused();

  const globalSearch = navigation.getByRole("button", {
    name: "Search",
    exact: true,
  });
  await openByTab(page, globalSearch);
  await expect(paletteInput).toBeFocused();
  await paletteInput.fill(record.title);
  await viewAllResults();
  await expect(scopeMenu).toContainText("Library");
  await expect(input).toHaveValue(record.title);
  await expect(globalSearch).toHaveAttribute("aria-current", "page");
  await openByTab(page, globalSearch, "Shift+Tab");
  await expect(input).toBeFocused();
  await expect(palette).toHaveCount(0);
  await search
    .getByRole("link", { name: record.title, exact: true })
    .press("Enter");
  // A search result opens the shared Item modal; "Open as page" leaves Search.
  await page
    .getByRole("dialog", { name: record.title })
    .getByRole("link", { name: "Open as page" })
    .press("Enter");
  await expect(page).toHaveURL(new RegExp(`/items/${record.id}(\\?|$)`, "u"));
  await expect(search).toHaveCount(0);
  // The closing Item modal briefly keeps its own title heading.
  await expect(
    page.getByRole("heading", { level: 1, name: record.title, exact: true })
  ).toBeFocused();

  await openByTab(
    page,
    navigation.getByRole("link", { name: "Inbox", exact: true })
  );
  await expect(page).toHaveURL("/inbox");
  await expect(
    page.getByRole("heading", { name: "Inbox", exact: true })
  ).toBeFocused();
  await openByTab(
    page,
    navigation.getByRole("link", { name: "Trash", exact: true }),
    "Shift+Tab"
  );
  await expect(page).toHaveURL("/trash");
  await expect(
    page.getByRole("heading", { name: "Trash", exact: true })
  ).toBeFocused();
  await navigation
    .getByRole("link", { name: "Library", exact: true })
    .press("Enter");
  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { name: "Library", exact: true })
  ).toBeFocused();
});

test("owner keeps keyboard focus across All Items pages", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const firstPage = await client.items.allItems({ page: 0 });
  if (!firstPage.hasNext) {
    await Promise.all(
      Array.from(
        { length: 25 - firstPage.items.length },
        async (_, index) =>
          await client.items.capture({
            title: `Pagination Item ${index} ${crypto.randomUUID()}`,
            content: { kind: "text", text: "Keyboard pagination" },
            collectionIds: [],
          })
      )
    );
  }
  await page.goto("/all-items");
  // The date group counts every Item in it, not only the loaded page.
  const { dates } = await client.items.allItems({ page: 0 });
  await expect(page.getByRole("region", { name: "Today" })).toContainText(
    `Today${new Intl.NumberFormat("en").format(dates.today ?? 0)}`
  );
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  const list = page.getByRole("region", { name: "All Items", exact: true });
  const rows = list.getByRole("listitem");
  await expect(rows).toHaveCount(24);
  // Loading the next page keeps focus on the row the owner reached.
  // Rows are appended, so the 24th row keeps its position after loading.
  const lastLink = rows.nth(23).getByRole("link").first();
  await lastLink.focus();
  await page.mouse.wheel(0, 4000);
  await expect(rows).not.toHaveCount(24);
  await expect(lastLink).toBeFocused();
  await expect(list.getByRole("status")).toContainText(/^Showing \d+ of \d+/u);
});

test("Home and Collection keep the same open pages and rail positions", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID().slice(0, 8);
  const names = [
    `Design ${suffix}`,
    `Engineering ${suffix}`,
    `Product ${suffix}`,
  ] as const;
  const createSpace = async (name: string) =>
    await client.collections.create({ name, parentId: null });
  const [design, engineering, product] = await Promise.all([
    createSpace(names[0]),
    createSpace(names[1]),
    createSpace(names[2]),
  ]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const home = page.getByRole("link", { name: "Library home", exact: true });
  const spaceCards = page.getByRole("list", { name: "Spaces" });
  const strip = page.getByRole("navigation", { name: "Open pages" });
  const tabs = strip.getByRole("link");
  const selectedTabs = strip.locator('[aria-current="page"]');
  const rail = page.getByRole("navigation", { name: "Library navigation" });
  const newItem = rail.getByRole("button", { name: "New Item", exact: true });
  await expect(newItem).toBeEnabled({ timeout: 15_000 });
  const openFromHome = async (space: typeof design) => {
    await spaceCards
      .getByRole("link", { name: space.name, exact: true })
      .click();
    await expect(page).toHaveURL(`/collections/${space.id}`);
    await expect(selectedTabs).toContainText(space.name);
    await home.click();
    await expect(page).toHaveURL("/");
  };
  await openFromHome(design);
  await openFromHome(engineering);
  await openFromHome(product);
  const expectedTabs = names.map((name) => new RegExp(`${name}.*Library`, "u"));
  await expect(tabs).toHaveText(expectedTabs);
  await expect(selectedTabs).toHaveCount(0);
  await expect(home).toHaveAttribute("aria-current", "page");
  // The tab of the page shown now is wider, so only the places are compared.
  const shellPositions = async () => {
    const boxes = await Promise.all(
      [
        ...names.map((name) => tabs.filter({ hasText: name })),
        rail.getByRole("link", { name: "Inbox", exact: true }),
        newItem,
      ].map(async (entry) => await entry.boundingBox())
    );
    return boxes.map((box) => box && { x: box.x, y: box.y });
  };
  const homePositions = await shellPositions();
  await tabs.filter({ hasText: names[2] }).click();
  await expect(selectedTabs).toContainText(product.name);
  await expect(tabs).toHaveText(expectedTabs);
  await expect(home).not.toHaveAttribute("aria-current", "page");
  await expect(newItem).toHaveAccessibleDescription(`Saves to ${names[2]}`);
  expect(await shellPositions()).toEqual(homePositions);

  await page.setViewportSize({ width: 390, height: 844 });
  await home.click();
  await expect(selectedTabs).toHaveCount(0);
  const openPages = page.getByRole("button", { name: /open pages?$/u });
  const pages = page.getByRole("dialog", { name: "Pages", exact: true });
  await openPages.click();
  await pages.getByRole("link", { name: names[0] }).click();
  await expect(selectedTabs).toContainText(design.name);
  await openPages.click();
  await pages.getByRole("link", { name: names[2] }).click();
  await expect(selectedTabs).toContainText(product.name);
  // A phone shows the current page; the others are in the Pages list.
  await expect(tabs).toHaveText(expectedTabs.slice(2));
  await expect(selectedTabs).toBeInViewport({ ratio: 1 });
  await page.reload();
  await expect(tabs).toHaveText(expectedTabs.slice(2));
  await expect(selectedTabs).toContainText(product.name);
  await expect(selectedTabs).toBeInViewport({ ratio: 1 });
});

test("owner finds, opens and closes pages from one list by keyboard", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID().slice(0, 8);
  const space = await client.collections.create({
    name: `Pages ${suffix}`,
    parentId: null,
  });
  const child = await client.collections.create({
    name: `Shells ${suffix}`,
    parentId: space.id,
  });
  const note = await client.items.capture({
    title: `Shell notes ${suffix}`,
    content: { kind: "text", text: "Pinned page" },
    collectionIds: [child.id],
    itemType: "Note",
  });
  await client.items.setPinned({ id: note.id, pinned: true });
  const newItem = page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true });
  // A page joins the open tabs once it has hydrated.
  const visit = async (path: string) => {
    await page.goto(path);
    await expect(newItem).toBeEnabled({ timeout: 15_000 });
  };
  await visit(`/collections/${space.id}`);
  await visit(`/collections/${child.id}`);
  await visit("/settings");

  // The pin arrow starts on Pinned; Enter opens the first match.
  const pages = page.getByRole("dialog", { name: "Pages", exact: true });
  const find = pages.getByRole("textbox", { name: "Find a page" });
  const pinnedArrow = page.getByRole("button", { name: "Show pinned pages" });
  await pinnedArrow.press("Enter");
  await expect(find).toBeFocused();
  await expect(
    pages.getByRole("button", { name: /^Pinned \d+$/u })
  ).toHaveAttribute("aria-pressed", "true");
  const accessibility = await new AxeBuilder({ page })
    .include('[data-slot="popover-content"]')
    .analyze();
  expect(accessibility.violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(pages).toHaveCount(0);
  await expect(pinnedArrow).toBeFocused();

  // The other button starts on Open, with the current page first.
  const openPages = page.getByRole("button", { name: /open pages?$/u });
  await openPages.press("Enter");
  await expect(
    pages.getByRole("list", { name: "Last used" }).getByRole("link")
  ).toContainText("Settings");
  await expect(
    pages.getByRole("button", { name: `Close Shell notes ${suffix}` })
  ).toHaveCount(0);
  await pages.getByRole("button", { name: `Close ${space.name}` }).click();
  await expect(find).toBeFocused();
  await expect(pages.getByRole("link", { name: /^Pages/u })).toHaveCount(0);
  await pages.getByRole("button", { name: "Close unpinned" }).click();
  await expect(pages.getByRole("link", { name: child.name })).toHaveCount(1);
  await expect(
    page.getByRole("navigation", { name: "Open pages" })
  ).toHaveCount(0);

  await pages.getByRole("button", { name: "Recently closed" }).click();
  await find.fill(suffix);
  await expect(pages.getByRole("link")).toHaveCount(2);
  await page.keyboard.press("ArrowDown");
  await expect(pages.getByRole("link").first()).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(find).toBeFocused();
  await find.fill(`${space.name} / shells`);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/collections/${child.id}`);
  await expect(pages).toHaveCount(0);

  // The current page's tinted row stays readable in the darkest Space colours.
  await openPages.press("Enter");
  const current = pages.locator('[data-space-row="tinted"]');
  await expect(current).toContainText("Current");
  for (const ink of ["cornflower", "orchid", "rose", "teal", "tangerine"]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one row is recoloured and checked at a time.
    await current.evaluate((row, name) => {
      row.parentElement?.style.setProperty(
        "--space-ink",
        `var(--space-${name})`
      );
    }, ink);
    // oxlint-disable-next-line eslint/no-await-in-loop -- one row is recoloured and checked at a time.
    const row = await new AxeBuilder({ page })
      .include('[data-space-row="tinted"]')
      .withRules("color-contrast")
      .analyze();
    expect(row.violations, ink).toEqual([]);
    expect(row.incomplete, ink).toEqual([]);
  }
  await page.keyboard.press("Escape");
  await expect(pages).toHaveCount(0);

  await pinnedArrow.press("Enter");
  await find.fill(`shell notes ${suffix}`);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/items/${note.id}`);
  await client.items.setPinned({ id: note.id, pinned: false });
});

test("opened Items stay in the top bar as tabs", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID().slice(0, 8);
  const space = await client.collections.create({
    name: `Tabs ${suffix}`,
    parentId: null,
  });
  const child = await client.collections.create({
    name: `Mobile ${suffix}`,
    parentId: space.id,
  });
  const capture = async (title: string, collectionIds: string[]) =>
    await client.items.capture({
      title: `${title} ${suffix}`,
      content: { kind: "text", text: "Open page" },
      collectionIds,
    });
  const [filed, unfiled] = await Promise.all([
    capture("Today view", [child.id]),
    capture("Loose note", []),
  ]);
  await page.setViewportSize({ width: 1440, height: 900 });
  const newItem = page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true });
  const visit = async (path: string) => {
    await page.goto(path);
    await expect(newItem).toBeEnabled({ timeout: 15_000 });
  };
  await visit(`/collections/${child.id}`);
  await visit(`/items/${filed.id}`);
  await visit(`/items/${unfiled.id}`);

  const strip = page.getByRole("navigation", { name: "Open pages" });
  const tabs = strip.getByRole("link");
  await expect(tabs).toHaveText([
    `Mobile ${suffix}Tabs ${suffix}`,
    `Today view ${suffix}Tabs ${suffix} · Mobile ${suffix}`,
    `Loose note ${suffix}Inbox`,
  ]);
  await expect(strip.locator('[aria-current="page"]')).toContainText(
    "Loose note"
  );

  // Library still continues in the last Collection, not in an Item.
  await page.getByRole("link", { name: "Library home", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(tabs).toHaveCount(3);
  await expect(
    page.getByRole("main").getByRole("link", { name: `Mobile ${suffix}` })
  ).not.toHaveCount(0);

  // Closing the current tab moves to its neighbour.
  await tabs.filter({ hasText: "Today view" }).click();
  await expect(page).toHaveURL(`/items/${filed.id}`);
  await strip
    .getByRole("button", { name: `Close Today view ${suffix} page` })
    .click();
  await expect(page).toHaveURL(`/items/${unfiled.id}`);
  await expect(tabs).toHaveCount(2);
  await page.getByRole("button", { name: /open pages?$/u }).click();
  const pages = page.getByRole("dialog", { name: "Pages", exact: true });
  await pages.getByRole("button", { name: "Recently closed" }).click();
  await pages.getByRole("link", { name: `Today view ${suffix}` }).click();
  await expect(page).toHaveURL(`/items/${filed.id}`);
  await expect(tabs).toHaveCount(3);

  // A trashed Item leaves the bar.
  await client.items.trash({ id: unfiled.id });
  await visit(`/collections/${child.id}`);
  await expect(tabs).toHaveCount(2);

  // A pinned page keeps its place beside Home instead of a second tab.
  await client.items.setPinned({ id: filed.id, pinned: true });
  await visit(`/items/${filed.id}`);
  await expect(
    page
      .getByRole("navigation", { name: "Pinned", exact: true })
      .getByRole("link", { name: `Open pinned Today view ${suffix}` })
  ).toHaveAttribute("aria-current", "page");
  await expect(tabs).toHaveCount(1);
  await client.items.setPinned({ id: filed.id, pinned: false });
});

test("owner opens quick capture by keyboard and sees the destination of the current route", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const space = await client.collections.create({
    name: `Capture destination ${crypto.randomUUID()}`,
    parentId: null,
  });
  const child = await client.collections.create({
    name: "Nested capture destination",
    parentId: space.id,
  });
  const path = `${space.name} / ${child.name}`;
  await page.goto("/");
  const newItem = page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true });
  const dialog = page.getByRole("dialog", { name: "New Item", exact: true });
  await expect(newItem).toBeEnabled({ timeout: 15_000 });
  // Every owner route uses the rail: New Item follows Inbox (or Review).
  const openCapture = async (target: string) => {
    const review = page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("link", { name: /^Review \d+$/u });
    const previous =
      (await review.count()) === 0
        ? page.getByRole("link", { name: "Inbox", exact: true })
        : review;
    await previous.focus();
    await page.keyboard.press("Tab");
    await expect(newItem).toBeFocused();
    await expect(newItem).toHaveAccessibleDescription(`Saves to ${target}`);
    await expect(page.getByRole("tooltip")).toHaveText(`Saves to ${target}`);
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    // The aside names the destination; the footer repeats it.
    await expect(
      dialog
        .getByRole("region", { name: "Where it goes", exact: true })
        .getByText(target, { exact: true })
    ).toBeVisible();
    await expect(dialog.getByText(/^Saves to /u)).toHaveText(
      `Saves to ${target}`
    );
    await expect(dialog.getByLabel("Title", { exact: true })).toBeEnabled({
      timeout: 15_000,
    });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(newItem).toBeFocused();
  };
  await openCapture("Inbox");
  await page
    .getByRole("link", { name: space.name, exact: true })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: space.name, exact: true })
  ).toBeFocused();
  await openCapture(space.name);
  await page
    .getByRole("region", { name: "Collections", exact: true })
    .getByRole("link", { name: child.name, exact: true })
    .press("Enter");
  await expect(page).toHaveURL(`/collections/${child.id}`);
  await expect(
    page.getByRole("heading", { name: child.name, exact: true })
  ).toBeFocused();
  await openCapture(path);
  await page
    .getByRole("link", { name: "All Items", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: "All Items", exact: true })
  ).toBeFocused();
  await openCapture("Inbox");
});

test("owner moves through the Collection tree from the breadcrumb", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const create = async (name: string, parentId: string | null) =>
    await client.collections.create({ name, parentId });
  const space = await create(`Tree ${suffix}`, null);
  const other = await create(`Elsewhere ${suffix}`, null);
  const examples = await create("Examples", space.id);
  const papers = await create("Papers", space.id);
  const mobile = await create("Mobile apps", examples.id);
  const web = await create("Web apps", examples.id);
  const patterns = await create("Patterns", other.id);
  const crumbs = await create(`Breadcrumbs ${suffix}`, patterns.id);
  const breadcrumb = page.getByRole("navigation", { name: "breadcrumb" });
  const hydrated = page.getByRole("button", { name: "Collection actions" });

  await page.goto(`/collections/${mobile.id}`);
  await expect(hydrated).toBeEnabled({ timeout: 15_000 });
  await breadcrumb
    .getByRole("button", { name: `Collections in ${space.name}` })
    .click();
  await page.getByRole("menuitem", { name: /^Examples/u }).hover();
  await expect(
    page.getByRole("menuitem", { name: /^Mobile apps/u })
  ).toHaveAttribute("aria-current", "page");
  await page.getByRole("menuitem", { name: /^Web apps/u }).click();
  await expect(page).toHaveURL(`/collections/${web.id}`);
  // Route focus moves to the heading after render and would close a menu
  // opened before it.
  await expect(
    page.getByRole("heading", { name: "Web apps", exact: true })
  ).toBeFocused();

  await breadcrumb
    .getByRole("button", { name: `Collections in ${space.name}` })
    .click();
  await page.getByRole("menuitem", { name: /^Papers/u }).click();
  await expect(page).toHaveURL(`/collections/${papers.id}`);
  await expect(
    page.getByRole("heading", { name: "Papers", exact: true })
  ).toBeVisible();

  await breadcrumb.getByRole("button", { name: "Switch Space" }).click();
  await page
    .getByRole("option", { name: new RegExp(`^${other.name}`, "u") })
    .click();
  await expect(page).toHaveURL(`/collections/${other.id}`);

  await page.goto(`/collections/${mobile.id}`);
  await expect(hydrated).toBeEnabled({ timeout: 15_000 });
  await breadcrumb.getByRole("button", { name: "Switch Space" }).click();
  const jump = page.getByRole("combobox", {
    name: "Switch Space or find a Collection",
  });
  await expect(jump).toBeFocused();
  await jump.fill(`breadcrumbs ${suffix}`);
  const result = page.getByRole("option", { name: /^Breadcrumbs/u });
  await expect(result).toContainText(`in ${other.name} / Patterns`);
  await expect(
    page.getByRole("option", {
      name: `Search Items for “breadcrumbs ${suffix}”`,
    })
  ).toBeVisible();
  await page.getByRole("option", { name: /^Search Items for/u }).click();
  const palette = page.getByRole("dialog", { name: "Command Palette" });
  const search = palette.getByRole("combobox", {
    name: "Search Items and Collections",
  });
  await expect(jump).toHaveCount(0);
  await expect(search).toBeFocused();
  await expect(search).toHaveValue(`breadcrumbs ${suffix}`);
  await expect(
    palette.getByRole("button", { name: /^Search in:/u })
  ).toContainText("Library");
  await expect(page).toHaveURL(`/collections/${mobile.id}`);
  await search.press("Escape");
  await expect(palette).toHaveCount(0);
  const switcher = breadcrumb.getByRole("button", { name: "Switch Space" });
  await expect(switcher).toBeFocused();

  await switcher.press("Enter");
  await expect(jump).toBeFocused();
  await jump.fill(`breadcrumbs ${suffix}`);
  await expect(result).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/collections/${crumbs.id}`);
});

test("moving between owner screens reuses the access answer and an ended session still returns to sign-in", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  await ownerClient(context, baseURL);
  const opens: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/rpc/library/open")) {
      opens.push(request.url());
    }
  });
  await page.goto("/");
  const navigation = page.getByRole("navigation", {
    name: "Library navigation",
  });
  await expect(
    navigation.getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  await page.getByRole("link", { name: "All Items", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "All Items", exact: true })
  ).toBeVisible();
  expect(opens).toEqual([]);

  await context.clearCookies();
  await page
    .getByRole("link", { name: /^Inbox/u })
    .first()
    .click();
  await expect(page).toHaveURL(/\/login/u);
});
