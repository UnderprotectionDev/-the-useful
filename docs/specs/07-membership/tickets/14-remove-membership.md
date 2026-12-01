# 14: Seçili Membership'i kaldırma

**Spec:** [Üyelikleri Yönetme ve Koleksiyon Silme](../spec.md)

**What to build:** Kullanıcı bir Item'ın seçili üyeliğini kaldırabilsin ve son üyelik kaldırıldığında Active Item'ı Inbox'ta bulabilsin.

**Blocked by:** [13 — Item'ı birden çok Collection'a ekleme](../../07-membership/tickets/13-add-membership.md)

**Status:** done

## Acceptance criteria

- [x] Yalnız seçili üyelik kaldırılır; Content, dosyalar, diğer üyelikler korunur.
- [x] Son üyeliği kaldırılan Active Item Inbox'a döner.

## Implementation and verification

- Item Detail > Other properties > Membership bölümünde her Collection yolu için Remove from Collection bulunur. Owner oRPC işlemi yalnız belirtilen Item–Collection çiftini kaldırır; Content, dosyalar ve diğer Membership'ler korunur.
- Son Membership'in kaldırılması Active Item'ı türetilmiş Inbox'a döndürür; Archived Item Inbox'a girmez. Query önbelleği yenilenir; yenileme hatası Retry ile yazma tekrarlanmadan giderilebilir.
- Gerçek route ve oRPC/izole PostgreSQL testlerinde Item kimliği, Content, özgün dosya baytları, diğer Membership'ler ve Lifecycle ayrımı doğrulandı.
- Integration branch üzerinde son `bun run verify` geçti (Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint; 41 Bun test, 36 production ve 36 development Playwright test). PostgreSQL 18.7, gerçek Google OAuth ve R2 kullanılmadı.
