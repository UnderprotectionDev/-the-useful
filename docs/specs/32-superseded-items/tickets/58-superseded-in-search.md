# 58: Search ve Command Palette'te "Superseded by"

**Spec:** [Yerine Yenisi Geçen Item'ı Gösterme](../spec.md)

**What to build:** Kullanıcı Item'ı açmadan, arama sonucunda yerine yenisinin geçtiğini ve yenisinin adını görebilsin.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Yerine yenisi geçen Item'ın Search ve Palette satırı "Superseded by {başlık}" gösterir; birden çoksa ilkini ve "and N more" bilgisini verir.
- [ ] İlk gösterilen, spec'teki sıraya göre belirlenir; Trashed yerine geçen sayılmaz.
- [ ] Sonuç sırası, filtreler, sayaçlar, sayfalama ve varsayılan geçmiş kapsamı değişmez.
- [ ] Bilgi, sayfadaki bütün Item'lar için ortak arama okumasında birlikte alınır; her satır için ayrı istek atılmaz.
- [ ] Uzun başlık satırı taşırmaz, bilgi ekran okuyucuda anlaşılır.
- [ ] PRD §9.5 bu bilgiyi arama sonucu alanları arasında sayar.
