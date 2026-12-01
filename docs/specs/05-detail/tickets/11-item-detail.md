# 11: Karma Item ayrıntısı ve içerik alma

**Spec:** [Bir Kaydı Ayrıntılarıyla İnceleme ve İçeriğini Alma](../spec.md)

**What to build:** Kullanıcı karma Item'ın asıl içeriğini ve metadata'yı ayrıntıda görebilsin, doğru metni kopyalayabilsin veya saklanan dosyayı indirebilsin. URL tekrar uyarısından mevcut kaydı açabilsin.

**Blocked by:** [09 — Karma Item ve kaynak bilgisi kaydetme](../../04-capture/tickets/09-mixed-capture.md), [10 — Yinelenen kaynak URL uyarısı](../../04-capture/tickets/10-duplicate-source.md)

**Status:** done

## Acceptance criteria

- [x] Karma kayıt gerçek görsel, kod, saklanan dosyalar, Source, Membership, not, kullanım amacı/kapsamı ve zamanlarıyla açılır.
- [x] Varsa ajan açıklaması kişisel nottan ayrılır; harici link saklanan dosya olarak sunulmaz.
- [x] Metin kopyalanır ve saklanan dosyanın özgün baytları indirilir.
- [x] Klavye ile öncelikli ve diğer özellikler açılır; görsel ve metin erişilebilir sunulur.
- [x] Tekrar uyarısı doğru mevcut Item ayrıntısını açar; yetkisiz dosya isteği reddedilir.

## Implementation and verification

- Owner oturumuyla `/items/$itemId` üzerinden açılan Item detail, oRPC/Query ve Drizzle ile özgün sıralı Content, Source ve Collections servisinden güncel Membership yollarını okur. Kayıt sonrası **Open Item**, tekrar uyarısında seçilen eşleşmenin **Open existing** eylemi aynı kimlikli ayrıntıyı açar.
- Metin ve kod ayrı kopyalanır; Shiki özgün kodun üzerine görsel renklendirme uygular. Saklanan görsel native img ve lazy Lightbox + Zoom ile incelenir; dosyalar private R2 asset endpoint'inden özgün baytlarıyla indirilir. Inline yalnız doğrulanmış tarayıcı uyumlu raster görsellerde ve owner denetiminden sonra sunulur. Harici URL ayrı bağlantıdır; saklanan dosya değildir. Clipboard ve indirme hataları bildirilir.
- `0006_item_detail` migration'ı Description, Usage, Scope, Agent açıklaması/açıklama Origin'i ve Updated alanlarını ekler; eski kaydın Updated değeri Created'dan türetilir. Bu fazda kayıtlı metadata okunur, düzenleme ve Agent yazımı ilgili sonraki spec'lere aittir. Görsel/link içeriğinde Source, kod/dosya içeriğinde Usage/Scope öne çıkar; diğer metadata klavyeyle açılan **Other properties** bölümündedir.
- TDD ve iki eksenli code-review sonrası gerçek route testinde karma kayıt, Agent açıklaması, Source, Membership, Usage/Scope, Created/Updated değerleri, clipboard başarı/hatası, Lightbox klavye/focus ve erişilebilirlik, indirme baytları/hatası, duplicate navigation ve yetkisiz isteklerin reddi doğrulandı. Source projection/serialization capture ve detail arasında birleştirildi.
- Integration branch'te Bun 1.4.5, izole PostgreSQL 18.7 ve bellek içi S3-compatible endpoint ile `bun run verify` geçti (21 Bun test; production ve development'ta 20'şer Playwright test; 513494 gzip byte / 532480 bütçe). `bun run db:check` ve migration Squawk lint geçti. Canlı R2 ve gerçek Google OAuth kullanılmadı.
