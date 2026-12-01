# 09: Karma Item ve kaynak bilgisi kaydetme

**Spec:** [İçeriği Kütüphaneye Kaydetme](../spec.md)

**What to build:** Kullanıcı birden fazla içerik türünü, özgün dosya yollarını, kaynak bilgisi ve kişisel notunu tek Item'da saklayabilsin.

**Blocked by:** [08 — Tek içerikle hızlı kayıt](../../04-capture/tickets/08-quick-capture.md)

**Status:** done

## Acceptance criteria

- [x] Bir Item görsel, kod, metin, bağlantı ve birden fazla dosya taşır.
- [x] Dosya adları, göreli yollar, baytlar; kod dili, dosya adı ve kullanım bağlamı korunur.
- [x] URL, proje, commit veya doküman Source olarak, kişisel not ayrı alan olarak saklanır.
- [x] Klavyeyle kayıt yapılabilir; dosya hatası yarım başarılı kayıt gibi sunulmaz.


## Implementation and verification

- New Item içinde sıralı metin, kod, URL, görsel ve dosya parçaları, birden çok dosya seçme/drop/paste, kod dili/dosya adı/kullanım bağlamı, göreli dosya yolları, ayrı Source ve Notes alanları ile birden çok Membership desteklenir. TanStack Form taslak, doğrulama ve gönderimi; Query oRPC mutation'ını; react-dropzone ve shadcn bileşenleri dosya/dialog etkileşimini yönetir. Tek içerikli hızlı yakalamanın paste/drop → Save akışı korunur.
- `0005_capture` migration'ı Item Notes ve Source Project/Commit/Document alanlarını ve nullable Source URL alanını içerir. Mevcut kayıtlar korunur. Drizzle/PostgreSQL ile sıralı Content, Source ve Membership tek transaction'da yayımlanır; assets feature'ı özgün dosyaları hazırlayıp hata halinde temizler. Açık Source ve link Content URL'leri korunur; ticket 10'un duplicate guard'ı aynı transaction'da tüm URL'leri değerlendirir.
- TDD: gerçek oRPC / izole PostgreSQL ve private storage testinde önce karma giriş reddedildi; Playwright route testinde karma içerik ekleme denetimleri yoktu. Uygulama sonrası iki test de geçti. RPC testi ayrıca gerçek okunamayan dosya yüzünden hiçbir yarım Item/dosya kalmadığını, geçersiz Membership ve duplicate conflict sonrası hazırlanmış dosyaların temizlendiğini doğrular. Playwright iki farklı URL eşleşmesini, ayrı Item onayını ve hata sonrası yeniden uyarı ile tüm içeriğin korunduğunu, özgün dosyaların yetkili HTTP indirme ile byte bütünlüğünü doğrular.
- Bun 1.4.5, izole PostgreSQL 16.15 ve private storage ile birleşik 08/09/10 üzerinde `bun run verify` geçti: 10 Bun test, production ve development'ta 16'şar Playwright test, 300886 gzip byte (307200 bütçe). Drizzle schema kontrolü ve yeni migration Squawk lint geçti. PostgreSQL 18.7, S3 ve gerçek Google OAuth kullanılmadı. Klasör/ZIP hazırlama ve atlanan dosya önizlemesi ticket 46 kapsamındadır.

- Review düzeltmeleriyle Content kind seçimi, düzenlemede kod bağlamının korunması, hata sebebinin gösterilmesi ve yeniden doğrulama eklendi. Dosya metadata SHA-256/encoding ve Sharp görsel formatı/boyutlarıyla saklanır; özgün baytlar korunur. Birleşik review sonrası Bun 1.4.5 ve izole PostgreSQL 16.15/private storage ile `bun run verify` yeniden geçti: 16 Bun test, production ve development’ta 19’ar Playwright test, 302244 gzip byte (307200 bütçe). Drizzle schema ve Squawk kontrolleri geçti.

- Sonraki storage kararı: görsel ve dosya yüklemeleri private Cloudflare R2'ye yapılır; yerel disk staging veya fallback yoktur. Geçmişteki local-storage doğrulama notları tarihsel sonuçlardır. Güncel sözleşme [PRD §6.5](../../../PRD.md#65-içerik-ve-medya) ve [Tech Stack](../../../TECH-STACK.md) ile tanımlanır.
