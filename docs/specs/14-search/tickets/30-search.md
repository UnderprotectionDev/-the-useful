# 30: Genel ve Collection kapsamlı arama

**Spec:** [Kütüphanede Arama ve Geçmişi Bulma](../spec.md)

**What to build:** Kullanıcı Library genelinde veya Collection kapsamında saklanan metin ve metadata ile kısa, tekil sonuçlar bulabilsin, kapsam ve filtreleri klavyeyle değiştirebilsin.

**Blocked by:** [24 — Kullanıcı Stance belirleme](../../10-stance/tickets/24-stance.md), [25 — Raw ve Reviewed inceleme durumunu yönetme](../../11-maturity/tickets/25-maturity.md), [29 — Collection galeri, liste ve varsayılan görünüm](../../13-browse/tickets/29-browse.md)

**Status:** done

## Acceptance criteria

- [x] Başlık, Collection adı, açıklama, Tag, saklanan metin/kod, metinsel dosya adı ve Source ile arama sonuç verir.
- [x] Kapsam varsayılan alt Collection'ları içerir; yalnız doğrudan üyelik seçilebilir ve aynı Item tek kez döner.
- [x] Tür, Collection, Origin ve durum eksenleriyle filtrelenebilir; sonuç ayırt edici metadata içerir.
- [x] Klavye ile arama, sonuç açma ve boş sorgu sonrası kapsam/sorgu değiştirme yapılır; büyüyen veri kullanılabilir kalır.

## Implementation and verification

- Owner oRPC ve gelecekteki MCP için ortak domain işlemi; PostgreSQL FTS/trigram GIN indeksleri kanonik Item, Collection, Source ve metinsel asset adı alanlarını arar. Alt ağaç ve doğrudan üyelik, Item kimliğiyle tekilleştirme, filtreler, 24'lük sayfalar, kısa özet/thumbnail ve Collection yolları uygulanır. 0014 eski Source metadata JSONB string biçimini de düzeltir.
- Gerçek PostgreSQL/oRPC testleri bütün arama alanlarını, Türkçe normalizasyonu, kapsam ve durum filtrelerini, önizleme, dosya gövdesi/URL sayfa metni dışlaması, sayfalamayı, değişiklikten sonra indeks güncelliğini ve yetki hatalarını sınadı. Playwright gerçek route'ta klavyeyle arama/sonuç açma, kapsam değiştirme, boş ve hata durumları, Retry, sayfalama, thumbnail, axe ve mutation sonrası önbelleği sınadı.
- Standards (1 belgelenmiş sapma, 2 iyileştirme önerisi) ve Spec (1 normalizasyon hatası, 1 test kapsamı eksikliği) bulguları giderildi.
- Teslim kodu `f8762cc` üzerinde macOS ARM64, Bun 1.4.5, Node 24.23.0, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint ile entegrasyon dalında `bun run verify` geçti: lint/format, typecheck, Knip, 100 Bun testi, production build, gzip budget (872034 / 876544 byte), 60 production ve 60 development Playwright testi, Storybook build, 139 interaction ve 37 browser regression testi. Drizzle drift ve Squawk da aynı kod sürümünde geçti. PostgreSQL 18.7 CI, gerçek Google OAuth/R2 ve sonraki spec'e ait MCP istemcileri doğrulanmadı.
- 11.12.2026 manuel Zen QA sonrasında Search mevcut ekranın üzerinde modal olarak açılır; Library ve Collection girişleri ayrı kapsam seçer, filtre/sayfa URL'de kalır. Escape açan kontrole odağı geri verir, sonuç açmak modalı kapatır. Eski /search bağlantıları Library üzerinde aynı aramayı açar. Playwright bunu ve axe kontrolünü doğruladı.
- Modal ve stale sonuç düzeltmesi `90e092b` kodunda izole PostgreSQL 16.15/S3 fixture ile `bun run verify` tamamen geçti: 100 Bun, 60 production, 60 development, 139 Storybook interaction ve 37 browser regression testi; client gzip 875216 / 876544 byte. Yeni migration yok.
- Paper 09 ile Search yeniden tam sayfa `/search` route'una taşındı; yukarıdaki modal kayıtları o tarihteki durumu anlatır. Güncel karar [Tech Stack](../../../TECH-STACK.md) ve [09 · Search](../../../design/pages/09-search.md) sayfasındadır.
- 23.12.2026: Rail'deki Search, "Search in {Collection}" ve breadcrumb araması tam sayfaya gitmek yerine Command Palette'i açar; `/search` View all results ile ulaşılan ikinci adımdır. `bun run verify` adımları izole PostgreSQL 16.15 ve bellek içi S3 ile ayrı ayrı çalıştırıldı: check, typecheck, Knip, 203 Bun testi, build, bundle (1530857 / 1530880 gzip byte), 139 Storybook interaction ve 37 browser testi geçti. Production E2E'de 164 testin 163'ü, development E2E'de 163 testin 161'i ilk koşuda geçti. Yoğun makine yükünde zaman aşımına uğrayan üç test (Restore to Archived, Agent usage guide, Item edit) tekrar koşularında geçti.
