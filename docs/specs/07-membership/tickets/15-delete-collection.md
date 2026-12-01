# 15: Collection alt ağacını etki bilgisiyle silme

**Spec:** [Üyelikleri Yönetme ve Koleksiyon Silme](../spec.md)

**What to build:** Kullanıcı silme etkisini görüp onaylayarak bir Collection alt ağacını ve ilgili üyelikleri kaldırabilsin. İlgili Item'lar ve diğer üyelikleri korunabilsin.

**Blocked by:** [14 — Seçili Membership'i kaldırma](../../07-membership/tickets/14-remove-membership.md)

**Status:** done

## Acceptance criteria

- [x] Onay öncesi etkilenen alt Collection ve Item sayıları gösterilir.
- [x] İptalde hiçbir şey değişmez; onayda ağaç ve ilgili Membership'ler kaldırılır.
- [x] Item ve diğer üyelikleri korunur; üyeliği kalmayan Active Item Inbox'ta görünür.

## Implementation and verification

- Collection/Space ekranındaki Delete Collection ayrı bir onay diyaloğu açar. Seçilen kök hariç alt Collection sayısı ve kök dahil tüm alt ağaçtaki benzersiz etkilenen Item sayısı gösterilir. Cancel veya Escape hiçbir değişiklik yapmaz.
- Owner oRPC `collections.deleteImpact` ve `collections.delete` işlemleri PostgreSQL recursive CTE ve transaction ile çalışır. Onaydan sonra yalnız alt ağaç ve ilgili Membership'ler silinir, Item kimliği/Content/dosyalar/diğer Membership'ler korunur. Etki sayıları değişirse işlem reddedilir ve güncel sayılarla yeniden onay istenir. Active ve üyeliksiz Item Inbox'a döner; Archived Item hariç kalır.
- Playwright, klavye, axe ve izole PostgreSQL testleri onay/iptal, benzersiz sayım, eşzamanlı değişiklik, korunacak içerik ve Lifecycle ayrımını doğruladı.
- Integration branch üzerinde son `bun run verify` geçti (Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint; 41 Bun test, 36 production ve 36 development Playwright test). PostgreSQL 18.7, gerçek Google OAuth ve R2 kullanılmadı.
