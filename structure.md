# The Useful Parts — Proje yapısı

[PRD](docs/PRD.md) · [Tech Stack](docs/TECH-STACK.md)

Tek paketli, feature-based modüler monolit için hedef yapı. Dosya ve klasörler ilgili özellik geliştirilirken oluşturulur; boş şablon klasörler oluşturulmaz.

```text
.
├── .storybook/
│   ├── foundations/
│   ├── patterns/
│   ├── main.ts
│   ├── preview.tsx
│   └── vite.config.ts
├── .github/
│   ├── actions/
│   ├── workflows/
│   └── dependabot.yml
├── .githooks/
│   └── pre-commit
├── docs/
│   ├── PRD.md
│   └── TECH-STACK.md
├── drizzle/
├── public/
├── src/
│   ├── components/
│   │   ├── layout/
│   │   └── ui/
│   ├── db/
│   │   ├── schema/
│   │   └── client.server.ts
│   ├── features/
│   │   ├── agent-access/
│   │   │   ├── hooks/
│   │   │   ├── server/
│   │   │   ├── ui/
│   │   │   │   ├── components/
│   │   │   │   ├── forms/
│   │   │   │   └── views/
│   │   │   ├── procedures.server.ts
│   │   │   ├── public.ts
│   │   │   ├── public.server.ts
│   │   │   ├── schemas.ts
│   │   │   └── usage-guide.ts
│   │   ├── assets/
│   │   │   ├── server/
│   │   │   ├── public.ts
│   │   │   ├── public.server.ts
│   │   │   └── schemas.ts
│   │   ├── auth/
│   │   │   └── ui/
│   │   │       ├── components/
│   │   │       └── views/
│   │   ├── collections/
│   │   │   ├── hooks/
│   │   │   ├── server/
│   │   │   ├── ui/
│   │   │   │   ├── components/
│   │   │   │   ├── forms/
│   │   │   │   └── views/
│   │   │   ├── params.ts
│   │   │   ├── procedures.server.ts
│   │   │   ├── public.ts
│   │   │   ├── public.server.ts
│   │   │   └── schemas.ts
│   │   ├── export/
│   │   │   ├── hooks/
│   │   │   ├── server/
│   │   │   ├── ui/
│   │   │   │   └── components/
│   │   │   ├── package-files.ts
│   │   │   ├── package-names.ts
│   │   │   ├── package-tree.ts
│   │   │   ├── static-markup.ts
│   │   │   ├── params.ts
│   │   │   ├── procedures.server.ts
│   │   │   ├── public.ts
│   │   │   └── public.server.ts
│   │   ├── foundation/
│   │   │   ├── server/
│   │   │   ├── ui/
│   │   │   │   └── views/
│   │   │   ├── public.server.ts
│   │   │   └── schemas.ts
│   │   ├── inbox/
│   │   │   ├── ui/
│   │   │   │   ├── components/
│   │   │   │   └── views/
│   │   │   └── params.ts
│   │   ├── items/
│   │   │   ├── content/
│   │   │   ├── hooks/
│   │   │   ├── server/
│   │   │   ├── ui/
│   │   │   │   ├── components/
│   │   │   │   │   ├── content/
│   │   │   │   │   └── editor/
│   │   │   │   ├── forms/
│   │   │   │   └── views/
│   │   │   ├── params.ts
│   │   │   ├── public.ts
│   │   │   ├── public.server.ts
│   │   │   └── schemas.ts
│   │   ├── library/
│   │   │   ├── server/
│   │   │   ├── ui/
│   │   │   │   ├── components/
│   │   │   │   └── views/
│   │   │   ├── params.ts
│   │   │   ├── public.ts
│   │   │   ├── public.server.ts
│   │   │   └── queries.ts
│   │   ├── search/
│   │   │   ├── server/
│   │   │   ├── ui/
│   │   │   │   ├── components/
│   │   │   │   └── views/
│   │   │   ├── params.ts
│   │   │   ├── procedures.server.ts
│   │   │   ├── public.ts
│   │   │   ├── query-options.ts
│   │   │   └── schemas.ts
│   │   ├── settings/
│   │   │   └── ui/
│   │   │       ├── components/
│   │   │       └── views/
│   │   └── trash/
│   │       ├── ui/
│   │       │   ├── components/
│   │       │   └── views/
│   │       └── params.ts
│   ├── hooks/
│   ├── lib/
│   │   ├── auth/
│   │   │   ├── auth.server.ts
│   │   │   └── client.ts
│   │   ├── download.client.ts
│   │   ├── download.ts
│   │   ├── input-text.ts
│   │   ├── preloadable.tsx
│   │   └── orpc/
│   │       ├── client.ts
│   │       ├── query.ts
│   │       └── use-invalidate-library.ts
│   ├── routes/
│   │   ├── _owner/
│   │   │   ├── agent-access.guide.tsx
│   │   │   ├── agent-access.index.tsx
│   │   │   ├── agent-access.tsx
│   │   │   ├── all-items.tsx
│   │   │   ├── archive.tsx
│   │   │   ├── collections.$collectionId.tsx
│   │   │   ├── inbox.tsx
│   │   │   ├── index.tsx
│   │   │   ├── items.$itemId.tsx
│   │   │   ├── route.tsx
│   │   │   ├── search.tsx
│   │   │   ├── settings.tsx
│   │   │   ├── trash.tsx
│   │   │   ├── trash_.$itemId.tsx
│   │   │   └── unreviewed-agent-items.tsx
│   │   ├── api/
│   │   │   ├── agent.items.$itemId.assets.$assetId.ts
│   │   │   ├── agent.uploads.ts
│   │   │   ├── assets.$assetId.ts
│   │   │   ├── auth.$.ts
│   │   │   ├── collections.$collectionId.package.ts
│   │   │   ├── export.ts
│   │   │   ├── health.ts
│   │   │   ├── items.$itemId.package.ts
│   │   │   ├── mcp.ts
│   │   │   └── rpc.$.ts
│   │   ├── __root.tsx
│   │   ├── login.tsx
│   │   └── status.tsx
│   ├── server/
│   │   ├── access/
│   │   ├── http/
│   │   ├── mcp/
│   │   ├── orpc/
│   │   │   └── router.server.ts
│   │   ├── storage/
│   │   │   └── storage.server.ts
│   │   └── logger.server.ts
│   ├── env.server.ts
│   ├── router.tsx
│   ├── routeTree.gen.ts
│   ├── server.ts
│   ├── start.ts
│   ├── styles.css
│   └── theme.css
├── scripts/
│   ├── oxlint/
│   ├── check-bundle.ts
│   ├── check-report.ts
│   └── migrate.ts
├── tests/
│   ├── e2e/
│   ├── integration/
│   ├── performance/
│   └── storybook/
├── .env.example
├── .gitignore
├── AGENTS.md
├── bun.lock
├── bunfig.toml
├── components.json
├── drizzle.config.ts
├── knip.json
├── oxfmt.config.ts
├── oxlint.config.ts
├── package.json
├── playwright.config.ts
├── playwright.storybook.config.ts
├── structure.md
├── tsconfig.json
├── vitest.storybook.config.ts
└── vite.config.ts
```

