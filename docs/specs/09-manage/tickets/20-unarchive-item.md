# 20: Arşivden aktife dönme

**Spec:** [Kayıtları Düzenleme ve Yaşam Döngüsünü Yönetme](../spec.md)

**What to build:** Kullanıcı Archived Item'ı Active yapıp geçerli üyeliğinde veya Inbox'ta tekrar görebilsin.

**Blocked by:** [19 — Item arşivleme](../../09-manage/tickets/19-archive-item.md)

**Status:** done

## Acceptance criteria

- [x] Archived Item yeniden Active yapılabilir.
- [x] Üyeliği varsa ilgili Collection'da, yoksa Inbox'ta görünür; diğer durum eksenleri korunur.

## Implementation and verification

- Archived Item ayrıntısındaki Unarchive, owner oRPC ile Lifecycle değerini Active yapar. Geçerli Membership varsa Collection, yoksa Inbox sorgusu kaydı tekrar gösterir. Bağımsız durum eksenleri ve ilişkiler korunur.
- İzole PostgreSQL/oRPC, üyelikli ve üyeliksiz Item'ların Active görünürlüğünü ve yetkiyi; production/development Playwright Archive üzerinden Unarchive ve Inbox dönüşünü doğruladı.
- Integration branch üzerinde son `bun run verify` geçti (kod commit'i `84615f0`; Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint; 74 Bun test, 51 production ve 51 development Playwright test). Drizzle drift ve yeni 0009–0011 migration Squawk lint geçti. PostgreSQL 18.7 CI ortamı, gerçek Google OAuth ve R2 kullanılmadı. Standards ve Spec review bulguları kapatıldı.
