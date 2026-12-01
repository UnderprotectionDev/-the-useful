# 11B: Ortak Tiptap editörü ve New Item

**Spec:** [Ortak Blok Tabanlı İçerik Editörü ve Sunumu](../spec.md)

**What to build:** New Item ayrı textarea ve teknik form blokları yerine tek bir Tiptap içerik editörü kullanabilsin. Capture ve Detail aynı sürümlü Content şemasını, node/serialization sözleşmesini ve medya akışını kullansın. Ortak editör ileride Edit Item'a yerleştirilebilsin.

**Blocked by:** [11A — Sürümlü ortak Content ve salt okunur sunum](11a-content-contract.md)

**Status:** done

## Acceptance criteria

- [x] New Item tek ortak Tiptap dokümanında paragraf/heading, biçimlendirme, normal/task liste, blockquote, tablo, inline code, link ve kod bloklarını oluşturabilir. Toolbar ve slash menu ile klavye/pointer üzerinden blok eklenir, düzenlenir, kaldırılır ve sıralanır; undo/redo çalışır. Kod alanında slash menu tetiklenmez, menü Escape ile kapanır ve odak editöre döner.
- [x] Kod bloğu gerçek düzenlenebilir Tiptap codeblock'tur; Shiki renklendirmesi, dil seçimi, filename/usage ve plaintext fallback vardır. Özgün metin korunur, kod çalıştırılmaz. Markdown kısayolları biçimlendirme için kullanılabilir; paste edilen düz metin/prompt/kod sessizce dönüştürülmez.
- [x] Görsel ve dosya node'ları paste/drop veya dosya seçme ile dokümanda doğru konuma eklenir; önizleme, alt metin, özgün dosya adı, göreli yol, boyut, kaldırma ve unsupported preview davranışı görünür. Geçici dosyalar ve browser URL'leri doğru yaşam döngüsüyle yönetilir.
- [x] Tek içerikli paste/drop → Save iki eylemde tamamlanır. Başlık otomatik türetilebilir, metadata zorunlu değildir. Explicit Source ve link blokları tekrar kontrolüne girer; Cancel/Create separate Item/Open existing davranışları ve hedef Collection/Inbox korunur.
- [x] Save, Form/Query/oRPC ve mevcut asset servisleri üzerinden geçer; özgün byte'lar yalnız private R2'ye yazar, geçici referanslar kalıcılaşmaz. Hata sonrası taslak ve hedefler korunur, atomik olmayan başarı gösterilmez. Tekrar deneme güvenlidir.
- [x] Rich text + code + görüntü + dosya içeren kayıt açılışta Item Detail'de aynı sıralı içerik ve biçimle görünür; Copy, Download ve görsel inceleme korunur. Source, Notes, Origin ve Membership ayrı kalır.
- [x] Editör, dar/geniş ekran ve klavye ile erişilebilir; uzun dokümanda Save/Cancel görünür kalır. Ortak editor bileşeni capture'a özgü Form/Mutation veya route bağımlılığı taşımaz; Ticket 18 mevcut Item düzenlemesinde aynı editörü kullanabilir.
- [x] Eski textarea blok editörü kaldırılır; paralel kalıcı içerik formatı veya ikinci editor state bırakılmaz. Tüm 08–11 ve 05A kabul senaryoları, gerçek route/byte/a11y kontrolleri ve `bun run verify` geçer.

- [x] Genişletilmiş rich toolbar: heading 1–6, font/size, renk/highlight, underline, alignment, divider, liste girintisi, tablo düzenleme araçları ve yerel zoom. Kalıcı biçimler Detail reload sonrası korunur; zoom yalnız görünümü etkiler.

## Implementation evidence