## Sorumluluklar

- `features/*/server/`: feature'ın domain işlemleri ve oRPC procedure'ları; ince transport girişleri için ortak callable işlemler.
- `public.ts` ve `public.server.ts`: yalnız başka feature veya ortak transport tarafından kullanılan açık arayüzler; client/server export'ları karıştırılmaz, ihtiyaç olmayan feature'a eklenmez. `procedures.server.ts`: feature'ın oRPC procedure'larını yalnız ortak transport'a açar; `public.server.ts` diğer feature'lar tarafından import edilirken procedure'ları da export etmek feature döngüsü oluşturuyorsa kullanılır. `schemas.ts` ve `params.ts` ortamdan bağımsızdır.
- `items/content/`: Tiptap node/schema, ortak serialization ve içerik/renklendirme mantığı. `items/ui/components/content/` salt okunur Tiptap/TanStack Markdown görünümü; `editor/` Tiptap ve CodeMirror düzenleme yüzeyleri.
- `items` kayıt, kaynak, etiket, ilişki ve durum işlemlerini; `collections` hiyerarşi (Space'ler dahil, [ADR-0001](docs/adr/0001-space-kok-koleksiyondur.md)) ve üyelikleri; `assets` ortak upload, dosya doğrulama ve görsel işleme işlemlerini yönetir. Inbox, Archive, Trash ve Unreviewed listelerinin sorguları `items/server/` altındadır; bu ekranlar, Library ve Settings ilgili feature arayüzlerini kullanır, ortak kayıt mantığı kopyalanmaz.
- `lib/auth/`: Better Auth yapılandırması ve web client; `lib/orpc/`: isomorphic RPC client ve Query yardımcıları; `lib/download*.ts`: feature'dan bağımsız tarayıcı dosya indirme yardımcısı. `server/access/`: owner/ajan erişim politikası. `server/mcp/` ve `server/orpc/`: transport kompozisyonu; feature'lar bu kompozisyon katmanına bağımlı olmaz.
- `server/http/`: merkezi dış HTTP erişim politikası ve HTML sıkıştırması. `server/storage/`: private Cloudflare R2 (S3-compatible) object storage. `start.ts`: global request middleware; Pino/ALS context. `server.ts`: Start sunucu girişi; HTML yanıtını sıkıştırır. `__root.tsx`: ortak uygulama shell ve CSS; `router.tsx`: SSR QueryClient entegrasyonu. Route'lar domain mantığı içermez.
- `components/ui/` shadcn/Base UI primitive'leri, feature bağımlılığı yoktur. Shared layout feature internallerini import etmez. `@/` alias ve Oxlint sınır kuralları kullanılır.
- Shared primitive story'leri ilgili bileşenin yanında `src/components/ui/*.stories.tsx`; live token MDX ve örnekleri `.storybook/foundations/`. Feature story gerekirse feature-local; workshop app import graph ve Tailwind scan dışında.
- Storybook Vitest browser play/a11y kontrolü; static build Playwright, axe ve local screenshot baselines `tests/storybook/`.
- Unit testler ilgili modülün yanında `*.test.ts(x)`; ortak PostgreSQL, MCP ve storage entegrasyonları `tests/integration/`, kullanıcı akışları `tests/e2e/`. `public/` sadece uygulama statik dosyaları içindir; kullanıcı medyası ve gerçek `.env` dosyaları Git dışında tutulur.

## Gerektiğinde eklenecekler

```text
Dockerfile
compose.yaml
```

Docker dosyaları production dağıtımı hazırlanırken eklenir.
