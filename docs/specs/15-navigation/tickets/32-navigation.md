# 32: Kütüphane başlangıcı ve klavye gezinmesi

**Spec:** [Kütüphanede Gezinme](../spec.md)

**What to build:** Kullanıcı başlangıç ekranından tüm temel kütüphane görünümlerine, hızlı kayda, aramaya ve seçili Item ayrıntısına klavyeyle ulaşabilsin.

**Blocked by:** [31 — Arşiv ve Deprecated geçmiş araması](../../14-search/tickets/31-search-history.md)

**Status:** done

## Acceptance criteria

- [x] Başlangıçtan tüm kayıtlar, Space/Collection, Inbox, Trash, arama ve hızlı kayıt klavye ile açılır.
- [x] Seçili Item ayrıntısına aynı akıştan ulaşılır ve odak anlamlı biçimde yönetilir.
- [x] Uygun ekranlar kimlik ve kapsamları koruyarak açılır.

## Implementation and verification

- All Items, owner oRPC ile tüm Library'deki Active Item'ları 24'lük sayfalarda, tekil Item kimliği ve Membership yollarıyla gösterir. Deprecated ayrı etiketlenir; Archived ve Trashed hariç kalır. Query, Item, Membership ve Collection değişiklikleri sonrası listeyi yeniler. Route ve sayfalama geçişlerinde odak başlığa, Search ve New Item iptal edildiğinde açan kontrole döner. New Item hedefi mevcut Collection kimliğinden türetilir; diğer sayfalarda Inbox'tır.
- Gerçek route Playwright testleri bütün temel hedeflere klavyeyle erişimi, doğrudan ve arama üzerinden aynı Item'ı açmayı, aynı adlı Collection'larda kapsamın kimlikle korunmasını, New Item hedefini, odak iadesini, sayfalamayı, çoklu Membership'in tek satır olmasını, Lifecycle kapsamını, axe ve oturumsuz erişim kontrolünü doğruladı. Geciktirilmiş gerçek All Items RPC yanıtıyla Archive sonrası eski satırın görünmesi ve sayfalama odak kaybı önce başarısız regresyon testleriyle gösterildi, sonra düzeltildi.
- Teslim kodu `5500f08` üzerinde macOS ARM64, Bun 1.4.5, Node 24.23.0, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint ile `bun run verify` kesintisiz geçti: lint/format, typecheck, Knip, 100 Bun testi, production build, gzip budget (878836 / 880640 byte), 65 production ve 65 development Playwright testi, Storybook build, 139 interaction ve 37 browser regression testi. Değişen CI workflow'unda actionlint ve offline zizmor da geçti. Standards (1 doğruluk, 1 kod kokusu değerlendirmesi) ve Spec (2 bulgu) incelemelerindeki bütün bulgular giderildi. İlk implementer koşusundaki karma capture development zaman aşımı entegrasyon dalında tekrarlanmadı. PostgreSQL 18.7 CI, gerçek Google OAuth ve R2 kullanılmadı; yeni migration veya dependency yok.
- Tech Stack uyum kontrolü sonrası `e45e0ba` ile All Items sayfalaması mevcut shadcn Pagination bileşenlerine bağlandı; Router URL geçişleri, Query ve klavye odağı korundu. Route tabanlı Collection erişimi ile daraltılabilir hiyerarşi/sürükle-bırak sorumlulukları [Tech Stack](../../../TECH-STACK.md#ui-ve-editör) ve Shared Shell tasarımına göre ayrıştırıldı; yeni dependency eklenmedi. Aynı izole ortamda `bun run verify` yeniden tamamen geçti (100 Bun, 65 production ve 65 development Playwright, 139 Storybook interaction, 37 browser regression; gzip 879048 / 880640 byte).
- Paper 03 ile All Items, Deprecated Item'ları ayrı listede ve sonsuz kaydırmayla gösterir; yukarıdaki etiket ve Pagination kayıtları o tarihteki durumu anlatır.
