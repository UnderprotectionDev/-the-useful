/* oxlint-disable eslint/no-await-in-loop -- Every step waits for the one before it; parallel steps would slow each other. */
// Measures how long the owner waits from a click until the next screen can be
// used. See "Measuring the Item page" in README.md.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import nodePath from "node:path";
import { parseArgs } from "node:util";

import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { chromium } from "@playwright/test";
import type { Browser, Locator, Page } from "@playwright/test";

import type { rpcRouter } from "@/server/orpc/router.server";

import { startLatencyProxy } from "./latency-proxy";
import { itemKinds, itemTitle, ownerCookie, seedLibrary } from "./seed";
import type { ItemKind } from "./seed";

const { values: options } = parseArgs({
  options: {
    // One or more built outputs, measured in turn; "development" runs Vite.
    server: { type: "string", multiple: true, default: [".output"] },
    runs: { type: "string", default: "5" },
    // Round trip to the hosted database and bucket, in milliseconds.
    latency: { type: "string", default: "50" },
    // Time the pointer rests on a control before the click.
    hover: { type: "string", default: "100" },
    only: {
      type: "string",
      multiple: true,
      default: ["dialog", "page", "address", "edit", "refresh", "pages"],
    },
    // Restarts the server for every run and reports its first requests too.
    cold: { type: "boolean", default: false },
    json: { type: "string" },
  },
});
const latency = Number(options.latency);
const hover = Number(options.hover);

declare global {
  var performanceWatch: { click?: number; tasks: PerformanceEntry[] };
}

interface Measure {
  server: string;
  flow: string;
  kind: string;
  // Click until the screen was painted and usable.
  ready: number;
  // The request the screen waited for, relative to the click.
  data: { start: number; end: number } | null;
  // Scripts fetched after the pointer arrived.
  scripts: { count: number; end: number };
  // Main-thread blocking between the click and `ready`, and in the second after.
  blocked: number;
  blockedAfter: number;
}

// Runs in the page. Watches every frame after a click for the target screen.
const watch = () => {
  const state: typeof globalThis.performanceWatch = { tasks: [] };
  new PerformanceObserver((list) => {
    state.tasks.push(...list.getEntries());
  }).observe({ type: "longtask", buffered: true });
  performance.setResourceTimingBufferSize(5000);
  // A disabled control gets no click event, and the owner still waits on it.
  addEventListener(
    "pointerdown",
    (event) => {
      state.click ??= event.timeStamp;
    },
    { capture: true }
  );
  globalThis.performanceWatch = state;
};

interface Target {
  path: string;
  // An element with this text shows that the screen is there. Tabs and lists
  // repeat titles, so it names the element and not only the text.
  selector: string;
  text?: string;
  // The element must also accept input.
  editable?: boolean;
  request?: string;
}

const waitForTarget = async ({
  path,
  selector,
  text = "",
  editable = false,
  request,
}: Target) => {
  const state = globalThis.performanceWatch;
  const armed = performance.now();
  const reached = () => {
    if (location.pathname !== path || state.click === undefined) {
      return false;
    }
    return [...document.querySelectorAll<HTMLElement>(selector)].some(
      (element) =>
        element.textContent.includes(text) &&
        (!editable || element.isContentEditable)
    );
  };
  const painted = Promise.withResolvers<number>();
  const frame = () => {
    if (reached()) {
      // The next frame starts once this one was painted.
      requestAnimationFrame(() => {
        setTimeout(() => {
          painted.resolve(performance.now());
        }, 0);
      });
    } else if (performance.now() - armed > 30_000) {
      painted.reject(new Error(`Timed out waiting for ${path} ${selector}`));
    } else {
      requestAnimationFrame(frame);
    }
  };
  frame();
  const ready = await painted.promise;
  const second = Promise.withResolvers<undefined>();
  setTimeout(second.resolve, 1000);
  await second.promise;
  const click = state.click ?? 0;
  const blockedBetween = (from: number, to: number) =>
    state.tasks
      .filter(
        ({ startTime, duration }) =>
          startTime + duration > from && startTime < to
      )
      .reduce((total, { duration }) => total + duration, 0);
  const resources = performance
    .getEntriesByType("resource")
    .filter((entry) => entry.startTime >= armed && entry.startTime < ready)
    .filter(
      (entry): entry is PerformanceResourceTiming =>
        entry instanceof PerformanceResourceTiming
    );
  const data = resources.find(
    ({ name }) => request !== undefined && name.endsWith(request)
  );
  const scripts = resources.filter(({ name }) =>
    /\.[jt]sx?(?:\?|$)/u.test(name)
  );
  return {
    ready: ready - click,
    data: data
      ? { start: data.startTime - click, end: data.responseEnd - click }
      : null,
    scripts: {
      count: scripts.length,
      end: Math.max(
        0,
        ...scripts.map(({ responseEnd }) => responseEnd - click)
      ),
    },
    blocked: blockedBetween(click, ready),
    blockedAfter: blockedBetween(ready, ready + 1000),
  };
};