- Ortak editor: `src/features/items/ui/components/editor/shared-editor.client.tsx`; tek Tiptap state, gerçek codeBlock/asset node view'ları, Suggestion toolbar/slash menu, FileHandler, react-dropzone ve Shiki/ProseMirror decorations. Eski textarea Content alanları kaldırıldı. Form Title/metadata/submit, Query/oRPC mutation, ortak Content validation ve asset hazırlama işlemleri kendi sahiplerinde kaldı.
- `tests/e2e/quick-capture.spec.ts`: gerçek owner route'unda hızlı paste/drop (Save dahil iki eylem), hedef değişimi, duplicate Cancel/Create separate/Open existing, hata ve retry, karma içerik ve özgün byte/Copy/Download/Inspect, migration URL'si, axe ve dar ekranda görünür Save; ek 11B testleri keyboard/pointer slash, Escape/focus, rich formatting/lists/table/inline link, move/undo/redo, code highlighting ve özgün metin, detached preview URL revoke + undo, Markdown typing ve değişmeden paste, doküman içi dosya drop sırası.
- `tests/integration/private-access.database.test.ts`: legacy migration ve canonical Content, gerçek PostgreSQL işlemleri, özgün byte ve metadata, asset cleanup/atomik yayın, duplicate Source ve Membership davranışları; `content/capture.test.ts` ve mevcut Content testleri schema/serialization seam'lerini doğrular.
- `bun run verify` (Bun 1.4.5): lint/format, TypeScript, Knip, 28 Bun testi, build, bundle gate (673,915 / 696,320 gzip bytes), production Chromium 27/27, development Chromium 27/27. `bun run db:check`: migration drift yok.
- Ortam: geçici boş PostgreSQL 16.15 veritabanı, memory-only S3-compatible fixture ve test-only auth. PostgreSQL 18.7 (hedef sürüm), gerçek Google callback ve gerçek R2 bucket bu yerel koşuda doğrulanmadı; deployment verisi kullanılmadı. Mevcut lint uyarıları ve Vite ResizeObserver/abort uyarıları kontrolleri engellemedi.

## Review correction evidence

- Editor renklendirmesi locked `prosemirror-highlight/shiki` createParser API'sine taşındı; grammar alias, lazy loading ve CR plaintext fallback `items/content/code-parser.test.ts` ile doğrulandı. Editor parser (`items/content/code-parser.ts`) yalnız editor ihtiyaç duyduğunda import edilir; Detail ortak highlighter'ı editor runtime'ı olmadan kullanır.
- Form onSubmit validator/error map, Tiptap snapshot validation'ının sahibidir; ikinci editor state veya ayrı submit error state yoktur. 20 anlamlı üst düzey Content limiti `capture.test.ts` ile, URL/Text/Code değer koruyan dönüşümleri ve geçersiz URL düzeltme/retry gerçek New Item route'unda doğrulandı.
- Dual-format clipboard (text/plain + text/html) browser paste regresyonu code/plain-paste whitespace korumasını ve normal rich HTML paste'i doğrular. Karma route testi mevcut text Copy ve code Copy kontrollerine ek olarak bold paragrafı kod, link, görsel, dosya ile aynı kayıt içinde saklar ve reload sonrası aynı biçimi doğrular; original byte ve Download/Inspect kontrolleri korunur.
- Son review doğrulaması: `bun run verify` Bun 1.4.5 ile geçti (31 Bun testi, production Chromium 29/29, development Chromium 29/29; bundle 675,303 / 696,320 gzip bytes). `bun run db:check` ve 0007 Squawk lint geçti. İzole PostgreSQL 16.15, memory-only S3 ve test auth kullanıldı; hedef PostgreSQL 18.7, gerçek R2 ve Google callback doğrulanmadı.

## Rich formatting follow-up

- `content/formatting.ts`, Tiptap TextStyle, TextAlign ve Highlight extension'ları ve strict Content v1 şeması ortak preset değerlerini tanımlar; eski v1 dokümanları migration gerektirmeden okunur. Toolbar/Detail aynı biçimleri kullanır; Markdown sunum-only özellikleri açıkça atlar.
- `content.test.ts` strict tipografi sözleşmesi, `quick-capture.spec.ts` gerçek owner route'unda heading, font, size, underline, renk/highlight, alignment, divider, zoom ve tablo satır/sütun değişikliklerini ve yeniden açılışı doğruladı. `bun run verify`: 32 Bun testi, production/development Chromium 30/30 ayrı ayrı; bundle 698,587 / 716,800 gzip bytes.
