# 56: Item sayfasında Superseded uyarısı

**Spec:** [Yerine Yenisi Geçen Item'ı Gösterme](../spec.md)

**What to build:** Kullanıcı yerine yenisi geçen bir Item'ı açtığında, Validity ne olursa olsun yerine geçenleri görüp onlara geçebilsin.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Deprecated olmayan Item, gelen her `supersedes` ilişkisi için yerine geçeni bağlantısıyla gösterir; ilişki yoksa kart çıkmaz.
- [ ] Kartta varsa yerine geçenin Archived veya Deprecated durumu ve `scope` metni görünür; sıra spec'teki kurala uyar.
- [ ] Ajanın kurduğu ilişki "Added by {ad}" ile ayırt edilir.
- [ ] Trashed yerine geçen gösterilmez, geri yüklenince döner. İlişki kaldırılınca uyarı kaybolur ve Validity değişmez.
- [ ] Deprecated Item'da yerine geçen bilgisi bir kez yazılır; History notu bütün yerine geçenleri kapsar.
- [ ] Karşılıklı `supersedes` iki sayfada da doğru görünür.
- [ ] Kart klavyeyle kullanılır, dar ekranda ve uzun başlıkta taşmaz, axe kontrolünden geçer.
- [ ] PRD §6.7 uyarının ilişkiden türetildiğini ve durum eksenlerini değiştirmediğini söyler.