const press = async (
  page: Page,
  control: Locator,
  target: Target,
  // Presses again until the target shows, as the owner does when nothing happens.
  insist = false
) => {
  await control.scrollIntoViewIfNeeded();
  const box = await control.boundingBox();
  if (!box) {
    throw new Error("The control is not on screen");
  }
  // Start away from the control so its hover handlers run.
  await page.mouse.move(700, 5);
  await page.evaluate(() => {
    delete globalThis.performanceWatch.click;
  });
  const evaluate = async () => {
    try {
      return await page.evaluate(waitForTarget, target);
    } catch (error) {
      await page.screenshot({ path: nodePath.join(logs, "timeout.png") });
      console.error(nodePath.join(logs, "timeout.png"), target);
      throw error;
    }
  };
  const result = evaluate();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(hover);
  await page.mouse.down();
  await page.mouse.up();
  if (insist) {
    while (
      (await Promise.race([result, page.waitForTimeout(250)])) === undefined
    ) {
      await control.click({ force: true, timeout: 1000 }).catch(() => null);
    }
  }
  return await result;
};

const settle = async (page: Page) => {
  await page.waitForLoadState("networkidle").catch(() => null);
  await page.waitForTimeout(300);
};

const rail = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("link", { name, exact: true });
const mode = (page: Page, name: "Edit" | "Preview") =>
  page
    .getByRole("radiogroup", { name: "Item mode" })
    .getByRole("radio", { name, exact: true });

