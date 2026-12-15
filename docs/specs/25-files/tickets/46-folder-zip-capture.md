# 46: Klasör veya ZIP ile çok dosyalı Item kaydetme

**Spec:** [Çok Dosyalı İçeriği Özgün Yollarıyla Yeniden Kullanma](../spec.md)

**What to build:** Kullanıcı klasör veya ZIP içeriğini, atlanan öğeleri kaydetmeden önce görerek tek Item'a özgün göreli yolları ve baytlarıyla saklayabilsin.

**Blocked by:** [11B — Ortak Tiptap editörü ve New Item](../../05a-shared-editor/tickets/11b-shared-editor.md)

**Status:** done

## Acceptance criteria

- [x] Klasör ve aynı yapılı ZIP bırakıldığında alınacak içerik ve atlanan .git/, node_modules/, .DS_Store gibi dosyalar kaydetmeden önce gösterilir.
- [x] Kalan dosyalar özgün göreli yolları ve baytlarıyla tek Item'a kaydedilir.
- [x] Hata durumunda yarım kayıt başarı olarak görünmez.
- [x] Klasör/ZIP dosyaları sunucu diskine çıkarılmadan private R2'ye aktarılır; yerel fallback yapılmaz.
