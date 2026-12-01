# 12: Üyeliksiz aktif Item'ları Inbox'ta açma

**Spec:** [Inbox’taki Kayıtları Görme](../spec.md)

**What to build:** Kullanıcı hiçbir Collection üyeliği olmayan Active Item'larını Inbox'ta bulup ayrıntılarını açabilsin.

**Blocked by:** [11B — Ortak Tiptap editörü ve New Item](../../05a-shared-editor/tickets/11b-shared-editor.md)

**Status:** done

## Acceptance criteria

- [x] Üyelik seçmeden kaydedilen Active Item Inbox'ta görünür ve açılır.
- [x] Space/Collection üyeliği olan Item Inbox'ta görünmez.
- [x] Inbox üyelikten türetilir; ayrı durum veya onay gerektirmez.

## Implementation and verification

- Owner oturumuyla Library navigation üzerinden `/inbox` açılır. Item başlığı mevcut `/items/$itemId` ayrıntı route'una bağlanır. New Item ve hızlı paste/drop mevcut capture akışını kullanır.
- `items.inbox` oRPC procedure'ı, Drizzle ile owner'a ait Active Item'ları Collections servisinin Membership yokluğu koşuluyla sorgular. Space/Collection üyeliği, Archived/Trashed Lifecycle ve diğer owner kayıtları sonuç dışında kalır. Ayrı Inbox durumu, onay adımı, veri tabanı migration'ı veya bağımlılık yoktur.
- TanStack Query, başarılı capture sonrası Inbox'ı yeniler. Boş sonuç, ilk yükleme hatası ve yenileme hatası ayrılır; Retry kaydetme işlemini tekrarlamadan listeyi yeniler.
- TDD ile gerçek owner route'u, oRPC, izole PostgreSQL, klavye ve axe kontrolleri doğrulandı. İki eksenli code review: Standards 0 bulgu, Spec 1 yenileme hatası; regresyon testi eklenerek düzeltildi.
- Integration branch'te Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint ile `bun run verify` geçti (33 Bun test, 33 production ve 33 development Playwright test; 705872 gzip byte / 716800 bütçe). PostgreSQL 18.7 yerelde bulunmadığından bu sürümle doğrulama yapılmadı; gerçek Google OAuth ve R2 kullanılmadı.
