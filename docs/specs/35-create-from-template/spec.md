# Şablondan Yeni Item Oluşturma

**Status:** ready-for-agent

## Problem Statement

Karar veya Sistem şablonumu doldurunca yalnız düz metin kopyalayabiliyorum. Başlıklar, tablolar ve listeler kayboluyor; sonra ayrı bir Item açıp biçimi yeniden kurmam gerekiyor.

## Solution

Kullanıcı şablonu doldurup Create Item der. Şablonun biçimini koruyan, düzenlenebilir bir taslak açılır. Kaydedince ayrı bir Item oluşur, şablon değişmez. Yeni Item hangi şablondan geldiğini gösterir.

## User Stories

1. Kütüphane sahibi olarak doldurduğum şablondan doğrudan Item açmak istiyorum. Böylece kopyalayıp yapıştırmayayım.
2. Kütüphane sahibi olarak başlık, tablo, liste ve biçimin korunmasını istiyorum. Böylece sayfayı yeniden düzenlemeyeyim.
3. Kütüphane sahibi olarak kaydetmeden önce taslağı düzenlemek istiyorum. Böylece uzun metni rahat yazayım.
4. Kütüphane sahibi olarak yeni Item'ın Collection'ını seçmek istiyorum. Böylece doğru oyuna gitsin.
5. Kütüphane sahibi olarak yeni Item'ın Note olarak başlamasını istiyorum. Böylece yanlışlıkla yeni bir şablon oluşmasın.
6. Kütüphane sahibi olarak şablonun Tag, Source ve durumlarının kopyalanmamasını istiyorum. Böylece yeni Item yanlış bilgi taşımasın.
7. Kütüphane sahibi olarak yeni Item'ın hangi şablondan geldiğini görmek istiyorum. Böylece kaynağına dönebileyim.
8. Kütüphane sahibi olarak şablonu sonradan değiştirince eski Item'larımın aynı kalmasını istiyorum. Böylece yazdıklarım bozulmasın.
9. Kütüphane sahibi olarak kod, görsel ve dosya içeren şablonu da kullanmak istiyorum. Böylece örneklerim yeni Item'a gelsin.
10. Kütüphane sahibi olarak kayıt başarısız olursa taslağımı kaybetmemek istiyorum. Böylece yeniden deneyebileyim.
11. Kütüphane sahibi olarak yalnız metni kopyalamaya devam edebilmek istiyorum. Böylece prompt şablonlarım bugünkü gibi çalışsın.

## Implementation Decisions

