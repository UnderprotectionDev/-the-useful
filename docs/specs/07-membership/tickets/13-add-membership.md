# 13: Item'ı birden çok Collection'a ekleme

**Spec:** [Üyelikleri Yönetme ve Koleksiyon Silme](../spec.md)

**What to build:** Kullanıcı aynı Item'ı birden fazla Space veya Collection'a ekleyebilsin ve tek kimliğiyle her konumda açabilsin.

**Blocked by:** [12 — Üyeliksiz aktif Item'ları Inbox'ta açma](../../06-inbox/tickets/12-inbox.md)

**Status:** done

## Acceptance criteria

- [x] Bir Item iki Space altındaki Collection'da aynı kimlikle görünür ve açılır.
- [x] Inbox'taki Item üyelik eklendiğinde Inbox'tan çıkar.
- [x] Aynı Membership ikinci kez kopyalanmaz.

## Implementation and verification

- Item Detail'deki doğrudan görünür Membership üzerinden mevcut Collection yolları görülür ve Add to Collection ile seçili hedef eklenir. Mevcut Membership tekrar seçilemez; Collection Items listesindeki bağlantılar aynı Item kimliğini açar.
- Owner oRPC `collections.addMembership` işleminde var olan benzersiz Membership anahtarı, transaction ve conflict-safe ekleme kullanılır; Inbox gerçek Membership satırlarından türetilir. Eşzamanlı tekrar eklemeler de tek Membership oluşturur.
- Gerçek route, oRPC/izole PostgreSQL, klavye ve axe kontrolleriyle kabul kriterleri doğrulandı. Başarısız Item/Collection yenilemesinde Retry yalnız veriyi yeniden okur, tamamlanan yazmayı tekrarlamaz.
- Integration branch üzerinde son `bun run verify` geçti (Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint; 41 Bun test, 36 production ve 36 development Playwright test). PostgreSQL 18.7, gerçek Google OAuth ve R2 kullanılmadı.
