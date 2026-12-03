# 22: Trash'ten önceki duruma geri yükleme

**Spec:** [Kayıtları Düzenleme ve Yaşam Döngüsünü Yönetme](../spec.md)

**What to build:** Kullanıcı Trash'teki Item'ı önceki Lifecycle'a, hâlen geçerli üyelikleri, ilişkileri ve dosyalarıyla geri yükleyebilsin.

**Blocked by:** [15 — Collection alt ağacını etki bilgisiyle silme](../../07-membership/tickets/15-delete-collection.md), [21 — Item'ı Trash'e taşıma](../../09-manage/tickets/21-trash-item.md)

**Status:** done

## Acceptance criteria

- [x] Active veya Archived Item kendi önceki durumuna geri döner.
- [x] Hâlen geçerli üyelikler, ilişkiler, dosyalar korunur; artık bulunmayan hedefler tekrar oluşturulmaz.
- [x] Üyeliksiz Active kayıt Inbox'a, Archived kayıt arşive döner.

## Implementation and verification

- Restore Item onayı önceki Lifecycle ve güncel Membership bilgisini gösterir. Owner işlemi Trashed Item'ı önceki Active/Archived değerine atomik geri döndürür; Revision ilerler, önceki değer temizlenir. Geçersiz hedefler FK cascade sonrası yeniden yaratılmaz.
- İzole PostgreSQL/oRPC ve production/development Playwright önceki Active/Archived duruma dönüş, halen geçerli Membership/Relationship/dosyalar, kaldırılan Collection hedefleri, iptal, hata ve Inbox/Archive görünürlüğünü doğruladı.
- Integration branch üzerinde son `bun run verify` geçti (kod commit'i `84615f0`; Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint; 74 Bun test, 51 production ve 51 development Playwright test). Drizzle drift ve yeni 0009–0011 migration Squawk lint geçti. PostgreSQL 18.7 CI ortamı, gerçek Google OAuth ve R2 kullanılmadı. Standards ve Spec review bulguları kapatıldı.
