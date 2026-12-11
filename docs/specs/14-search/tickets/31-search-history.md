# 31: Arşiv ve Deprecated geçmiş araması

**Spec:** [Kütüphanede Arama ve Geçmişi Bulma](../spec.md)

**What to build:** Kullanıcı Archived ve Deprecated Item'ları açık geçmiş filtreleriyle bulabilsin ve güncel kayıtlardan ayırabilsin. Trash ayrı görünümde kalsın.

**Blocked by:** [30 — Genel ve Collection kapsamlı arama](../../14-search/tickets/30-search.md)

**Status:** done

## Acceptance criteria

- [x] Olağan aramada Archived ve Deprecated Item'lar görünmez.
- [x] Açık geçmiş filtreleriyle ilgili kayıtlar durumlarıyla ayırt edilir.
- [x] Trash kayıtları her arama filtresinde hariç kalır.

## Implementation and verification

- Include archived ve Include deprecated birbirinden bağımsız URL filtreleri olarak çalışır. Normal sonuçlar Archived ve Deprecated kayıtları dışlar; her kombinasyonda Trash hariçtir. Sonuçlarda Lifecycle ve Validity etiketleri ayrı gösterilir.
- Gerçek PostgreSQL/oRPC testi dört geçmiş kombinasyonunu, state filtrelerini, kapsam ve Trash dışlamasını; Playwright klavyeyle geçmiş filtrelerini, durum etiketlerini, sayfalama resetini, URL/reload ve Archived ayrıntısı açmayı, Clear filters ve axe kontrollerini sınadı.
- Teslim kodu `f8762cc` üzerinde macOS ARM64, Bun 1.4.5, Node 24.23.0, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint ile entegrasyon dalında `bun run verify` geçti: lint/format, typecheck, Knip, 100 Bun testi, production build, gzip budget (872034 / 876544 byte), 60 production ve 60 development Playwright testi, Storybook build, 139 interaction ve 37 browser regression testi. Drizzle drift ve Squawk da aynı kod sürümünde geçti. PostgreSQL 18.7 CI, gerçek Google OAuth/R2 ve sonraki spec'e ait MCP istemcileri doğrulanmadı.
- 11.12.2026 manuel Zen QA'da Archive/Trash sonrası geçersiz kılınmış önbellek satırlarının kısa süre görünmesi yakalandı. Geciktirilmiş gerçek arama yanıtlı regression test önce başarısız oldu; Search yenileme sırasında stale satırları değil Loading gösterdiğinde geçti. Archive ve iki history filtresi açıkken Trash için ayrı kontroller geçer.
- Modal ve stale sonuç düzeltmesi `90e092b` kodunda izole PostgreSQL 16.15/S3 fixture ile `bun run verify` tamamen geçti: 100 Bun, 60 production, 60 development, 139 Storybook interaction ve 37 browser regression testi; client gzip 875216 / 876544 byte. Yeni migration yok.
