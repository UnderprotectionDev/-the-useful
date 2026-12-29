# 63: Pakette görsel yorumları

**Spec:** [Okunabilir Collection Paketi](../spec.md)

**What to build:** Kullanıcı veya paketi okuyan ajan, Region comment'ı doğru görsel ve bölgeyle eşleştirebilsin.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Yorumlar görsele göre gruplanır ve paketteki asıl görsele çalışan göreli bağlantı verir; bağlantı çok üyelikli Item'ın her kopyasında doğrudur.
- [ ] Aynı adlı iki görsel yollarıyla ayırt edilir.
- [ ] Bölge soldan, üstten, genişlik ve yükseklik yüzdeleriyle yazılır ve web'de çizilen bölgeyle aynı yeri gösterir.
- [ ] Yalnız güncel Content'teki görsellerin yorumları yer alır. Dosyası kayıp görselin yorumu korunur.
- [ ] Çok satırlı veya Markdown işareti içeren yorum dosyanın yapısını bozmaz; yorumsuz Item'da bölüm bulunmaz.
- [ ] `manifest.json` biçimi ve Library export'un Markdown çıktısı değişmez.
- [ ] PRD §12.2 ve TECH-STACK yeni bölümü anlatır.
