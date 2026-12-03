# 18: Item içeriği ve özelliklerini düzenleme

**Spec:** [Kayıtları Düzenleme ve Yaşam Döngüsünü Yönetme](../spec.md)

**What to build:** Kullanıcı Item içeriğini, kaynak ve metadata'yı klavyeyle düzenleyebilsin. Aynı Item bütün üyeliklerinde güncellensin ve hedeflenmeyen bilgiler korunsun.

**Blocked by:** [13 — Item'ı birden çok Collection'a ekleme](../../07-membership/tickets/13-add-membership.md), [16 — Item'lar arası türü belirli ilişki kurma](../../08-relate/tickets/16-relationships.md)

**Status:** done

**Implementation note:** [05A ortak editör](../../05a-shared-editor/spec.md) ve sürümlü Content sözleşmesi yeniden kullanılır. Yeni bir Tiptap editörü veya ikinci Content formatı oluşturulmaz. Bu ticket mevcut Item güncellemesi, Revision/autosave ve CodeMirror ile ayrı kaynak dosyası düzenleme davranışlarını ekler.

## Acceptance criteria

- [x] Başlık, kısa açıklama, tür, Content, Source, not, Tag, kullanım amacı, kapsam ve uyumluluk değiştirilebilir.
- [x] New Item ile aynı 05A Tiptap editörü ve Content şeması kullanılır; mevcut Item yüklenirken biçim ve asset referansları korunur, güncelleme Revision/autosave akışından geçer.
- [x] Saklanan ayrı kaynak dosyaları CodeMirror ile dosya bazında düzenlenebilir; dosya seçimi, undo/redo, encoding ve satır sonları korunur. Tiptap doküman içi codeblock aynı ortak editörde kalır.
- [x] Klavyeyle düzenleme yapılır; güncel zaman ve değişiklikler tüm Membership'lerde aynı Item'da görünür.
- [x] Hedeflenmeyen dosya, ilişki ve üyelikler korunur; kaydetme hatası anlaşılır.
- [x] Yeni/değişen dosya baytları private R2 üzerinden kaydedilir; R2 hatasında yerel fallback olmadan önceki Item korunur.

## Implementation and verification

- Item Detail içindeki Edit Item ile Title, Description, Item type, Content, Source, Notes, Tags, Usage, Scope ve Compatibility düzenlenir. Ortak Tiptap Content v1 sözleşmesi korunur; Form alanları ve Pacer kuyruğu güncel Revision üzerinden sıralı autosave yapar. Çakışmada veya kaydetme hatasında taslak ekranda kalır.
- CodeMirror 6 metin kaynak dosyalarını ayrı sekmelerde düzenler; undo/redo, UTF-8/BOM, UTF-16 ve LF/CRLF korunur. Yeni dosyalar private R2 üzerinden immutable ID ile hazırlanır; başarısız aktarım önceki Content ve referansları değiştirmez. Kanonik asset metadata ve 20 ayrı dosya sınırı doğrulanır.
- Gerçek owner oRPC/izole PostgreSQL testleri metadata, Revision, Membership/Relationship ve hedeflenmeyen dosya bütünlüğünü, R2 aktarım hatasını ve retained referansları doğruladı. Playwright iki ortamda klavye, erişilebilirlik, autosave, stale conflict, CodeMirror sekmeleri, özgün baytlar, XML ve görünür Updated zamanını doğruladı.
- Integration branch üzerinde son `bun run verify` geçti (kod commit'i `84615f0`; Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint; 74 Bun test, 51 production ve 51 development Playwright test). Drizzle drift ve yeni 0009–0011 migration Squawk lint geçti. PostgreSQL 18.7 CI ortamı, gerçek Google OAuth ve R2 kullanılmadı. Standards ve Spec review bulguları kapatıldı.
