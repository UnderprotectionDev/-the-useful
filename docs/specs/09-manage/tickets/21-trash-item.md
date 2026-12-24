# 21: Item'ı Trash'e taşıma

**Spec:** [Kayıtları Düzenleme ve Yaşam Döngüsünü Yönetme](../spec.md)

**What to build:** Kullanıcı Active ya da Archived Item'ı Trash'e alabilsin. Önceki Lifecycle ve bağlı içerik geri yüklemeye hazır saklansın.

**Blocked by:** [19 — Item arşivleme](../../09-manage/tickets/19-archive-item.md)

**Status:** done

## Acceptance criteria

- [x] Active ve Archived Item Trash'e taşınabilir; önceki Lifecycle saklanır.
- [x] Kayıt normal liste ve Inbox'tan kalkar, yalnız kullanıcı Trash görünümünde erişilebilir.
- [x] Dosyalar, üyelik ve ilişki bilgileri geri yükleme için korunur.

## Implementation and verification

- Active ve Archived Item aynen korunarak Move to Trash ile onay sormadan Trashed olur ve Undo sunulur. 0009 migration önceki Lifecycle alanını/kısıtını ekler. Normal Item detail ve keşif yerine ayrı owner Trash listesi ve ayrıntı route'u vardır; Membership ve Relationship bilgileri ile dosyalar geri yükleme için korunur.
- İzole PostgreSQL/oRPC, iki önceki Lifecycle ve bağlı içerik/durum korunmasını; production/development Playwright iki Trash geçişini, onayı ve yalnız Trash üzerinden açmayı doğruladı.
- Integration branch üzerinde son `bun run verify` geçti (kod commit'i `84615f0`; Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint; 74 Bun test, 51 production ve 51 development Playwright test). Drizzle drift ve yeni 0009–0011 migration Squawk lint geçti. PostgreSQL 18.7 CI ortamı, gerçek Google OAuth ve R2 kullanılmadı. Standards ve Spec review bulguları kapatıldı.
