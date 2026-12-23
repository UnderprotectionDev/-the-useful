# The Useful Parts

Application foundation for a private personal library. Product behavior is defined in [the PRD](docs/PRD.md), with architecture and implementation conventions in [the tech stack](docs/TECH-STACK.md) and [project structure](structure.md).

## Local development

Use Bun 1.4.5 and Node.js 24 (for development CLI tools). No database, credentials or other services are required for the foundation.

```sh
bun install --frozen-lockfile
bun run hooks
bun run dev
```

Open the URL printed by Vite. The home page opens the private Library after sign-in. The `/status?view=details` page exercises SSR, validated URL state, native Start server functions, and oRPC/Query. The status page is a temporary integration check, not library functionality. `/api/health` is a minimal process health endpoint.

Optional configuration is documented in `.env.example`. Only `VITE_` variables are public build inputs; server configuration is read and validated separately at runtime.

## Verification

```sh
bunx --no-install playwright install --only-shell chromium
bun run verify
```

Without further setup, `verify` skips every test that needs a database, so a passing run says nothing about Library, file or Agent behavior. To cover them, prepare a disposable PostgreSQL database and the in-memory S3-compatible endpoint, set test-only environment values, and add `PRIVATE_ACCESS_TEST_DATABASE=1`. [Private sign-in](#private-sign-in) describes that environment. Bun loads `.env` automatically, so override every database and `S3_*` variable to keep test data away from the real services.

`verify` runs type-aware lint, formatting checks, strict TypeScript, Knip, Bun unit/integration tests, Nitro production build and Playwright against both production and development servers, then builds Storybook and runs its Vitest browser interaction/accessibility and static Playwright regression suites. Use `bun run fix` for lint/format fixes or `bun run format` for formatting alone. The pre-commit hook runs check and typecheck without changing or staging files.

### Design system workshop

Run `bun run storybook` and open http://127.0.0.1:6006. Storybook is the executable workshop for shared primitives and client-only compositions. [Paper remains canonical](docs/design/pages/design-system.md); Foundations MDX reads the live CSS theme, and colocated stories demonstrate real control states with fictional content. The app has no `/design-system` route. Workshop sources and their extra Tailwind utilities are excluded from the app bundle. The locally hosted Google Sans Code variable font is licensed under OFL.

```sh
bun run storybook
bun run test:storybook
bun run build-storybook
bun run test:storybook:browser
```

Storybook requires Node 24 for its development CLI and Chromium for both test layers. The static build is written to the ignored `storybook-static/` directory. App unit/integration and E2E tests retain their existing owners.

## Production

```sh
bun run build
bun run start
```

Nitro emits a standalone Bun server under `.output/`. Set `HOST` and `PORT` as needed. No separate backend is required. The default Start server entry uses the framework's streaming SSR handler.

## Integration notes

- All versioned stack packages needed for this foundation use their documented versions. Unspecified versions are pinned in `package.json` and all resolutions are locked in `bun.lock`. Tiptap and CodeMirror are installed and load when an editor opens or when pointer or keyboard focus reaches a button that opens one.
- The shadcn Base UI button is registry-generated with the project's shared `cn` helper. Use the installed shadcn CLI and `components.json` when adding more components.
- TanStack Start creates the router and QueryClient per request; SSR calls oRPC directly with the active request context. Browser calls use the same typed router through Fetch.
- The status page and RPC procedure are intentionally unauthenticated and contain no user data. The private-access ticket governs the access boundary for product functionality.

## Private sign-in

Configure the server variables in `.env.example` in your local `.env`. Create a Google OAuth web client with the authorized redirect URI `<BETTER_AUTH_URL>/api/auth/callback/google`. Set the verified owner Google email (or pre-pin its Google subject) and a stable local owner ID before signing in. The first verified sign-in persists the Google subject, and subsequent sign-ins use the stored subject. The application permits only that account; public signup and password sign-in are not provided. Use an HTTPS origin for production and a strong, randomly generated auth secret.

Apply the database migration before the first sign-in:

```sh
bun run db:migrate
```

Use this entry point for the shared Content migration (0007), rather than executing its SQL directly: it validates legacy URLs with the canonical application schema on the migration connection before the SQL cutover. Stop the previous application writer during the migration.

Stop the application before migration 0027 as well. It builds the stored search documents and their indexes, and blocks writes while it runs. A disposable local copy with 25,000 Items took 43 seconds; a remote database can take longer.

Without configuration the application does not grant Library access. Health and the temporary foundation status endpoint remain public and contain no Library data.

Original files are stored in a private Cloudflare R2 bucket in every environment. Uploads are never staged or stored on the application server’s local filesystem, and R2 errors never fall back to local storage. Use separate buckets for development and production. Create the bucket without public access, create an R2 API token with Object Read & Write scoped to that bucket, and set the `S3_*` variables in `.env.example`. Asset metadata is stored in PostgreSQL; original bytes are streamed by the authenticated application, never served from a public bucket URL.

For the real PostgreSQL integration test, create a disposable empty database and start the in-memory S3-compatible test endpoint with `bun tests/e2e/fixtures/s3-stub.ts`, pointing `S3_ENDPOINT` at it (default `http://127.0.0.1:9100`) with any test-only bucket and key values. Never point verification at the real R2 bucket. Set the private auth environment variables to test-only values (the Google client is not contacted by this test) and `PRIVATE_ACCESS_TEST_DATABASE=1`, then run:

```sh
bun test tests/integration/private-access.database.test.ts
```

This uses Better Auth's test-only fixture to create two independent sessions, checks Library identity, private file byte integrity and logout. It also verifies Collection hierarchy changes, including concurrent moves. It does not verify the actual Google callback.

To include the authenticated Collection browser flow in verification, use the same disposable database, a freshly started test storage endpoint and test-only environment with `PRIVATE_ACCESS_TEST_DATABASE=1`, and run `bun run verify` instead of the standalone integration test. The integration suite prepares an owner fixture; Playwright obtains independent test sessions without connecting to Google. Start with a fresh disposable database for each full verification run.

Collection names are trimmed and Unicode-normalized (NFC), then compared case-sensitively within the same parent, including the Library root. Spaces are root Collections, not a separate record type.

### Measuring the Item page

`bun run measure` clicks through the built application in Chromium and reports the time from a click until the next screen is painted and usable: opening an Item, Edit, and the main pages. It runs against the disposable database and storage endpoint above, through a proxy that delays both by 50 ms per round trip, about what a hosted database costs. The first run adds a small Library with one Item each of short text, long text, code, images and files. Use a database of its own; the Items stay in it.

```sh
bun run build && bun run measure
bun run measure --server path/to/older/.output --server .output   # alternates two builds
bun run measure --server development --cold --runs 1              # a server that just started
```

`ready` is the median wait in milliseconds. `dataEnd` and `scriptsEnd` say when its request and its code arrived; `blocked` and `blockedAfter` are main-thread work before that moment and in the second after it. `--only` selects `dialog`, `page`, `edit`, `refresh` or `pages`; `--latency 0` removes the network, and `--json` keeps every sample.

### CI quality checks

Pull requests and pushes to `main` run these workflows. `bun run verify` remains the local entry point. The [CI research notes](docs/research/ci-workflows.md) cover tool behavior, upstream documentation and workflow boundaries.

| Workflow | Checks |
| --- | --- |
| CI | One job runs Oxlint, formatting, TypeScript and Knip. A second builds the application once, checks the generated route tree and gzip JS/CSS budget, runs production and development Playwright tests (including the sign-in ARIA snapshot), runs the Storybook browser suites, and checks the working tree. Separate jobs run unit tests in random order and check local documentation links. The first job also checks the lockfile for duplicates. |
| React Doctor | Reports new findings on pull requests and scans the full project on pushes. Locally, Oxlint supplies React Doctor warnings. CI also runs the shadcn, Landmines and project-specific rules in the main lint job. |
| Bun Coverage | Runs the Bun suite including fast-check properties, writes text and LCOV coverage, and publishes the LCOV artifact. |
| Bun Audit | Checks production dependencies for high and critical advisories. |
| Fallow | Reports duplicate source blocks in the job summary. |
| Migrations | Checks Drizzle history, regenerates migrations to detect schema drift, and runs Squawk on SQL migrations changed by the pull request. |
| PostgreSQL Integration | Runs the integration suite and, in a second job, the complete Playwright suite against a disposable PostgreSQL 18.7 service and the in-memory S3-compatible endpoint. The second job fails if any test is skipped. |
| Workflow Lint | Runs actionlint and zizmor with its online checks when a PR changes workflows, local actions or their lint configuration. Every push to main runs both checks. |

CodeQL runs weekly and on manual dispatch. Each PR workflow has its own concurrency group. Jobs that install project dependencies share a setup action that pins Node and Bun and caches downloaded packages by lockfile and runner platform. Its checkout-relative reference is intentional for compatibility with actionlint 1.7.12. The zizmor exception covers only that reference style.

The total compressed client asset budget includes all emitted JS and CSS, not only the initial route. It grew from 210 KiB to 220 KiB with Collection guidance and the documented Pacer autosave runtime, then to 250 KiB when every shadcn registry component was installed: Tailwind generates CSS for all of them, used or not. That build measured approximately 242.6 KiB. Quick capture activates the documented Dropzone, Dialog, Checkbox and Toast components; its build measured approximately 291 KiB, with a 300 KiB budget. Item detail activates the shared lazy-loaded Shiki core, selected language grammars and high-contrast themes, and lazy-loaded image inspection (Lightbox + Zoom), taking total emitted assets to approximately 501 KiB (520 KiB budget); the highlighting runtime is loaded only for code and the lightbox only when opened. The gate remains active for future bundle regressions.

The shared Tiptap editor is loaded only when capture opens; its editing runtime, Suggestion, FileHandler, React node views, ProseMirror highlighting and the compact icon toolbar with tooltips and inline-link popover increase the measured total emitted gzip JS/CSS to approximately 676 KiB (680 KiB budget). Rich formatting extends this with Tiptap text-style, alignment and highlight, typography and color controls, zoom and table operations; the measured total is approximately 682 KiB and the total asset budget is 700 KiB; Detail continues to use the static renderer without loading the editor.

Collection deletion adds an impact preview and confirmation using the existing AlertDialog and Query runtime; the measured total emitted gzip JS/CSS is approximately 701.5 KiB (702 KiB budget).

The Collection and Item Detail layout refinement reuses the Library toolbar, the existing Item/Empty controls, and an always-visible Membership panel. The measured total remains approximately 704 KiB; the gzip budget is 705 KiB.

Typed Item Relationships activate the installed shadcn Base UI Combobox for searchable, keyboard-accessible target selection. The measured total emitted gzip JS/CSS is approximately 726 KiB; the budget is 728 KiB.

Item editing activates the lazy CodeMirror 6 source-file editor, the shared autosave runtime and the shared Content editor on existing Items. CodeMirror loads only when opening the independent source-file editor. Together with the Archive and Trash lifecycle views and confirmation dialogs, the measured total emitted gzip JS/CSS is approximately 845.6 KiB; the budget is 852 KiB.

Ticket 30 adds the first Search route, scope and state filters, and paginated Collection/Item results using existing primitives. The client build measured 875,059 gzip bytes (approximately 854.5 KiB); the total gate is 856 KiB.

Ticket 32 adds a paginated All Items route, keyboard route-focus management and a contextual New Item destination hint using existing primitives. After reusing the registry Pagination composition, the client build measured 879,048 gzip bytes (approximately 858.4 KiB); the total gate is 860 KiB.

Ticket 33 activates the installed shadcn Command (cmdk and Base UI Dialog), the documented TanStack Hotkeys shortcut and Pacer debounce. It shares Search, Item detail, Capture and the lazy image inspector; the client build measured 912,859 gzip bytes (approximately 891.5 KiB). The follow-up keeps download actions focusable while disabled and makes the existing multiple-file picker explicit; the measured total is 913,013 gzip bytes. The total asset budget remains 892 KiB.

Ticket 34 adds the Agent connections screen, including independent permissions and a one-time setup dialog, with the existing shadcn Dialog, Checkbox, Form and Query primitives. The MCP SDK and Better Auth API key plugin are server-only. The client build measured 925,923 gzip bytes (approximately 904.2 KiB); the total asset budget is 905 KiB (926,720 bytes).

Ticket 44 reuses the Item summary row and Maturity action for Unreviewed agent items and activates the installed shadcn Dropdown Menu for Account navigation. The client build measured 940,877 gzip bytes, up 14,267 bytes from its baseline. The total asset budget is 919 KiB (941,056 bytes).

Ticket 45 shows the Agent usage guide in the existing shadcn Dialog and shares its text with MCP initialization. The client build measured 943,284 gzip bytes. The total asset budget is 922 KiB (944,128 bytes).

Spec 25 loads the ZIP reader on demand for import, reuses the shared file preview and download controls, and writes packages on the server. The client build measured 998,550 gzip bytes. The total asset budget is 976 KiB (999,424 bytes).

Spec 28 adds Region comment drawing and editing to stored images and reuses the existing image inspector to show regions during zoom. The client build for those changes measured 1,003,061 gzip bytes.

The Paper Account screens share the existing sign-in route and load their illustrations as static WebP assets. The client build for those changes measured 1,003,406 gzip bytes of JS and CSS.

With both changes, the client build measured 1,007,499 gzip bytes of JS and CSS.

Spec 29 adds the shared template form to Item Detail and Command Palette. The template branch measured 1,004,887 gzip bytes before merging the Paper Account screens.

With the Paper Account screens and the template form, the client build measured 1,009,077 gzip bytes of JS and CSS. The total JS/CSS budget is 986 KiB (1,009,664 bytes).

Ticket 54 adds Settings and the Library export action. ZIP generation and Markdown rendering run on the server. The client build measured 1,011,591 gzip bytes of JS and CSS. The total budget is 989 KiB (1,012,736 bytes).

Ticket 55 adds the Collection package dialog with its Include archived Switch. Folder planning, Markdown and ZIP streaming run on the server. The client build measured 1,014,803 gzip bytes of JS and CSS. The total budget is 992 KiB (1,015,808 bytes). Sharing the package URL params with the server changed the client chunk split; the build measured 1,016,054 bytes, and the budget is 993 KiB (1,016,832 bytes).

The Paper 08 Archive and Trash screens, including deletion impact, Item submenus, and the temporary All Items row, measured 1,353,948 gzip bytes of JS and CSS. The total budget is 1,323 KiB (1,354,752 bytes).

Paper 09 Search adds the full-page Search workspace with a Base UI query suggestion popup, UI SDK Collection trees, and Item and Collection result previews. The client build measured 1,382,867 gzip bytes of JS and CSS. The total budget is 1,352 KiB (1,384,448 bytes).

Paper 17 Shared Dialogs & States adds in-place All Items search with its loading, empty and error states, the Restore and permanent delete dialogs, the file card with inline download status, the opening lines of row thumbnails, the page preview of a pasted link and the icons Paper draws differently from Lucide.

Capture, the edit form, Command Palette search and pending states now load on demand, so the first visit is budgeted on its own. The client build measured 1,529,941 gzip bytes of JS and CSS in total (budget 1,495 KiB, 1,530,880 bytes), 255,467 for `/login` (budget 256 KiB) and 492,914 for `/` (budget 484 KiB).