const measureServer = async (
  browser: Browser,
  name: string,
  origin: string,
  cookie: string
) => {
  const separator = cookie.indexOf("=");
  const measures: Measure[] = [];
  const openPage = async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await context.addCookies([
      {
        name: cookie.slice(0, separator),
        value: cookie.slice(separator + 1),
        url: origin,
      },
    ]);
    const page = await context.newPage();
    page.on("pageerror", (error) => {
      throw error;
    });
    await page.addInitScript(watch);
    return page;
  };
  const client = createORPCClient<RouterClient<typeof rpcRouter>>(
    new RPCLink({ origin, url: "/api/rpc", headers: { cookie } })
  );
  const library = await seedLibrary(client);
  const record = (
    flow: string,
    kind: string,
    result: Awaited<ReturnType<typeof waitForTarget>>
  ) => {
    measures.push({ server: name, flow, kind, ...result });
  };
  const content = (kind: ItemKind): Target => ({
    path: `/items/${library.itemId(kind)}`,
    selector: "[data-item-document]",
    text: `Marker ${kind} begins here.`,
    request: "/items/detail",
  });
  const allItems: Target = {
    path: "/all-items",
    selector: `[data-item-card="${library.itemId("short")}"]`,
    request: "/items/allItems",
  };
  const link = (page: Page, kind: ItemKind) =>
    page.locator(`[data-item-card="${library.itemId(kind)}"]`);
  const collectionUrl = `/collections/${library.spaceId}`;

  if (options.only.includes("dialog")) {
    const page = await openPage();
    await page.goto(`${origin}/all-items`);
    await settle(page);
    const open = async (flow: string) => {
      for (const kind of itemKinds) {
        record(
          `Item dialog, ${flow}`,
          kind,
          await press(page, link(page, kind), {
            path: "/all-items",
            selector: '[role="dialog"] h2',
            text: itemTitle(kind),
            request: "/items/detail",
          })
        );
        await settle(page);
        record(
          `Dialog → page, ${flow}`,
          kind,
          await press(
            page,
            page
              .getByRole("dialog")
              .getByRole("link", { name: "Open as page" }),
            content(kind)
          )
        );
        await settle(page);
        record(
          "Item → All Items",
          kind,
          await press(page, rail(page, "All Items"), allItems)
        );
        await settle(page);
      }
    };
    await open("first");
    await open("return");
    // Past the 30 s that a read counts as current.
    await page.waitForTimeout(31_000);
    await open("after 30 s");
    await page.context().close();
  }

  if (options.only.includes("page")) {
    const page = await openPage();
    await page.goto(`${origin}/all-items`);
    await settle(page);
    const open = async (flow: string) => {
      for (const kind of itemKinds) {
        await link(page, kind).hover();
        await page
          .getByRole("button", { name: `Actions for ${itemTitle(kind)}` })
          .click();
        record(
          `Item page, ${flow}`,
          kind,
          await press(
            page,
            page.getByRole("menuitem", { name: "Open as page" }),
            content(kind)
          )
        );
        await settle(page);
        await press(page, rail(page, "All Items"), allItems);
        await settle(page);
      }
    };
    await open("first");
    await open("return");
    await page.waitForTimeout(31_000);
    await open("after 30 s");
    await page.context().close();
  }

  if (options.only.includes("address")) {
    for (const kind of itemKinds) {
      const page = await openPage();
      const started = performance.now();
      // Images may still load; the owner can already read and click.
      await page.goto(`${origin}/items/${library.itemId(kind)}`, {
        waitUntil: "commit",
      });
      const opened = () => ({
        ready: performance.now() - started,
        data: null,
        scripts: { count: 0, end: 0 },
        blocked: 0,
        blockedAfter: 0,
      });
      await page.locator("[data-item-document]").waitFor();
      record("Item address, until visible", kind, opened());
      // The server's HTML ignores clicks until React attached to it.
      await page.waitForFunction(() => {
        const radio = document.querySelector(
          '[aria-label="Item mode"] [role="radio"]'
        );
        return (
          radio !== null &&
          Object.keys(radio).some((key) => key.startsWith("__reactFiber"))
        );
      });
      record("Item address, until interactive", kind, opened());
      await page.context().close();
    }
  }

  if (options.only.includes("edit")) {
    for (const kind of itemKinds) {
      const page = await openPage();
      await page.goto(`${origin}/items/${library.itemId(kind)}`);
      await settle(page);
      const editor: Target = {
        path: `/items/${library.itemId(kind)}`,
        selector: '[role="textbox"][aria-label="Content"]',
        editable: true,
      };
      record(
        "Edit, first",
        kind,
        await press(page, mode(page, "Edit"), editor)
      );
      await settle(page);
      record(
        "Edit → Preview",
        kind,
        await press(page, mode(page, "Preview"), content(kind))
      );
      await settle(page);
      record(
        "Edit, again",
        kind,
        await press(page, mode(page, "Edit"), editor)
      );
      // The editor accepts typing; undone so nothing is saved.
      const box = page.getByRole("textbox", { name: "Content", exact: true });
      await box.focus();
      await page.keyboard.type("typed");
      const text = await box.textContent();
      if (text?.includes("typed") !== true) {
        throw new Error("The editor did not accept typing");
      }
      await page.context().close();
    }
  }

  if (options.only.includes("refresh")) {
    const page = await openPage();
    await page.goto(`${origin}/items/${library.itemId("short")}`);
    await settle(page);
    await press(page, rail(page, "All Items"), allItems);
    await page.waitForTimeout(31_000);
    await link(page, "short").hover();
    await page
      .getByRole("button", { name: `Actions for ${itemTitle("short")}` })
      .click();
    // Back on an Item read more than 30 s ago, which refreshes behind the page.
    await page.getByRole("menuitem", { name: "Open as page" }).click();
    await page.locator("[data-item-document]").waitFor();
    record(
      "Edit, while refreshing",
      "short",
      await press(
        page,
        mode(page, "Edit"),
        {
          path: `/items/${library.itemId("short")}`,
          selector: '[role="textbox"][aria-label="Content"]',
          editable: true,
        },
        true
      )
    );
    await page.context().close();
  }

  if (options.only.includes("pages")) {
    const page = await openPage();
    await page.goto(`${origin}/`);
    await settle(page);
    const pages: [string, Target][] = [
      ["All Items", allItems],
      [
        "Inbox",
        {
          path: "/inbox",
          selector: '[aria-label="Inbox Items"]',
          text: "Filler",
          request: "/items/inbox",
        },
      ],
      [
        "Trash",
        {
          path: "/trash",
          selector: "h1",
          text: "Trash",
          request: "/items/trashed",
        },
      ],
      ["Search", { path: "/search", selector: "h1", text: "Search" }],
      [
        "Library",
        {
          path: "/",
          selector: "h1",
          text: "Library",
          request: "/library/home",
        },
      ],
    ];
    for (const flow of ["first", "return"]) {
      for (const [label, target] of pages) {
        record(
          `Page, ${flow}`,
          label,
          await press(page, rail(page, label), target)
        );
        await settle(page);
      }
      const space = page
        .locator(
          `#main-content main a[href^="${collectionUrl}"], section a[href^="${collectionUrl}"]`
        )
        .first();
      record(
        `Page, ${flow}`,
        "Collection",
        await press(page, space, {
          path: collectionUrl,
          selector: `[data-item-card="${library.itemId("short")}"]`,
          request: "/collections/listItems",
        })
      );
      await settle(page);
      await press(page, rail(page, "Library"), {
        path: "/",
        selector: "h1",
        text: "Library",
      });
      await settle(page);
    }
    await page.context().close();
  }
  return measures;
};

