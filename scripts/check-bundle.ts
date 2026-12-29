import { gzipSync } from "node:zlib";

import { z } from "zod";

const directory = ".output/public";
const assets = [...new Bun.Glob("**/*.{js,css}").scanSync(directory)];
if (
  !assets.some((name) => name.endsWith(".js")) ||
  !assets.some((name) => name.endsWith(".css"))
) {
  throw new Error("Build the client before measuring its JS and CSS.");
}
const sizes = new Map<string, number>(
  await Promise.all(
    assets.map(
      async (name) =>
        [
          `/${name}`,
          gzipSync(await Bun.file(`${directory}/${name}`).bytes()).byteLength,
        ] as const
    )
  )
);
const total = [...sizes.values()].reduce((sum, size) => sum + size, 0);
// Includes Item detail and the shared lazy-loaded Shiki core, languages and syntax themes, plus lazy image inspection (Lightbox + Zoom) and the lazy shared Tiptap editor.
// Includes the lazy CodeMirror source-file editor, Item edit autosave and Archive/Trash lifecycle views.
// Includes the paginated All Items view and shared route focus/capture destination.
// Includes Command Palette, cmdk and the documented TanStack Hotkeys runtime.
// Includes the Agent connections screen and one-time setup dialog.
// Includes the Unreviewed agent items view and the shadcn Account dropdown.
// Includes the Agent usage guide shared by connection setup and MCP.
// Includes the lazy zip.js reader and folder or ZIP capture preview.
// Includes editing original image regions and displaying them in the zoom viewer.
// Includes ui-sdk's global cascade layer and its pre-hydration styles.
// Includes the three Paper Account variants and their shared sign-in controls.
// Includes Collections sheets and the UI SDK destination tree keyboard and focus runtime.
// Includes Collection tabs, pins, and the lazy Tiptap guidance editor.
// Includes the Collection breadcrumb tree, Item modal, multi-select and dnd-kit drag to move.
// Includes Item pins, the shared Item modal for Search and Inbox, and the Item page pager.
// Includes the shared template form in Item Detail and Command Palette.
// Includes Settings and the shared original-download client helper.
// Includes the Collection package dialog and its Switch.
// Includes the Collection package params module shared with the server.
// Combines the Collections shell work with main's templates, Settings and Collection package.
// Includes the 03 Library & Browse screens: date-grouped All Items, folder
// Collections, the two-pane Inbox with UI SDK Listbox and its route-split states.
// Includes the 04 Capture workspace modal: destination neighbours and tree
// pickers, Optional properties, Source tabs, the duplicate decision and the
// two-tier editor toolbar.
// Includes the 05 Item Detail screens: the Inspector tabs, the full-screen
// image viewer with region comments, and the in-place edit workspace, plus
// the per-language CodeMirror parsers, each loaded only for its file type.
// Includes the 07 Item Assessment screens: the Stance popover, the Maturity
// tooltip, the Validity menu and the Verify dialog's shadcn Calendar
// (react-day-picker) for the checked date.
// Includes Paper 08 Archive and Trash, with deletion impact, Item submenus,
// and the temporary All Items row derived from the Undo toast.
// Includes Paper 09 Search, with contextual suggestions and result previews.
// Includes the Paper Command Palette split view, scoped filters and previews.
// Includes the UI SDK selection, keyboard moves and resize handles for Paper 11.
// Includes Paper 12 file navigation and the lazy TanStack Markdown renderer.
// Includes Paper 13 inline answers, the filled preview and template editor controls,
// and the Paper 14 connection table, setup dialogs, Agent usage guide page
// and Agent file previews.
// Includes the Paper 15 review workbench: the Inbox list and preview shared
// with Unreviewed agent items, whose pane shows the Agent's files.
// Splitting capture, the palette and pending states out of the first visit adds
// chunks, and smaller files compress slightly worse in total.
// Includes server-paged Inbox, Archive, Trash, Unreviewed agent items and
// Add Relationship lists.
// Includes the Paper 16 Library export summary and the Collection package
// browser: its UI SDK folder tree, file and static markup previews, and covers.
// Includes the Paper 00.1 page switcher for open, pinned and closed pages.
// Includes the Paper 17 shared states: All Items search with its loading, empty
// and error states, the Trash dialogs, the file card without a preview, the
// opening lines of row thumbnails and the page preview of a pasted link.
// Includes the shared Item actions menu on every Item list, kept New Item drafts
// and removal with Undo for Tags, Relationships, Region comments and Memberships.
// Includes saving before a page is left, the question when that fails, and
// keeping the focus on the page when its control is removed.
// Includes reading a whole Item in the Inbox, the review pane and the Item
// dialog, and drawing Region comments on a phone.
// Includes one Collection picker tree with keyboard choice, copying and Related
// Items in the Item dialog, tab titles and the not-found pages.
// Includes successor notices and the on-demand Deprecated confirmation.
// Includes the template variable form and the Capture draft for inherited Content.
const limit = 1534 * 1024;
process.stdout.write(
  `Client JS + CSS: ${total} gzip bytes (budget ${limit})\n`
);
if (total > limit) {
  throw new Error("Client bundle exceeds the gzip budget.");
}

// The JS and CSS a first visit requests before any interaction, from the
// manifest that Start uses for each route's stylesheet and preload links.
const [manifestFile] = [
  ...new Bun.Glob("_tanstack-start-manifest_v-*.mjs").scanSync(
    ".output/server"
  ),
];
if (manifestFile === undefined) {
  throw new Error("The Start manifest is missing from the server build.");
}
const manifestModule = z.object({
  tsrStartManifest: z.function({
    input: [],
    output: z.object({
      routes: z.record(
        z.string(),
        z.object({
          css: z.string().array().default([]),
          preloads: z.string().array().default([]),
        })
      ),
    }),
  }),
});
const { routes } = manifestModule
  .parse(await import(`../.output/server/${manifestFile}`))
  .tsrStartManifest();
// Login carries only the framework, validation and sign-in code. Library adds
// the owner shell with its page switcher, Paper icons, offline page error, tab
// titles and the cue for dragged files. Editors, capture and the Command Palette
// load on demand.
const firstVisits = [
  { path: "/login", chain: ["__root__", "/login"], limit: 256 * 1024 },
  { path: "/", chain: ["__root__", "/_owner", "/_owner/"], limit: 487 * 1024 },
];
for (const { path, chain, limit: visitLimit } of firstVisits) {
  const files = new Set(
    chain.flatMap((id) => {
      const route = routes[id];
      if (route === undefined) {
        throw new Error(`Route ${id} is missing from the Start manifest.`);
      }
      return [...route.css, ...route.preloads];
    })
  );
  let size = 0;
  for (const file of files) {
    const fileSize = sizes.get(file);
    if (fileSize === undefined) {
      throw new Error(`${file} is missing from the client build.`);
    }
    size += fileSize;
  }
  process.stdout.write(
    `First visit ${path}: ${files.size} files, ${size} gzip bytes (budget ${visitLimit})\n`
  );
  if (size > visitLimit) {
    throw new Error(`First visit to ${path} exceeds the gzip budget.`);
  }
}