- **Giriş:** Reusable Part şablonunun Item sayfasında mevcut Copy eyleminin yanında **Create Item**. Varsayılanı olmayan bir değişken boşken, Copy gibi kapalıdır. Command Palette değişmez.
- **Doldurma:** mevcut şablon sözleşmesi geçerlidir. Değer değişkenin yerine düz metin olarak girer, ilk karakterinin biçimini alır, yeniden ayrıştırılmaz. `\{{name}}` düz `{{name}}` olur. Aynı ad bütün belgede tek değerdir ve ilk açık varsayılan geçerlidir. Copy'nin çıktısı ve hedef başına davranışı değişmez.
- **Karma Content:** kod, görsel, dosya veya bağımsız bağlantı da içeren şablonda Create Item, belgedeki değişkenleri bir kez soran tek bir form açar. Bu bloklar değişmeden taşınır. Kod içinde değişken varsa doldurulmayacağı formda söylenir.
- **Taslak:** mevcut Derive Item çalışma alanı, doldurulmuş belgeyle açılır. Başlık şablonun başlığıyla önerilir ve düzenlenebilir. Item type **Note** başlar ve değiştirilebilir; mevcut Derive Item'ın Recipe varsayılanı değişmez.
- **Destination** boş başlar; seçilmezse Item Inbox'ta görünür. Şablonun Membership'leri önerilmez, çünkü şablon genellikle kendi Collection'ında durur.
- **Kopyalanmayanlar:** Tag, Source, Notes, Description, Usage, Scope, Compatibility, Stance, Maturity, Validity, doğrulama, Pin, Region comment ve ilişkiler. Yeni Item olağan kullanıcı kaydı gibi Active ve Raw başlar.
- **Köken:** kayıtta `derived from` ilişkisi şablona kurulur ve olağan ilişki gibi kaldırılabilir. Canlı bağ yoktur; iki Item'ın sonraki düzenlemeleri birbirini etkilemez.
- **Bağımsız bağlantılar:** Capture, bağlantı bloklarını Source yapar ve aynı URL için uyarır. Şablondan taşınan bağlantılar Source oluşturmaz ve bu uyarıyı tetiklemez. Kullanıcının taslakta eklediği bağlantılar mevcut kurala uyar.
- **Dosyalar:** şablonun dosyaları yeniden yüklenmez ve R2'de kopyalanmaz; yeni Item aynı özgün dosyaya kendi bağıyla başvurur. Sunucu, aynı transaction içinde yalnız istekteki kaynak şablonun güncel veya saklanan dosyalarına izin verir. Başka Item'ın veya owner'ın dosya kimliği reddedilir. Şablon kalıcı silinse de yeni Item'ın dosyası kalır.
- **Sınırlar:** Capture'ın 20 Content sınırı şablondan gelen taslakta üst düzey blok sayısına uygulanmaz; aksi hâlde uzun şablon kaydedilemez. Yeni yüklenen dosyaların sayı ve boyut sınırları aynen geçerlidir.
- **Yayın:** mevcut atomik Capture ve taslak kimliği kullanılır. Item, Content, dosya bağları, Membership ve ilişki birlikte oluşur. Aynı gönderimin tekrarı aynı Item'ı döndürür; şablonu yeniden kullanmak yeni Item açar.
- **Şablon değişirse:** kullanıcı doldurduğu ve gördüğü taslağı kaydeder; şablonun sonraki Revision'ı kaydı durdurmaz. Şablon Trashed veya kalıcı silinmişse kayıt oluşmaz, taslak ekranda kalır ve neden söylenir.
- Şablonun Content'i ve Revision'ı değişmez.

## Testing Decisions

- En yüksek test sınırı web akışıdır: doldur, taslağı düzenle, kaydet, yeni Item'ı aç. Mevcut template-detail senaryosu genişletilir. Atomiklik, dosya sahipliği ve kalıcı silme sonrası dosya koruması izole PostgreSQL integration testinde Capture sözleşmesi üzerinden doğrulanır.
- Belge doldurma kuralı, mevcut şablon testleri gibi girdi ve çıktı belgesiyle sınanır.
- Copy ve Palette'in mevcut testleri değişmeden geçmelidir.

### Kabul senaryoları

- Başlık, liste, tablo ve yarısı kalın bir değişken içeren Sistem şablonu doldurulur; taslağa metin eklenir, Collection seçilir ve kaydedilir. Yeni Note aynı biçimi taşır, şablona bağlıdır, Tag ve Source taşımaz.
- Görsel ve PDF içeren şablondan Item açılır, şablon kalıcı silinir. Yeni Item'ın dosyaları açılmaya devam eder.

## Out of Scope

- Var olan Item'a şablon uygulama, şablona canlı bağ, yeni alan türleri, koşul, döngü, şablon galerisi.
- Command Palette'ten Create Item, ajana yeni araç (ajan şablonu bugün okuyup Item oluşturabilir).
- Hazır oyun şablonlarını ürüne ekleme; bunlar kullanıcının Library içeriğidir.

## Further Notes

- PRD izlenebilirliği: FR-05, FR-12, FR-34 · V-17. Uygulama sırasında PRD §6.8 ve FR-34, TECH-STACK'teki Şablon sözleşmesi ve Capture sınırları güncellenir. [PRD](../../PRD.md) · [GLOSSARY](../../../GLOSSARY.md) · [TECH-STACK](../../TECH-STACK.md).
- Tasarım: onaylı 13.1 ve 06.3 ekranlarının yeni durumlarıdır.
- Ticket'lar: [64](tickets/64-create-from-text-template.md), [65](tickets/65-create-from-mixed-template.md).
