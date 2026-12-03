# 23: Ayrı onayla kalıcı silme

**Spec:** [Kayıtları Düzenleme ve Yaşam Döngüsünü Yönetme](../spec.md)

**What to build:** Kullanıcı Trash'teki Item'ı ayrı onayla kalıcı silebilsin, başvuruları temizlensin ve diğer Item'ların ortak dosyaları korunabilsin.

**Blocked by:** [21 — Item'ı Trash'e taşıma](../../09-manage/tickets/21-trash-item.md)

**Status:** done

## Acceptance criteria

- [x] Trash'teki Item ancak ayrı açık onayla kalıcı silinir; iptalde değişiklik olmaz.
- [x] Item, Membership ve Relationship başvuruları temizlenir.
- [x] Başka Item'ın kullandığı ortak dosyalar erişilebilir kalır.

## Implementation and verification

- Trash ayrıntısında Delete permanently ayrı, açık onay ister. Owner transaction Trashed Item ve referanslarını FK cascade ile kaldırır, current/retained asset adaylarını kilitler ve yalnız başka Item tarafından kullanılmayan asset metadata'larını siler. R2 cleanup commit sonrasında gerçekleşir; 0011 migration durable pending_asset_deletion tablosunu ekler ve başarısız temizlik Trash üzerinden yeniden denenebilir.
- İzole PostgreSQL/oRPC ortak current/retained dosyaları, eşzamanlı son referans silme, referansların kaldırılması, non-Trashed reddi ve cleanup retry davranışlarını doğruladı. Production/development Playwright iptalde kaydın korunmasını, başka onayla kaydın silinmesini ve yeniden yükleme sonrası pending cleanup tekrarını doğruladı.
- Integration branch üzerinde son `bun run verify` geçti (kod commit'i `84615f0`; Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint; 74 Bun test, 51 production ve 51 development Playwright test). Drizzle drift ve yeni 0009–0011 migration Squawk lint geçti. PostgreSQL 18.7 CI ortamı, gerçek Google OAuth ve R2 kullanılmadı. Standards ve Spec review bulguları kapatıldı.
