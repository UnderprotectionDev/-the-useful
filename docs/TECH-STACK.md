# The Useful Parts — Tech Stack

MVP teknoloji seçimleri. Belirtilen sürümler 26.11.2026 tarihinde doğrulanan başlangıç kombinasyonudur; kurulumda uyumluluk kontrol edilip lockfile sabitlenir.

[PRD](PRD.md) · [Proje yapısı](../structure.md)

## Mimari

- Tek paketli, feature-based modüler monolit; TanStack Start içinde Web RPC, MCP ve dosya API'leri. Ortak domain servisleri, DB ve storage adaptörleri; ayrı backend yok.
- `src/features/` altında feature-local `server/`, `hooks/`, `ui/`; route'lar giriş ve kompozisyon katmanı.
- Feature'lar arası erişim `schemas.ts`, `params.ts` ve gerektiğinde `public.ts` / `public.server.ts` üzerinden. Shared UI feature'lara bağımlı olmaz.
- Tek kullanıcıya özel, lokal/VPS ortamlarına taşınabilir.

## Runtime ve veri akışı

| Katman | Teknoloji |
| --- | --- |
| Runtime / paket yöneticisi | Bun 1.4.5 |
| Dil | TypeScript 7.0.2, React 19.3.1, React DOM, uyumlu `@types/bun` ve React tipleri |
| Framework | `@tanstack/react-start` 1.169.7 + `@tanstack/react-router` 1.170.46 |
| Build | Vite 8.3.8 + `@vitejs/plugin-react` 6.3.0 + Start Vite plugin |
| React Compiler | `babel-plugin-react-compiler` 1.0.0, `@rolldown/plugin-babel` 0.3.1, `@babel/core` 8.1.3; `reactCompilerPreset()` |
| Production server | Nitro v3 (3.0.261103-rc), `bun` preset |
| Web RPC | oRPC 2.0.0-beta.53: `@orpc/server`, `@orpc/client`, `@orpc/tanstack-query` |
| Server state | `@tanstack/react-query` 5.108.4 + `@tanstack/react-router-ssr-query` 1.167.3 |
| Form / validation | `@tanstack/react-form` 1.33.5 + Zod 4.6.7 |
| Environment | `@t3-oss/env-core` + Bun native env |
| Autosave / debounce | `@tanstack/react-pacer` 0.24.1 |
| Klavye kısayolları | `@tanstack/react-hotkeys` 0.27.4 |
| Tarih / kimlik | UTC / `timestamptz`, `Intl`, PostgreSQL `uuid`; gerekirse Bun UUIDv7 |

- TypeScript strict, `moduleResolution: Bundler`, `skipLibCheck: true`, `baseUrl` yok; Vite `resolve.tsconfigPaths: true`, `optimizeDeps.exclude: ['bun']`, `ssr.external: ['bun']`. Global CSS root route'ta side-effect import.
- Kaydedilecek form alanlarının taslak değerlerini, alan hatalarını ve gönderim yaşam döngüsünü TanStack Form yönetir. Şema doğrulamasında Zod kullanılır.
- UI bileşeninin yerleşik davranışı gereksinimi karşılıyorsa bileşenin kendi API’sini kullan. Davranışı başka bir kaynak yönetiyorsa bileşeni doğrudan o kaynağa bağla. Mevcut veriden hesaplanabilen görünüm değerlerini okurken türet.
- URL ile paylaşılabilen arama ve filtreler Router'a, sunucudan okunan veri ve önbelleği Query'ye, yalnızca ekrana özgü, bağımsız ve zaman içinde değişen geçici durum React’e aittir. Her SSR isteğine ayrı QueryClient oluşturulur. Ayrı global store yoktur.
- Web arayüzünden domain verisi okuma ve yazma işlemleri feature'ın oRPC procedure'ından geçer. İstemci doğrudan çağrılar için `rpc`, Query entegrasyonu için `rpcQuery` kullanır. Start server function, çalışma zamanı sürümünü okumak gibi framework'e özgü çağrılar içindir. Better Auth, MCP, health, dosya aktarımı ve export kendi protokol girişlerini kullanır.
- oRPC Fetch handler Start server route içinde; `RPCLink` için `origin` + göreli `url`; SSR'da isomorphic/direct router client ve istek context'i.
- Yeni kayıtta açık kaydetme; mevcut kayıtta sıralı ve çakışma kontrollü autosave. Otomatik kaydedilen form alanlarında da taslak değerler ve alan hataları Form’da kalır. Pacer yazmaları sıralar. Pacer async queue `concurrency: 1`, effect kurulumunda `start()`, Query mutation/invalidation. Env'de server/client ayrımı.

## UI ve editör

