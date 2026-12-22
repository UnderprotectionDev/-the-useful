# 05: Space ve Collection yeniden adlandırma

**Spec:** [Space ve Koleksiyon Ağacını Yönetme](../spec.md)

**What to build:** Kullanıcı Space veya Collection adını kimliği, alt ağacı ve mevcut üyeliklerini koruyarak değiştirebilsin.

**Blocked by:** [04 — İç içe Collection oluşturma](../../02-organize/tickets/04-subcollections.md)

**Status:** done

## Acceptance criteria

- [x] Yeni ad yeniden açıldığında görünür ve kimlik, alt ağaç, varsa üyelikler korunur.
- [x] Kardeşle çakışan ad eski adı değiştirmeden reddedilir.

## Implementation and verification

PostgreSQL/oRPC ve Playwright ile ad değişikliği, kalıcı kimlik, alt ağaç ve çakışmada eski adın korunması doğrulandı. Entegrasyon testi ad değişikliğinden sonra Membership'lerin korunduğunu da doğrular; işlem yalnız Collection adını günceller.
