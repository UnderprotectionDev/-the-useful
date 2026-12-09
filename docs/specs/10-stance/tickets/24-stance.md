# 24: Kullanıcı Stance belirleme

**Spec:** [Kullanıcı Tutumunu Belirleme](../spec.md)

**What to build:** Kullanıcı Item type ve durum eksenlerinden bağımsız kendi Stance değerlendirmesini açıkça belirleyebilsin.

**Blocked by:** [18 — Item içeriği ve özelliklerini düzenleme](../../09-manage/tickets/18-edit-item.md)

**Status:** done

## Acceptance criteria

- [x] Reference ve Principle başlangıçta Unspecified görünür.
- [x] Kullanıcı tüm desteklenen tutumları seçebilir; Avoid ve kapsamı belirli Rule ayırt edilir.
- [x] Tür, Maturity ve Validity değişmez; diğer işlemler kendiliğinden Stance belirlemez.

## Implementation and verification

- Edit Item içindeki Stance alanı altı değeri mevcut Revision kontrollü owner oRPC ve autosave akışıyla kaydeder. Item Detail, Unspecified değerini nötr metin, seçilen değerleri Badge, Rule değerini belirgin çerçeve ve kapsamıyla gösterir. Mevcut PostgreSQL alanları yeniden kullanıldığı için migration gerekmez.
- Gerçek PostgreSQL/oRPC testleri tüm Stance değerlerini, temizlemeyi, owner dışı isteğin reddini, Revision çakışmasını, durum eksenlerinin bağımsızlığını ve not, üyelik, arşiv ve başlık düzenleme ile türetme işlemlerinin Stance üretmemesini doğruladı. Ajan katkısı, region comment ve teknik doğrulama yolları henüz yok; bu yolların Stance üretmediği kontrolü ilgili fazlarda eklenir. Production ve development Playwright, Reference ve Principle kayıtlarının Unspecified başlamasını, Avoid ve kapsamlı Rule ayrımını, kalıcılığı ve erişilebilirliği doğruladı.
- Integration branch üzerinde `bun run verify` ve `bun run db:check` geçti (kod commit'i `190537e`; Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint; 82 Bun test, 53 production ve 53 development Playwright test, 139 Storybook interaction ve 36 Storybook browser regression testi). Başlangıçta da başarısız olan iki hızlı kayıt testindeki eski gizli toast seçicileri düzeltildi. Standards incelemesindeki Badge bulgusu kapatıldı; Spec incelemesinde bulgu yok. PostgreSQL 18.7 CI ortamı, gerçek Google OAuth ve R2 kullanılmadı.
- Sonraki arayüz düzeltmeleri (Stance kartı başlığı, liste satırı ve editör görünümü) `190537e` sonrasında yapıldı. Bunlar için yalnız `bun run check`, `bun run typecheck` ve `bun run knip` çalıştırıldı; tam `bun run verify` yeniden çalıştırılmadı.
