# 18: Item içeriği ve özelliklerini düzenleme

**Spec:** [Kayıtları Düzenleme ve Yaşam Döngüsünü Yönetme](../spec.md)

**What to build:** Kullanıcı Item içeriğini, kaynak ve metadata'yı klavyeyle düzenleyebilsin. Aynı Item bütün üyeliklerinde güncellensin ve hedeflenmeyen bilgiler korunsun.

**Blocked by:** [13 — Item'ı birden çok Collection'a ekleme](../../07-membership/tickets/13-add-membership.md), [16 — Item'lar arası türü belirli ilişki kurma](../../08-relate/tickets/16-relationships.md)

**Status:** ready-for-agent

**Implementation note:** [05A ortak editör](../../05a-shared-editor/spec.md) ve sürümlü Content sözleşmesi yeniden kullanılır. Yeni bir Tiptap editörü veya ikinci Content formatı oluşturulmaz. Bu ticket mevcut Item güncellemesi, Revision/autosave ve CodeMirror ile ayrı kaynak dosyası düzenleme davranışlarını ekler.

## Acceptance criteria

- [ ] Başlık, kısa açıklama, tür, Content, Source, not, Tag, kullanım amacı, kapsam ve uyumluluk değiştirilebilir.
- [ ] New Item ile aynı 05A Tiptap editörü ve Content şeması kullanılır; mevcut Item yüklenirken biçim ve asset referansları korunur, güncelleme Revision/autosave akışından geçer.
- [ ] Saklanan ayrı kaynak dosyaları CodeMirror ile dosya bazında düzenlenebilir; dosya seçimi, undo/redo, encoding ve satır sonları korunur. Tiptap doküman içi codeblock aynı ortak editörde kalır.
- [ ] Klavyeyle düzenleme yapılır; güncel zaman ve değişiklikler tüm Membership'lerde aynı Item'da görünür.
- [ ] Hedeflenmeyen dosya, ilişki ve üyelikler korunur; kaydetme hatası anlaşılır.
- [ ] Yeni/değişen dosya baytları private R2 üzerinden kaydedilir; R2 hatasında yerel fallback olmadan önceki Item korunur.
