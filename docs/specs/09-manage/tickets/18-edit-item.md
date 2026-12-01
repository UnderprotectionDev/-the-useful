# 18: Item içeriği ve özelliklerini düzenleme

**Spec:** [Kayıtları Düzenleme ve Yaşam Döngüsünü Yönetme](../spec.md)

**What to build:** Kullanıcı Item içeriğini, kaynak ve metadata'yı klavyeyle düzenleyebilsin. Aynı Item bütün üyeliklerinde güncellensin ve hedeflenmeyen bilgiler korunsun.

**Blocked by:** [13 — Item'ı birden çok Collection'a ekleme](../../07-membership/tickets/13-add-membership.md), [16 — Item'lar arası türü belirli ilişki kurma](../../08-relate/tickets/16-relationships.md)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Başlık, kısa açıklama, tür, Content, Source, not, Tag, kullanım amacı, kapsam ve uyumluluk değiştirilebilir.
- [ ] Klavyeyle düzenleme yapılır; güncel zaman ve değişiklikler tüm Membership'lerde aynı Item'da görünür.
- [ ] Hedeflenmeyen dosya, ilişki ve üyelikler korunur; kaydetme hatası anlaşılır.
- [ ] Yeni/değişen dosya baytları private R2 üzerinden kaydedilir; R2 hatasında yerel fallback olmadan önceki Item korunur.
