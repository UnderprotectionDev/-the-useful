# 56: Item sayfasında Superseded uyarısı

**Spec:** [Yerine Yenisi Geçen Item'ı Gösterme](../spec.md)

**What to build:** Kullanıcı yerine yenisi geçen bir Item'ı açtığında, Validity ne olursa olsun yerine geçenleri görüp onlara geçebilsin.

**Blocked by:** None (can start immediately)

**Status:** done

## Acceptance criteria

- [x] Deprecated olmayan Item, gelen her `supersedes` ilişkisi için yerine geçeni bağlantısıyla gösterir; ilişki yoksa kart çıkmaz.
- [x] Kartta varsa yerine geçenin Archived veya Deprecated durumu ve `scope` metni görünür; sıra spec'teki kurala uyar.
- [x] Ajanın kurduğu ilişki "Added by {ad}" ile ayırt edilir.
- [x] Trashed yerine geçen gösterilmez, geri yüklenince döner. İlişki kaldırılınca uyarı kaybolur ve Validity değişmez.
- [x] Deprecated Item'da yerine geçen bilgisi bir kez yazılır; History notu bütün yerine geçenleri kapsar.
- [x] Karşılıklı `supersedes` iki sayfada da doğru görünür.
- [x] Kart klavyeyle kullanılır, dar ekranda ve uzun başlıkta taşmaz, axe kontrolünden geçer.
- [x] PRD §6.7 uyarının ilişkiden türetildiğini ve durum eksenlerini değiştirmediğini söyler.