const median = (values: number[]) =>
  // oxlint-disable-next-line unicorn/no-array-sort -- Sort a new array for the ES2022 target.
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const round = (value: number) => Math.round(value);

const summarize = (measures: Measure[]) => {
  const groups = new Map<string, Measure[]>();
  for (const measure of measures) {
    const key = [measure.flow, measure.kind, measure.server].join("\t");
    groups.set(key, [...(groups.get(key) ?? []), measure]);
  }
  return [...groups].map(([key, group]) => {
    const [flow, kind, server] = key.split("\t");
    const ready = group.map((entry) => entry.ready);
    const waited = group.flatMap(({ data }) => (data ? [data] : []));
    return {
      flow,
      kind,
      server,
      runs: group.length,
      ready: round(median(ready)),
      range: `${round(Math.min(...ready))}–${round(Math.max(...ready))}`,
      requests: waited.length,
      dataEnd: round(median(waited.map(({ end }) => end))),
      dataTime: round(median(waited.map(({ start, end }) => end - start))),
      scripts: round(median(group.map(({ scripts }) => scripts.count))),
      scriptsEnd: round(median(group.map(({ scripts }) => scripts.end))),
      blocked: round(median(group.map(({ blocked }) => blocked))),
      blockedAfter: round(
        median(group.map(({ blockedAfter }) => blockedAfter))
      ),
    };
  });
};

const { DATABASE_URL: databaseUrl, S3_ENDPOINT: storageUrl } = process.env;
if (
  process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1" ||
  databaseUrl === undefined ||
  storageUrl === undefined
) {
  throw new Error("Configure the disposable test services");
}
const cookie = await ownerCookie();
const [database, storage] = await Promise.all([
  startLatencyProxy(new URL(databaseUrl), latency),
  startLatencyProxy(new URL(storageUrl), latency),
]);
const logs = await mkdtemp(
  nodePath.join(tmpdir(), "useful-parts-performance-")
);
const startServer = async (server: string, port: number) => {
  const origin = `http://127.0.0.1:${port}`;
  const development = server === "development";
  const child = Bun.spawn(
    development
      ? [
          "bun",
          "--bun",
          "vite",
          "dev",
          "--host",
          "127.0.0.1",
          "--port",
          String(port),
          "--strictPort",
        ]
      : ["bun", nodePath.resolve(server, "server/index.mjs")],
    {
      env: {
        ...process.env,
        DATABASE_URL: database.url,
        S3_ENDPOINT: storage.url.replace(/\/$/u, ""),
        BETTER_AUTH_URL: origin,
        HOST: "127.0.0.1",
        PORT: String(port),
        NODE_ENV: development ? "development" : "production",
      },
      stdout: Bun.file(nodePath.join(logs, `${port}.log`)),
      stderr: Bun.file(nodePath.join(logs, `${port}.error.log`)),
    }
  );
  for (let attempt = 0; attempt < 600; attempt += 1) {
    const healthy = await fetch(`${origin}/api/health`).catch(() => null);
    if (healthy?.ok === true) {
      return {
        origin,
        stop: async () => {
          child.kill();
          await child.exited;
        },
      };
    }
    await Bun.sleep(100);
  }
  child.kill();
  throw new Error(`${server} did not start; see ${logs}`);
};

const browser = await chromium.launch();
const measures: Measure[] = [];
const running = new Map<string, Awaited<ReturnType<typeof startServer>>>();
try {
  // Unless the start itself is measured, the first pass warms up each server
  // and is not reported. Servers take turns, so a busy machine slows them all
  // alike.
  for (let run = options.cold ? 1 : 0; run <= Number(options.runs); run += 1) {
    for (const [index, server] of options.server.entries()) {
      const started =
        running.get(server) ?? (await startServer(server, 4390 + index));
      running.set(server, started);
      const result = await measureServer(
        browser,
        nodePath.basename(server),
        started.origin,
        cookie
      );
      if (run > 0) {
        measures.push(...result);
      }
      if (options.cold) {
        await started.stop();
        running.delete(server);
      }
    }
    console.error(`run ${run}/${options.runs}`);
  }
} finally {
  await browser.close();
  await Promise.all(
    [...running.values()].map(async ({ stop }) => {
      await stop();
    })
  );
  database.close();
  storage.close();
  console.error(`logs: ${logs}`);
}
if (options.json !== undefined) {
  await Bun.write(options.json, JSON.stringify({ options, measures }, null, 2));
}
const rows = summarize(measures);
console.log(Object.keys(rows[0] ?? {}).join("\t"));
for (const row of rows) {
  console.log(Object.values(row).join("\t"));
}
process.exit(0);
