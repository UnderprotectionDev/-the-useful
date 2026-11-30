# 06: Collection alt ağacını taşıma

**Spec:** [Space ve Koleksiyon Ağacını Yönetme](../spec.md)

**What to build:** Kullanıcı bir Collection'ı alt ağacıyla geçerli hedefe taşıyabilsin. Döngü ve kardeş ad çakışması mevcut ağacı değiştirmeden reddedilsin.

**Blocked by:** [04 — İç içe Collection oluşturma](../../02-organize/tickets/04-subcollections.md)

**Status:** done

## Acceptance criteria

- [ ] Geçerli hedefe taşınan alt ağaç aynı kimlikleri ve varsa üyelikleri korur.
- [x] Space başka Collection altına taşındığında kök konumunu kaybeder.
- [x] Kendine/alt ağacına taşıma ve kardeş ad çakışması mevcut yapıyı değiştirmeden reddedilir.

## Implementation and verification

PostgreSQL/oRPC ve Playwright ile geçerli taşıma, kök konumunun değişmesi, alt ağaç kimlikleri, döngü ve çakışma reddi doğrulandı. Eşzamanlı karşılıklı taşımalardan yalnız biri başarılı oldu. Membership henüz mevcut olmadığından üyelik koruma koşulu bu fazda doğrulanamaz ve ilgili kriter Membership fazına kadar işaretsiz kalır; işlem yalnız parent kimliğini günceller.