| Katman | Teknoloji |
| --- | --- |
| Tasarım sistemi | Tailwind CSS 4.3.5 + `@tailwindcss/vite`, shadcn/ui 4.23.1 (`base-nova`), `@base-ui/react` 1.9.0, `cn`, `class-variance-authority`; registry bileşenlerinin bağımlılıkları: `@shadcn/react` 0.3.1, `react-day-picker` 10.0.2 + `date-fns` 4.4.0 (Calendar), `embla-carousel-react` 8.6.0 (Carousel), `input-otp` 1.5.0, `recharts` 3.8.0 (Chart) |
| Tema / ikon / bildirim | Paper Foundations token'ları ve Tailwind v4 CSS değişkenleri; self-hosted Google Sans Code 7.001 (OFL, MONO + wght variable eksenleri); `lucide-react`; shadcn Base UI Toast (action/undo, promise) |
| Arayüz dili | İngilizce; native `Intl` ve tutarlı SSR/client locale/timezone. Çok dilli içerik ve arama; i18n runtime yok |
| İçerik editörü | Tiptap 3.35.0: `@tiptap/react`, `@tiptap/core`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-table` (TableKit), `@tiptap/extension-list` (TaskList/TaskItem), `@tiptap/extension-code-block`, özel asset node'ları; `@tiptap/extension-text-style`, `@tiptap/extension-text-align`, `@tiptap/extension-highlight` 3.35.0 (rich typography, renk, hizalama) |
| Blok ekleme | `@tiptap/suggestion` 3.35.0 ile slash menü + toolbar; `@tiptap/extensions` 3.35.0 (Placeholder) |
| Syntax highlighting | Shiki 4.6.0 (`shiki/core`, seçili `@shikijs/langs` / `@shikijs/themes`) + `prosemirror-highlight` 0.16.0 |
| Kaynak dosyası editörü | CodeMirror 6: `@codemirror/state` 6.7.6, `view` 6.44.2, `commands` 6.11.2, `language` 6.13.1, `search` 6.7.3; gerektiğinde dil paketleri; dosya bazlı sekmeler ve undo/redo |
| Salt okunur içerik | `@tiptap/static-renderer` (React/Markdown + özel node mapping) |
| Markdown import/export | `@tiptap/markdown` (beta) |
| Ham Markdown önizlemesi | `@tanstack/markdown` 1.2.1, React renderer, `autolinksExtension()`, gerekirse `calloutsExtension()`; ortak Shiki, ham HTML kapalı, tam CommonMark uyumu varsayılmaz |
| Galeri / liste | CSS Grid + React + Query sayfalama; gerekirse TanStack Virtual |
| Görsel inceleme | Thumbnail, native `<img>`, fit-width; `yet-another-react-lightbox` 3.33.1 + Zoom, gerekirse Inline/Fullscreen |
| Drag & drop | `@dnd-kit/react` + `@dnd-kit/helpers` 0.5.3 |
| Collection navigasyonu | TanStack Router `Link` + shadcn Card ve semantik liste; Space kartları, Collection bağlantıları ve gezilebilir breadcrumb, [Shared Shell](design/pages/00-shared-shell.md) tasarımına göre |
| Daraltılabilir Collection hiyerarşisi / sürükle-bırak | Daraltılabilir navigasyon ağacı gerektiğinde shadcn Sidebar + Collapsible; Collection taşıma eylemi sürükle-bırak gerektirdiğinde DnD Kit |
| Dosya drop/paste | `react-dropzone` + `@tiptap/extension-file-handler` 3.35.0; ortak upload akışı |
| Command Palette | shadcn Base Command (`cmdk` + Base UI Dialog), `Mod+K`, Pacer + Query/oRPC |
| Resizable layout | `react-resizable-panels` + shadcn Resizable |

- All Items sayfalamasında navigasyon yapısı shadcn Pagination bileşenlerinden, URL ve sayfa geçişleri TanStack Router'dan, sonuç ve önbellek Query'den gelir.

- Tiptap Content v1: `{ version: 1, doc: { type: "doc", content: [...] } }`. Ortak `items/content/` Tiptap extension listesi, strict Zod node/mark/attribute sözleşmesi ve ProseMirror `nodeFromJSON().check()` doğrulamasını içerir. Paragraf/heading (1–6), bold/italic/underline/strike/inline code, textStyle ve highlight, textAlign, hard break, horizontal rule, blockquote, bullet/ordered/task list ve TableKit desteklenir. `textStyle` yalnız ortak preset font, boyut ve renkleri; highlight yalnız tanımlı paleti kabul eder. Paragraph/heading textAlign opsiyoneldir; eski v1 dokümanları geçerlidir. HTML paste bilinmeyen tipografi değerlerini güvenli varsayılana indirger, düz metin değişmez. Markdown taşınabilir olmayan font/size/color/underline/alignment sunumunu atlar, highlight ve divider temsil edilir; kanonik Content biçimi korunur. CodeBlock `language`, `filename`, `usage` (opsiyonel/null) taşır; eski metin tek paragraph/text, kod tek codeBlock/text node'una çevrilir, CRLF ve whitespace değiştirilmez. `linkBlock.attrs.url` açık Source adayı; `link.attrs.href` inline mark ve tek başına Source değildir. `image`/`file` atom node'ları: `assetId` (kalıcı UUID), `filename`, `mediaType`, `size`, opsiyonel `relativePath` ve `alt` (görsel alt metni). Kalıcı dokümanda geçici referans yoktur.
- Salt okunur Detail, doğrulanmış aynı JSON şemasını `@tiptap/static-renderer/json/react` ve açık React node/mark mapping ile sunar; bu giriş noktası Editor/ProseMirror view runtime'ı içermez. Seçili rich text normal tarayıcı kopyalamasıyla alınır; özgün paragraph/code text string'i Copy hedefidir. Sınırlı Markdown serializer `@tiptap/static-renderer/pm/markdown` kullanır; 3.35.0 HTML text escaping, sabit code fence, ordered list start/nesting, task/asset node ve tablo hücresi satır sonu sınırlamaları için dar custom mapping (dinamik backtick fence, URL/asset referansları, task list ve literal text) ve özgün düz metin/asset serializer'ı ortak modüldedir; Markdown tam round-trip kaynak biçimi değildir.
- PostgreSQL `item.content` tek Content JSONB kaynağı, `item_asset` yalnız FK referans üyeliği. Bun.SQL nesne parametresini JSONB olarak kendisi encode ettiğinden Drizzle `customType` JSONB column nesneyi değiştirmeden sürücüye verir; generic `jsonb()` mapper eski capture kayıtlarında JSONB string üretebiliyordu. 0007 migration öncesi `bun run db:migrate` aynı reserved PostgreSQL session üzerinde kanonik Zod/WHATWG URL doğrulamasından geçen eski URL değerlerini geçici tabloya koyar; migration lock altında URL değerlerini bu tabloyla karşılaştırır (PostgreSQL WHATWG parser sunmaz). 0007 iki eski saklama temsilini okur, eski Content ve asset/owner ilişkisini kontrol eder, sıralı dokümanı ve junction'ı aynı transaction'da oluşturur, eski tabloyu kaldırır. Eski ve yeni writer aynı anda çalıştırılmaz; kısa bakım penceresinde migration ve uygulama birlikte değiştirilir. 11A Capture RPC'nin eski input/output şekli korunur; tek kalıcı doküman v1 olarak yayımlanır, Detail v1 döndürür. 11B Capture RPC, `{ document, files: [{ assetId, file }] }` ile v1 doküman + aktif taslak dosyalarını alır ve kanonik v1 doküman döndürür. Taslak UUID’leri yalnız RPC girdisinde kullanılır, hazırlanmış kalıcı asset UUID’leriyle değiştirilir. Önceki input boundary adapter olarak aynı ortak işlem yoluna dönüştürülür; ikinci saklama biçimi yoktur.
- Shiki ortak renklendirme motoru; dil, dosya adı/yolu ve plaintext fallback korunur. [05A ortak editör](specs/05a-shared-editor/spec.md) salt okunur CodeBlock ve Shiki sunumunu sürümlü Tiptap JSON ve Static Renderer üzerinden korur; New Item ortak Tiptap editörünü kullanır, Spec 09 aynı editörü autosave ile yeniden kullanır. Shiki core ve diller ihtiyaçta yüklenir; `createCssVariablesTheme` ile code ve syntax renkleri aynı Paper token'larından çözülür (tek dark tema). Editor için `useEditorState`, Form/Query için seçici abonelikler. Tiptap selection, undo/redo ve dokümanın sahibidir; Form yalnız Title/metadata ve submit sahibidir, submit anında editör snapshot alınır. File referansları undo/redo ömrü boyunca tutulur; aktif dokümanda olmayanlar gönderilmez. Node view unmount olduğunda object URL revoke edilir. FileHandler clipboard dosyalarına öncelik verir; düz metnin özgün whitespace değeri korunur (boş dokümanda URL/code türü seçilir). CodeBlock ve explicit plain paste HTML de varsa özgün text/plain değerini kullanır; diğer zengin HTML paste aynı node/mark şemasıyla ayrıştırılır; inline link explicit Source değildir.
- Item düzenlemesinde owner oRPC `items.update` yalnız hedeflenen alanları günceller. Item satırındaki monoton bigint Revision başlangıçta 0; Item düzenlemesi, doğrudan Membership ve Lifecycle değişiklikleri revizyonu atomik ilerletir. Relationship ayrı edge, Collection silme kaynaklı Membership cascade ise ayrı organizasyon işlemi olduğundan Item Revision'ı değişmez (autosave bu bilgileri yazmaz). R2 staging öncesi Revision kontrolü, yayın transaction'ında row lock altında ikinci kontrol yapılır; uyuşmazlıkta CONFLICT, taslak ekranda kalır.
- Tiptap editörü, CodeMirror ve lightbox ihtiyaç halinde lazy-loaded; CodeMirror client-only, terminal/LSP/debugger/kod çalıştırma yok.
- Paper Design System tek koyu temadır. `src/theme.css` semantic shadcn rolleri ve `@theme inline` Tailwind namespace'lerinin kanonik uygulama kaynağıdır (`src/styles.css` onu içe aktarır; Storybook aynı base stylesheet ve token'ları kullanır); 4px spacing, 640/900/1200px breakpoint, MONO 0/1 ve etkileşim token'ları burada tanımlanır. Font 7.001 upstream [OFL release](https://github.com/googlefonts/googlesans-code/releases/tag/v7.001) dosyaları `public/fonts/` altında lisansıyla self-host edilir; harici font isteği yoktur. Storybook bağımsız development workshop'udur: mevcut registry primitive'leriyle sentetik örnekler, MDX foundations ve client-only kompozisyonlar sunar. Uygulama route'u yoktur; story, MDX ve workshop Tailwind utility'leri production JS/CSS bundle'ına dahil edilmez.
- shadcn registry'deki bileşenlerin tamamı `src/components/ui/` altında kuruludur; arayüz primitive'i için önce bunlar kullanılır. Registry kodu proje lint kurallarına uyarlanır ve `cn` için `@/lib/utils` kullanır.
- FileHandler `consumePasteEvent: true`; erişilebilir klavye/focus alternatifleri. FileHandler tarayıcının paste event'inde sunduğu bütün dosyaları işler; Firefox/Gecko birden çok yerel dosya kopyalandığında yalnız birini iletebilir ([Mozilla 864052](https://bugzilla.mozilla.org/show_bug.cgi?id=864052)). Tarayıcının sunmadığı dosyalar uygulamadan okunamaz. Ortak editörde görünür Choose files eylemi react-dropzone'un çoklu dosya seçicisini açar; çoklu drop da desteklenir ve paste sınırlaması görünür açıklanır. Command Palette sunucu sonuçlarını yeniden filtrelemez. Base UI tek uygulama primitive katmanı (`cmdk` transitif Radix içerir); ortak DownloadContent yükleme sırasında Button'ın `focusableWhenDisabled` davranışıyla odağı korur ve tekrar aktivasyonu engeller.
- Command Palette (ticket 33): Mod+K TanStack Hotkeys ile owner kabuğunda açılır; Dialog/AlertDialog ve Lightbox kendi exclusive scope'larıyla kabuk kısayolunu askıya alır. Palette kendi scope'una açıkken izin verir, tuş tekrarı toggle'ı çalıştırmaz. shadcn Command seçimi, yön tuşları ve sayfa eylemlerini; Base UI Dialog odağı ve Escape'i yönetir. Pacer 200 ms sorgu gecikmesi, Query aynı `search.query` sözleşmesi (sayfalama dahil) ve seçili Item için `items.detail` önbelleğini kullanır; sorgu Zod ile doğrulanır, sonuçlar tekrar filtrelenmez ve geçersiz kılınan önbellek yenileme duraklatıldığında da gösterilmez. Hızlı Copy her uygun üst düzey text paragraph veya code block için özgün düz metni (işaretli metin, hard break ve whitespace dahil) kullanır; boş veya `{{…}}` şablon içeren bloklar kopyalanmaz. Karma Item'da ayrı metin/kod blokları kimlikli eylemler olarak sunulur, toplu kopyalama yapılmaz. Tek uygun blokta Tab + Enter doğrudan clipboard'a yazar; başarıda Palette kapanır, hatada açık kalır ve özgün metin seçilebilir. Görsel ve dosya eylemleri mevcut yetkili asset erişimi, lazy image inspector ve download bileşenini; New Item mevcut CaptureBoundary hedefini kullanır.

## Veritabanı ve arama

| Katman | Teknoloji |
| --- | --- |
| Database | PostgreSQL 18.7 |
| ORM / migration | Drizzle ORM 0.45.4 + `drizzle-kit` 0.31.11; SQL migration'ları, Better Auth şeması, development-only `auth` CLI ve Drizzle Studio |
| Driver | `Bun.SQL` + `drizzle-orm/bun-sql` |
| Development DB | Neon Free; TCP pooled URL uygulama, direct URL migration/backup/restore |
| Arama | PostgreSQL FTS (`tsvector` / `tsquery`, GIN) + `pg_trgm`; normalize prefix/substring, metadata/etiket filtreleri, `simple` config; gerektiğinde `unaccent` |

- Owner oRPC `items.setValidity` Item satırını kilitler, beklenen Revision'ı denetler ve Validity ile doğrulama dayanağını aynı PostgreSQL transaction'ında yazar; Lifecycle ve Maturity değişmez. `item_verification` tablosu Item kimliği ve doğrulanan (yazmadan önceki) Revision ile tanımlanan kapsam, sürüm, koşullar, doğrulama günü (PostgreSQL `date`), not ve Origin taşır. Origin, owner işlemi için sunucuda `user` olarak belirlenir. Kısmi unique index, `retired_at IS NULL` olan en çok bir güncel dayanak olmasını sağlar; yeni Verified dayanağı veya Verified dışındaki bir Validity seçimi eski güncel dayanağı UTC timestamp ile emekliye ayırır. Detail güncel dayanağı Item ile aynı sorguda, geçmişi ayrı sorguda repeatable read transaction içinde okur. Item silinince FK cascade dayanakları kaldırır. Teknik değişiklikler owner `items.update` işleminin Revision kontrollü transaction sınırında güncel dayanağı emekliye ayırır ve Validity değerini Needs reverification yapar. ProseMirror node eşitliği Content değişikliğini belirler; Form üzerinden açıkça işaretlenen anlam koruyucu yazım düzeltmesi kod/asset/link hedefi, Source ve Compatibility değişikliklerinde geçerli değildir. Başlık, Tag, Membership ve Rule scope değişiklikleri doğrulamayı korur. Verify/Reverify aynı owner procedure ile güncel Revision için yeni dayanak kaydeder; tüm içerik sürümleri saklanmaz.

Lokal, Neon ve VPS için standart PostgreSQL arayüzü. Ortak domain araması, koleksiyon kapsamı ve tekil sonuçlar; Türkçe/İngilizce teknik terimler ve dosya adları desteklenir.

- Arama (ticket 30): kanonik PostgreSQL satırlarında NFC, ardından büyük noktalı İ → I dönüşümü, ICU root küçük harf ve son NFC normalizasyonu (İ/i/I eşleşir; noktasız ı ayrı kalır), simple FTS ve literal trigram substring eşleşmesi için GIN expression index'leri kullanılır. Item dokümanı Title, Tag, Description'ın ilk 20.000 karakteri, inline code dosya adları ve Tiptap metin node'larını (kod dahil) taşır; indekslenen doküman başına 100.000 karakter sınırı uygulanır. Collection adı/açıklaması, Source URL/project/commit/document ve saklanan Source title/description/site metadata’sı ile doğrulanmış metinsel asset dosya adları ayrı indekslenir. Source metadata da Content gibi Bun.SQL native JSONB nesnesi olarak yazılır; 0014 geçmiş JSONB string metadata’yı indekslerden önce nesneye dönüştürür. Link hedefinin içeriği, R2 dosya gövdesi ve ikili içerik okunmaz/indekslenmez. İndeksli sorgular SQL UNION ile Item kimliğinde tekilleştirilir; owner, durum ve recursive Membership kapsamı uygulanır. Yazılar indeksleri aynı PostgreSQL transaction'ında günceller. Tam normalize Title eşleşmesi önce, sonra en yeni oluşturma zamanı/ID; Collection sonuçları ad/ID sırasıyla döner. Ortak oRPC/domain sözleşmesinde sıfır tabanlı sayfada en çok 24 Item ve 24 Collection, ortak hasNext bulunur. Olağan arama Archived, Deprecated ve Trashed Item'ları hariç tutar. İndeksler yazıcıların durdurulduğu transaction'lı migration penceresinde oluşturulur; pg_trgm ve ICU collation gerekir.

## Authentication ve MCP

| Katman | Teknoloji |
| --- | --- |
| Web auth | Better Auth 1.7.28 + `@better-auth/drizzle-adapter` + Google OAuth/OIDC |
| Owner | Kontrollü ilk owner kaydı, sabit provider account ID ve owner ID denetimi; herkese açık signup, GitHub login, parola/SMTP yok |
| Ajan erişimi | `@better-auth/api-key` 1.7.28; bağlantıya özgü, hash'lenmiş, iptal edilebilir key; `read` / `create` izinleri |
| MCP | `@modelcontextprotocol/server` 2.4.0 + `@orpc/mcp` 2.0.0-beta.53; `createMcpHandler`, Streamable HTTP |
| Rate limit | `@orpc/ratelimit` 2.0.0-beta.53 + MemoryRateLimiter |

- Saf veri tool'ları `McpRegistrar`; karışık text/image sonuçları doğrudan SDK content blokları. İlk gerçek istemciler Codex ve Claude Code.
- Yetkilendirme ortak server servislerinde; `create` yalnızca atomik yeni kayıt, mevcut Space/koleksiyon altında alt koleksiyon ve aynı bağlantının el değmemiş Ham kaydını revizyon denetimiyle düzeltmeyi kapsar ([ADR-0003](adr/0003-ajan-yazma-siniri.md)). Ajan diğer kayıtları ve koleksiyonları değiştiremez/silemez, tutum ve durum belirleyemez, owner session oluşturamaz. Dosya erişimi aynı izin modeline uyar.
- Ajan anahtar kotası ve uygulama rate limit'i ayrı. RPC/MCP/raw HTTP ortak limit politikası; tek instance bellek içi limiter, Redis yok. Sonlu, yenilenmeyen kota tükenince key kaydının silinebileceği dikkate alınır. OAuth ayarları ortam bazlı.
- Ticket 34: Better Auth'un database-backed API key plugin'i `agent-connection` konfigürasyonunda Agent connection kimliğini, adını, owner referansını, hash'i ve bağımsız `library: [read, create]` izinlerini yönetir. `apikey` PostgreSQL tablosu owner FK ve benzersiz hash taşır; başlangıç karakterleri ve açık credential saklanmaz. Key ile session oluşturma kapalıdır. Plugin'in public yönetim yolları kapalı; owner oRPC create/update/revoke işlemleri plugin'in server API'lerini kullanır, create yalnız bir kez credential döndürür. 1.7.28 listApiKeys, database adapter'ın varsayılan 100 satırlık findMany sonucuna JavaScript'te offset/limit uyguladığından tam listeyi sağlayamaz. Owner oRPC list, feature-local Drizzle SELECT ile doğrulanmış owner ID, config ID ve enabled=true kapsamında yalnız ID, ad ve izinleri okur; credential doğrulaması ve tüm mutation'lar Better Auth'ta kalır. Sonlu toplam kota yoktur. Plugin'in key başına rate limit'i kapalıdır: sayacı yalnız tam bir pencere boyunca istek gelmezse sıfırlandığından düzenli istek atan istemciyi kalıcı biçimde sınırlar.
- Owner mutation'ları ile MCP ve Agent dosya istekleri, varsa Origin'i yapılandırılmış `BETTER_AUTH_URL` origin'iyle ve browser Fetch Metadata ile doğrular. `/api/mcp` her HTTP isteğinde plugin'in güncel DB doğrulamasını ve owner bağını kontrol eder; stateless SDK handler'a yalnız o isteğin güncel scope'larıyla girilir. Ortak uygulama politikası `server/access/rate-limit.server.ts` içindeki `@orpc/ratelimit@2.0.0-beta.53` MemoryRateLimiter ile doğrulanmış principal başına 60 HTTP isteği/60 saniye (tek instance, transport bağımsız kimlik); MCP ve Agent dosya GET istekleri, `server/access/agent-http.server.ts` üzerinden doğrulamadan sonra aynı bağlantı penceresini kullanır. Uygulama sınırı aşıldığında HTTP 429, Retry-After ve no-store döner. İptal edilmiş ve geçersiz anahtarlar HTTP 401 alır. `test_read` / `test_create` saf veri Registrar test tool'larıdır, Library verisine dokunmazlar. Bağlantı iptali Ticket 35'te çalışır. Ticket 36–37'nin salt okunur `list_collections`, `open_collection` ve `search_library` tool'ları `read` izni ister ve owner kapsamlı feature server servislerini kullanır. API key plugin'i `APIError` dışındaki depolama istisnalarını geçersiz anahtar saydığından Better Auth adapter'ı `apikey` hatalarını `SERVICE_UNAVAILABLE` olarak işaretler; MCP ve Agent dosya GET bu durumda 503 döndürür.
- Web Agent connections (ticket 34): owner route ve mevcut Library navigation üzerinden doğrudan Link. Shared Shell 00.3, gelecekteki avatar Account menüsünde aynı girişi tanımlar. Query list cache/invalidation, TanStack Form + Zod taslak/validasyon/gönderim, shadcn Base UI Dialog/Checkbox. Credential Query cache, SSR payload veya URL'ye alınmaz; yalnız açık create/setup dialog'unun geçici React state'inde tutulur ve kapatıldığında bırakılır. İki gerçek istemci için environment referanslı HTTP Bearer setup ve normal client approval akışı açıklanır. Setup, istemciye özgü tek bir Bash komutudur (`connection-setup-command.ts`): anahtarı `stty` ile ekrana yazdırmadan okur, yalnız environment referansı içeren MCP kaydını istemcinin CLI'ıyla ekler ve istemciyi açar; aynı adlı kayıt başka endpoint gösteriyorsa durur. Komut kopyalama ve görüntüleme shadcn Collapsible/CodeBlock kullanır.

## Medya, dosyalar ve export

| Katman | Teknoloji |
| --- | --- |
| Upload/download | Fetch, FormData, Blob, Web Streams, Start server routes; progress gerekirse XHR |
| Object storage | `Bun.S3Client` ile private Cloudflare R2 bucket; tüm ortamlarda özgün dosyalar, DB metadata ve asset ID storage key |
| Dosya doğrulama | `file-type` 22.3.0, binary signature, native SHA-256 ve encoding doğrulaması |
| Görsel işleme | `sharp` 0.35.5; metadata, format doğrulaması ve thumbnail |
| Link preview | Native fetch + `HTMLRewriter` + `entities`; başlık, açıklama, site, favicon, OG/Twitter image |
| HTML sunumu | Tiptap schema ve React text rendering / custom node mapping |
| Export / ZIP yükleme | `@zip.js/zip.js` 2.25.0; streaming/ZIP64, `useWebWorkers: false`; export ve koleksiyon paketi için JSON manifest + Markdown + orijinal dosyalar; ZIP yüklemede göreli yolları koruyarak açma ve sistem/bağımlılık dosyalarını atlama |

- **R2-only asset politikası (PRD §6.5):** Owner ve Agent upload, karma kayıt, mevcut dosya değişikliği, klasör/ZIP aktarımı ve saklanan türetilmiş medya aynı private Cloudflare R2 storage servisinden geçer. Dev ve production için ayrı bucket kullanılır. Sunucuda yerel dosya sistemi adaptörü, disk tabanlı upload staging/cache veya R2 hatasında yerel fallback yoktur. Hazırlama bellek/stream veya private R2 nesneleriyle yapılır; başarısız işlemde hazırlanan nesneler temizlenir. Yetkili asset endpoint orijinal baytları R2'den stream eder; export ve package saklanan R2 nesnelerini okur. Otomatik testlerde gerçek bucket yerine izole bellek içi S3-compatible endpoint kullanılır; kullanıcının kendi cihazına indirdiği dosya veya export paketi bu sunucu depolama kuralının dışında kalır.

- **Agent dosya okuma sözleşmesi (ticket 39):** Registrar üzerinden `read_item({ id })`, kanonik Content içindeki saklanan dosyaları `assets` dizisinde `assetId`, `kind`, `filename`, `mediaType`, `size`, varsa özgün `relativePath` ve aynı origin'e göre `downloadPath` ile döndürür. `externalLinks`, ayrı Content link bloklarını `{ kind: "external", url }` olarak gösterir. Araç yalnız PostgreSQL'den okur. Kaynak URL'leri Source metadata'sında, metin içi bağlantılar Content'te kalır.
- Doğrudan SDK `inspect_image({ itemId, assetId, delivery? })`, doğrulanmış PNG, JPEG ve WebP için en çok 1 MiB özgün baytı base64 MCP image block ve text block olarak döndürür. `delivery: "download"` istemcinin görüntüleyemediği durumda açıkça istenir. Bu durumda veya format/boyut sınırında `download_required`, sırasıyla `client_display_unavailable`, `unsupported_format` veya `too_large` nedeni ve özgün dosya yolu döner. Görsel olmayan mevcut dosya da `unsupported_format` ile `download_required` döner. Eksik veya görünür olmayan dosya `not_found`, okuma izninin yokluğu `forbidden`, geçici servis hatası `temporarily_unavailable` tool sonucudur.
- `GET /api/agent/items/{itemId}/assets/{assetId}` için istemci, yolu MCP origin'ine göre çözer ve aynı Agent connection'ın credential'ını `Authorization: Bearer` header'ında gönderir. Credential ortam değişkeni üzerinden sağlanır. Sunucu güncel `read` iznini, Active/Archived Item ve asset owner bağını, ayrıca güncel `item_asset` referansını doğrular. Eski adresler de her istekte aynı denetimden geçer. Owner `/api/assets/{assetId}` yolu mevcut cookie yetkisini kullanır. İki yol aynı private R2 nesnesinden özgün baytları aktarır. Agent yanıtı `attachment`, `Content-Length` ve `private, no-store` kullanır. Geçersiz/iptal edilmiş bağlantı 401, read/Origin reddi 403, eksik veya görünür olmayan dosya 404, ortak limit 429 ve transfer başlamadan saptanan geçici hata 503 döner. Başladıktan sonra kesilen stream başarısız indirme sayılır.

- **Agent dosya katkısı (ticket 42):** İstemci, MCP origin'inde `POST /api/agent/uploads` çağrısını aynı Agent connection'ın environment üzerinden sağlanan Bearer credential'ıyla yapar. `multipart/form-data` gövdesinde `paths` adlı tek metin alanı, sırayla her `files` parçasına karşılık gelen benzersiz relative path'lerin JSON dizisidir. Örnek: `curl --fail-with-body -H "Authorization: Bearer $LIBRARY_AGENT_KEY" -F 'paths=["media/example.png","recipe/setup.txt"]' -F 'files=@example.png' -F 'files=@setup.txt' "$LIBRARY_ORIGIN/api/agent/uploads"`. Tek tam parti, istemcinin ayrıca manifest oturumu açmasını gerektirmeden eksik ve kısmi aktarımı reddeder. TanStack Start HTTP route ortak Agent auth, güncel `create` izni ve HTTP rate limit'i kullanır. Fetch, FormData ve Web Streams ile 1–20 dosya, 25 MiB/dosya, toplam 100 MiB ve multipart gövdesi için 1 MiB ek sınır uygulanır. Yetkisiz istek 401/403, geçersiz manifest 400, boyut aşımı 413, rate limit 429, storage hatası 503 döner. Başarıda 201 ile `{ uploadBatchId, attachments: [{ assetId, relativePath, kind, filename, mediaType, size }] }` döner. Filename relative path'in son parçasıdır, tür özgün baytlardan ortak asset inspector ile belirlenir.
- **Hazırlama ve yayın:** `create_item` metin, kod ve URL girdilerini, isteğe bağlı `sources` listesiyle kabul eder. Dosyalı çağrı `uploadBatchId` ve her dosya için bir `{ kind: "attachment", assetId, alt? }` Content girdisi alır. Tüm dönen ID'ler tam bir kez kullanılmalıdır. `collectionId` tek hedefi, `collectionIds` birden çok hedefi, `tags` Tag katkılarını ve `relationships: [{ targetItemId, type }]` yalnız yeni Item'dan çıkan Relationship'leri belirtir. MCP'nin 4 MiB istek sınırı yayın metadata ve metnine uygulanır. Drizzle ve PostgreSQL, ilk R2 PUT'tan önce üretilen asset ID'lerini owner ve Agent connection'a bağlı hazırlık satırında tutar. Row lock, aktarım, yayın ve temizliği koordine eder. Başarılı tam parti 30 dakika kullanılabilir. Aynı transaction, kanonik Content'i, asset metadata ve referanslarını, Source, Membership, Tag Origin ve Relationship'leri yazıp partiyi tüketir. Yinelenen Source sonucu partiyi açık kullanıcı onayıyla `allowDuplicate` tekrarına açık bırakır. Başarıdan sonra tekrarlanan çağrı `NOT_FOUND` alır. Geçersiz hedef veya eksik dosya kümesi yayını geri alır ve partiyi tüketir. Transfer hatası veya geri alınmış terminal yayın sonrasında bilinen UUID'ler mevcut silme outbox'ı ile temizlenir. Hazırlama transaction'ı hata döndürürse yeni transaction aynı satırı kilitler ve commit sonucunu okur. Tamamlanmış partinin kimlikleri döndürülür. Hazırlığı tamamlanmamış partinin UUID'leri silme outbox'ına taşınır. PostgreSQL erişilemiyorsa veya istek kesildiyse hazırlık kaydı UUID'leri korur. Süresi geçmiş partiler sonraki yetkili upload veya Owner'ın Trash ekranındaki **Retry file cleanup** işlemiyle sınırlı sayıda temizlenir. Başarısız R2 DELETE aynı tekrar deneme akışında kalır.
- **Katkı Origin:** Item'ın Agent connection ID ve Origin'i mevcut alanlarda, Content blok sıraları, özgün Agent asset kimlikleri ve Tag değerleri aynı Item transaction'ında yan metadata olarak saklanır. Relationship ayrıca kendi Origin ve bağlantı kimliğini taşır. Owner editinde değişmeyen metin blokları sırayla birer kez eşleştirilir. Ek kopyalar önceki blokların Origin'ini almaz. Owner bir eki kaldırıp aynı asset kimliğiyle geri eklediğinde Agent Origin yine gösterilir. Değişen metin blokları ve silinen Tag katkıları atıftan çıkarılır. Detail mevcut Tiptap Static Renderer ile Content Origin'i ve mevcut Tags/Relationships yüzeylerinde bağlantı adını gösterir. Relationship Origin ilişkiyi kuran bağlantının kimliğini de gösterir. `read_item` aynı `agentContributions` ve Relationship bilgilerini verir.

- Mevcut Item'da yeni veya düzenlenen dosya aynı capture asset hazırlama servisiyle yeni immutable R2 ID'sine aktarılır. Content ve `item_asset` güncel referansları atomik olarak yayımlar. Undo/redo için artık Content'te olmayan asset ID'leri yalnız o Item'a bağlı `item_retained_asset` tablosunda tutulur; yeniden eklenince güncel referansa döner. Başka Item'a ait asset ID'si doğrudan edit ile kullanılamaz. Güncel asset referanslarının filename, mediaType, size ve node türü kanonik Content'ten alınır; retained referans geri dönerken asset metadata ve private R2 HEAD boyutu kullanılır. Relative path ve alt text düzenlenebilir. Edit sırasında iç içe bloklardaki tüm farklı güncel, retained ve yeni asset referansları ortak 20 dosya sınırına tabidir. Retained referanslar Content/export'ta yer almaz; Item kalıcı silindiğinde hem güncel hem retained referanslar kontrol edilir, başka Item'ın kullandığı nesne silinmez.
- Kalıcı silme yalnız owner oRPC onayıyla Trashed Item üzerinde çalışır. PostgreSQL transaction'ı Item satırını ve hem `item_asset` hem `item_retained_asset` adaylarının asset satırlarını UUID sırasıyla kilitler; Item ve FK cascade ile Membership/Relationship/Source/referanslar kaldırılır. İki referans tablosunda da kalan başvurusu olmayan asset metadata'sı silinir ve aynı transaction'da `pending_asset_deletion` kaydı oluşturulur. FK ve asset satır kilidi eşzamanlı eklenen/kaldırılan başvuruları korur; diğer Item'ın Lifecycle'ı önemli değildir. R2 silme ancak commit'ten sonra yapılır; asset UUID'leri tekrar kullanılmaz. Başarıda bekleyen kayıt kaldırılır, başarısız veya kesintiye uğramış cleanup kalıcı bekleyen kayıt olarak Trash ekranında görünür ve owner tekrar deneyebilir. R2 DELETE idempotent; Item geri getirilmez, ortak dosyalar temizliğe girmez. Ayrı worker veya fallback yoktur.

- Özgün byte'lar, encoding, BOM, CRLF ve whitespace korunur; thumbnail/highlight türetilen çıktıdır. CodeMirror `EditorState.lineSeparator` + `sliceDoc()`; UTF-8 veya BOM'lu UTF-16 dosya ayrı sekmede editor history ile düzenlenir. Tanınan text/*, application/xml, application/json ve +xml/+json application türleri strict decoder ve metin kontrol karakteri doğrulamasından geçer; kaynaklar çalıştırılmaz. Karma LF/CRLF için LF ayırıcıyla mevcut CR karakterleri korunur; başlangıçtaki metin round-trip kontrol edilir ve kaydetme özgün BOM/encoding ile yapılır. MCP/export güncel kaynak dosyalarını kullanır.
- Merkezi HTTP erişim politikası, süre/boyut/yönlendirme kontrolleri. Metadata best-effort; hata kaydı engellemez, kullanıcı alanlarının üzerine yazılmaz. Crawler veya harici preview servisi yok. Quick capture metadata isteği yalnız HTTP(S), varsayılan port ve doğrulanmış public IPv4 adresine yapılır; DNS sonucu bağlantıya sabitlenir, TLS kaynak host adıyla doğrulanır, proxy ve yönlendirmeler kullanılmaz. DNS sorgusu 1 s, HTTP 2,5 s ve HTML gövdesi 256 KiB ile sınırlıdır.
- Quick ve mixed capture her dosyayı 25 MiB, tek metin/kod parçasını 1.000.000 karakterle sınırlar. Mixed capture en fazla 20 Content (rich dokümanda anlamlı üst düzey bloklar; liste/tablo iç yapısı tek blok, boş düzenleme paragrafları sayılmaz; dosyalar ayrıca en fazla 20), 20 açıkça girilen Source ve toplam 100 MiB dosya kabul eder; oRPC Blob alanlarını multipart FormData olarak taşır. Tüm özgün dosyalar hazırlanır; asset, Item, Content, Source ve Membership kayıtları tek DB transaction ile yayımlanır. Hazırlama veya transaction başarısızsa hazırlanan dosyaların temizliği yapılır. Daha büyük aktarım limitleri sonraki kullanım ihtiyaçlarıyla değerlendirilir.
- Yetkili private asset endpoint'leri. Item detail aynı endpoint üzerinde `?view=inline` ile yalnız doğrulanmış tarayıcı uyumlu raster görsellerin özgün baytlarını gösterir; diğer dosyalar attachment olarak kalır. Clipboard her metin/kod bloğunun özgün değerini açıkça kopyalar (karma Item için belirsiz toplu kopyalama yok); hata durumunda kaynak metin seçilebilir ve kullanıcı bilgilendirilir. Capture, özgün baytların SHA-256 değerini ve algılanan medya tipini asset metadata olarak saklar. İmzasız metin strict UTF-8 veya BOM'lu UTF-16 ile değerlendirilir; Sharp tanınan görsel formatının metadata ve boyutlarını doğrular. Desteklenmeyen ikili formatlar, video/PDF ve tanınamayan görseller attachment veya link olarak saklanır. Thumbnail, onu kullanan ekranın kapsamındadır.

## Test ve geliştirme araçları

| Katman | Teknoloji |
| --- | --- |
| Unit / integration | `bun:test`, izole gerçek PostgreSQL, bellek içi S3-compatible test endpoint'iyle storage contract testleri |
| UI test | `@testing-library/react`, `@testing-library/dom`, `@testing-library/user-event`, `happy-dom` |
| E2E / erişilebilirlik | `@playwright/test` 1.65.1 (Chromium, gerekirse Firefox/WebKit) + `@axe-core/playwright` |
| UI geliştirme | Storybook 11.0.1 (`storybook`, `@storybook/react-vite`, `@storybook/addon-docs`, `@storybook/addon-a11y`, `@storybook/addon-vitest` aynı exact sürüm); shared primitive'lerin colocated `*.stories.tsx` dokümantasyonu, live states ve client-only workshop kompozisyonları |
| UI interaction / component a11y | Vitest 5.1.2 + `@vitest/browser-playwright` 5.1.2 + Playwright 1.65.1; browser mode, Storybook play functions ve her story için error-level a11y; Bun unit/integration testleri değişmez |
| UI visual regression | Static Storybook build üzerinde mevcut `@playwright/test` 1.65.1 + axe, gerçek pointer/keyboard ve CSS değerleri, local screenshot baseline; Chromatic yok |
| MCP test | `@modelcontextprotocol/client` 2.4.0, MCP Inspector, Codex ve Claude Code |
| Lint / format | Ultracite 8.3.1 + Oxlint 1.95.0 (core/react/tanstack preset'leri), `oxlint-tsgolint` 7.0.2008; Oxfmt 0.80.0 + Ultracite preset |
| Typecheck / kullanılmayan kod | `tsc --noEmit` + Knip 6.48.0 |
| Modül sınırları | Oxlint `eslint/no-restricted-imports` (feature override), `import/no-relative-parent-imports` (feature/shared UI), `import/no-cycle`; Start import protection (dev/build error) |
| AI geliştirme araçları | `@tanstack/intent` + kısa, projeye özel `AGENTS.md` |
| Devtools | `@tanstack/react-devtools`, `@tanstack/devtools-vite`, `@tanstack/react-query-devtools`, `@tanstack/react-router-devtools`, autosave ile `@tanstack/react-pacer-devtools` |
| Log | Pino 10.4.0 + `AsyncLocalStorage` (JSON stdout, request ID, error mapping, redaction) |
| Git hooks | Native Git `core.hooksPath` + `.githooks/pre-commit`; check ve typecheck, otomatik fix/stage yok |
| CI kalite analizi | Fallow (PR farkı, CSS, kaynak sağlığı ve haftalık Bun mutation), Bun native paket/lisans kontrolleri, fast-check ve Playwright. Lychee 0.24.2 Markdown dosyalarındaki yerel bağlantıları ve başlık hedeflerini denetler. |
| CI / güncellemeler | GitHub Actions (repo kurulunca), frozen install, check, typecheck, Knip, izole DB testleri, build; Dependabot ile ilişkili paket grupları |

- Storybook ve Vitest ayrı browser-only Vite config kullanır (Tailwind, alias, React Vite framework); Start, Nitro, devtools ve backend bağlanmaz. Node 24 development CLI. TS 7.0 metadata API eksikliği nedeniyle `react-docgen` 8.0.4 ve builder docgen geçici tercih; TS 7.1 ile tekrar değerlendir.
- Bun hoisted install; `esbuild` 0.28.2 development-only peer pin, Drizzle Kit kendi 0.25.x sürümünü kullanır.
- `@/` alias, aynı/alt dizinlerde göreli import. Import protection `*.server.*`, `*.client.*`, server/db dizinlerini kapsar.
- Devtools development-only, client-only, lazy-loaded; Vite plugin ilk sırada, `removeDevtoolsOnBuild: true`, event bus/console piping kapalı.
- Ortak `bun run check`, `fix`, `typecheck`, `test`, `verify` komutları; seçili güvenilir ve kurulu sürüme uygun Intent skill'leri. Zorunlu post-edit hook yok.
- Loglarda işlem/sonuç/süre/hata kodu; token, secret, özel içerik, ham payload veya SQL parametreleri yok.

## Geliştirme ve dağıtım

| Ortam | Karar |
| --- | --- |
| Development | Lokal Bun + Neon Free + Cloudflare R2 (ortama ayrı private bucket) |
| Production | Portable Bun Docker image + Docker Compose, private Cloudflare R2 bucket, healthcheck, TLS/reverse proxy |
| Hosting | Yayın öncesi VPS/Coolify veya Railway; şimdilik satın alma yok |
| Backup | `pg_dump` / `pg_restore` + eşleşen R2 asset backup ve restore testi |
| Log saklama | Docker retention/rotation |

Ortam verileri ayrıdır. Operational backup kullanıcı ZIP export'undan bağımsızdır.

## Koşullu alternatifler

| Birincil seçim | Alternatif (ihtiyaç veya uyumsuzluk halinde) |
| --- | --- |
| Nitro | `Bun.serve` |
| oRPC v2 beta | Tüm oRPC paketlerinde kararlı v1 + MCP SDK v2 |
| Bun SQL | `postgres` (Postgres.js) + `drizzle-orm/postgres-js` |
| MemoryRateLimiter | `rate-limiter-flexible` (`RateLimiterMemory`) + oRPC middleware |
| Shiki | `@tiptap/extension-code-block-lowlight` + `lowlight` |
| Native CodeMirror React adaptörü | `@uiw/react-codemirror` |
| Sidebar + Collapsible + DnD Kit | Headless Tree (ancak gerekli etkileşimli hiyerarşi davranışı birincil bileşenlerle karşılanamıyorsa) |
| Bun S3Client | `@aws-sdk/client-s3` |
| HTMLRewriter / HTML render | Cheerio/open-graph-scraper (parse-only), gerekirse `sanitize-html` |
| Tek arayüz dili | Paraglide JS; RPC/MCP ve kaynak URL'leri locale'den bağımsız |
| Pino development çıktısı | `pino-pretty` |

**Ertelenenler:** TanStack Table (tablo görünümü), Form/Hotkeys/A11y Devtools (Solid peer uyumu), TanStack ESLint JS-plugin paketleri (TS7 uyumu), React Doctor ve `@shadcn/lint` (ihtiyaç), Oxc native React Compiler (kararlılık).

**MVP dışı:** TanStack DB/Store/AI/Charts/Highlight, Ladle, dependency graph/hook yöneticisi, Anti-slop/SonarJS/GitHub lint plugin'leri, devtools custom event client, WebMCP/AI Devtools, ayrı queue/worker ve harici observability.

## PRD gereksinimlerinin teknik karşılığı

Aşağıdaki MVP gereksinimlerinde temel araçlar mevcut olsa da uygulama sözleşmesi eksikti. Yaklaşımlar teknik tasarım için başlangıç noktasıdır. Agent okuma aktarımı yukarıdaki sözleşmeyi kullanır.

| PRD | Mevcut yığınla yaklaşım | Açık karar veya doğrulama |
| --- | --- | --- |
| FR-05, FR-31 · Hızlı kayıt ve kopyalama | React, mevcut drop/paste akışı, Hotkeys ve Command Palette; tarayıcı panosuna kullanıcı eylemiyle yazma | Editör ve hızlı kayıt olay önceliği, metin/kod/URL ayrımı, karma kayıtta hangi metnin kopyalanacağı ve tarayıcıda kopyalama başarısızlığının davranışı |
| FR-02, FR-03, FR-06, FR-16, FR-24 · Hiyerarşi ve tekrar kontrolü | PostgreSQL recursive CTE ve Drizzle; kardeş adlarının DB kısıtı, üyelik ve arama kapsamı için ortak sorgular, URL eşleşmesi için indeks | Kök ve kardeş adları trim ve Unicode NFC sonrası büyük/küçük harfe duyarlı karşılaştırılır ([spec 02](specs/02-organize/spec.md)). Source URL eşleşmesi WHATWG URL ile fragment hariç normalize edilir; özgün URL korunur. Normalize URL, unique olmayan PostgreSQL hash index ile sorgulanır; owner satırı transaction lock ile eşzamanlı kayıtlar sıralanır. Birden fazla Active/Archived eşleşme mevcut Item kimliği ve Collection yollarıyla sunulur. Trashed kapsam dışıdır. |
| FR-09, FR-11, FR-25 · Yaşam döngüsü, doğrulama, revizyon | PostgreSQL işlemleri ve koşullu güncelleme; kayıt revizyonu, önceki doğrulama bilgisi ve kalıcı ajan düzenleme kilidi | Hangi kullanıcı işlemlerinin revizyonu ilerlettiği, ortak dosya başvuruları ve yeniden denenebilir R2 temizliği yukarıdaki kalıcı silme sözleşmesiyle belirlenir |
| FR-16, FR-20 · Arama | PostgreSQL FTS ve trigram ile ortak arama; kayıt alanlarından ve saklanan metin/koddan arama dokümanı üretme | Tiptap ve metin dosyalarından indekslenecek içerik, metin boyutu, sıralama, güncelleme zamanı ve sayfalama |
| FR-22–FR-23, FR-25, FR-27–FR-28 · MCP medya ve dosya aktarımı | MCP SDK, yetkili HTTP dosya uçları, bağlantıya bağlı hazırlama ve görünür kayıt/üyelik/ilişkileri tek DB işlemiyle yayımlama | Codex ve Claude Code ile ürün okuma/yükleme doğrulaması |
| FR-29, FR-30, FR-32 · Klasör/ZIP, dosya ağacı ve paketler | Tarayıcının klasör seçme/bırakma verileri, React dosya ağacı, ortak göreli yol doğrulaması ve zip.js. Dışa aktarımda Markdown, sürümlü JSON manifest ve özgün dosyalar | Desteklenen tarayıcılar, dosya/sıkıştırma sınırları, yol ve ad çakışmaları, dışa aktarım sırasında tutarlılık ve kimliklerin pakette doğru çözüldüğünün byte ve manifest kontrolleri |
| FR-21, FR-22, FR-33 · Görsel bölge yorumları | React ve görsel üzerinde normalize dikdörtgen koordinatları; yorumun görsel kimliğiyle saklanması, MCP'de aynı referansın dönmesi | Döndürme/yakınlaştırma davranışı, görsel değiştirilince yorumların durumu ve klavyeyle düzenleme |
| FR-21, FR-31, FR-34 · Parametreli şablon | Ortak TypeScript ayrıştırıcı ve Zod doğrulaması; Tiptap, Command Palette, MCP ve dışa aktarımda aynı özgün şablon ve değişken tanımı | Kesin sözdizimi, kaçış, aynı değişkenin tekrarı ve varsayılanı olmayan alanların davranışı |

## Doğrulama ve açık kararlar

**Lokal doğrulama (26.11.2026, macOS ARM64):** Frozen install, peer uyumu, strict typecheck, Start/Nitro standalone build, Bun SQL + PostgreSQL 18.7 (SCRAM/TLS, migration/transaction, FTS, auth, backup/restore), MCP SDK istemcileri, byte bütünlüğü ve 31/31 development + 31/31 production kontrolü geçti (20 editör/UI kontrolü dahil). Oxlint sınırları, native Git hook ve Playwright `mount()` da ayrı fixture'larda doğrulandı. Gerçek uzak servisler ve ürün kabul testleri henüz yapılmadı.

**Teknik prototip (Ticket 01):** [PRD §14.0](PRD.md#140-teknik-doğrulama--küçük-mcp-prototipi) uyarınca gerçek Codex ve Claude Code ile MCP prototipi; arama/okuma, gerçek görsel inceleme, çok dosyalı kod, yetkili HTTP upload ve yeni kayıt, byte bütünlüğü ve erişim sınırları sınanır. [11.12.2026 gerçek istemci deneyi](specs/17-agent-connections/verification/mcp-prototype.md) Codex CLI 0.172.0 ve Claude Code 2.1.335'te saf veri Registrar tool'ları, doğrudan image content block, yetkili HTTP özgün byte GET/POST ve upload ID'leriyle MCP create + yeniden okumanın küçük sentetik PNG/code/binary örneklerinde çalıştığını doğruladı. Prototip test-only; ürün yetkisi, uzak HTTPS/R2, upload yaşam döngüsü, format/boyut sınırları ve tam ürün kabulü ilgili ticket'larda doğrulanır.

**Açık kararlar:**

- UI tasarım dili ve tema.
- Tiptap özel blok şeması, Markdown round-trip ve dosya encoding/line-ending politikası.
- Neon pooled/direct ve uzak TLS, Google OAuth, Linux Docker/Sharp. Arama indeksi ve kesin paket sürümleri.
- Dosya boyut limitleri, performans eşikleri ve gerçek MCP istemci desteği.
- Production host, packaging, operational backup/restore ve deployment ayrıntıları.

RC, beta ve 0.x paketler kurulumda yeniden kontrol edilir.
