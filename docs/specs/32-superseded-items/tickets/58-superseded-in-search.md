# 58: Search ve Command Palette'te "Superseded by"

**Spec:** [Yerine Yenisi Geçen Item'ı Gösterme](../spec.md)

**What to build:** Kullanıcı Item'ı açmadan, arama sonucunda yerine yenisinin geçtiğini ve yenisinin adını görebilsin.

**Blocked by:** None (can start immediately)

**Status:** done

## Acceptance criteria

- [x] Yerine yenisi geçen Item'ın Search ve Palette satırı "Superseded by {başlık}" gösterir; birden çoksa ilkini ve "and N more" bilgisini verir.
- [x] İlk gösterilen, spec'teki sıraya göre belirlenir; Trashed yerine geçen sayılmaz.
- [x] Sonuç sırası, filtreler, sayaçlar, sayfalama ve varsayılan geçmiş kapsamı değişmez.
- [x] Bilgi, sayfadaki bütün Item'lar için ortak arama okumasında birlikte alınır; her satır için ayrı istek atılmaz.
- [x] Uzun başlık satırı taşırmaz, bilgi ekran okuyucuda anlaşılır.
- [x] PRD §9.5 bu bilgiyi arama sonucu alanları arasında sayar.
