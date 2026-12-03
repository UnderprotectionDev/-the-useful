# 19: Item arşivleme

**Spec:** [Kayıtları Düzenleme ve Yaşam Döngüsünü Yönetme](../spec.md)

**What to build:** Kullanıcı bir Item'ı arşivleyerek olağan keşiften çıkarabilsin ve geçmiş içeriği dosyaları, ilişkileri ve durumlarıyla saklayabilsin.

**Blocked by:** [14 — Seçili Membership'i kaldırma](../../07-membership/tickets/14-remove-membership.md), [16 — Item'lar arası türü belirli ilişki kurma](../../08-relate/tickets/16-relationships.md)

**Status:** done

## Acceptance criteria

- [x] Item Archived olur; olağan liste/Inbox'tan çıkar, geçmiş görünümünde açılır.
- [x] Content, ilişkiler, dosyalar ve diğer durum eksenleri korunur.
- [x] Son üyeliği kaldırılan Archived Item Inbox'a girmez.

## Implementation and verification

- Item Detail Archive onayı, owner oRPC ve PostgreSQL transaction ile Lifecycle değerini Archived yapar; Revision ilerler. Archive görünümü kayıtları tek kimlikle açar. Content, dosya, Membership, Relationship, Stance, Maturity ve Validity korunur.
- İzole PostgreSQL/oRPC ve production/development Playwright, Archive erişimi, normal Collection/Inbox listelerinden çıkma, iptal, işlem hatası ve son Membership kaldırıldığında Inbox dışında kalma davranışlarını doğruladı.
- Integration branch üzerinde son `bun run verify` geçti (kod commit'i `84615f0`; Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint; 74 Bun test, 51 production ve 51 development Playwright test). Drizzle drift ve yeni 0009–0011 migration Squawk lint geçti. PostgreSQL 18.7 CI ortamı, gerçek Google OAuth ve R2 kullanılmadı. Standards ve Spec review bulguları kapatıldı.
