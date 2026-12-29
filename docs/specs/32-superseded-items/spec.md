# Yerine Yenisi Geçen Item'ı Gösterme

**Status:** ready-for-agent

## Problem Statement

Bir kararımın yerine yenisini yazıp ikisini `supersedes` ile bağladığımda eski Item hâlâ güncel görünüyor. Uyarı yalnız eski Item Deprecated ise çıkıyor. Ben veya ajan aramada eski kararı bulup ona göre çalışabiliyoruz.

## Solution

Yerine yenisi geçen Item, kendi sayfasında, aramada ve ajanın okuduğu sonuçlarda bunu açıkça söyler ve yenisini gösterir. Uyarı ilişkiden otomatik çıkar. Eski Item'ı Deprecated yapmak kullanıcıya önerilir ve ancak onunla gerçekleşir. İlişkiyi ajan kurduysa bu görünür.

## User Stories

1. Kütüphane sahibi olarak eski kararı açtığımda yerine geçeni görmek istiyorum. Böylece eskisine göre çalışmayayım.
2. Kütüphane sahibi olarak uyarıdan yeni Item'a geçmek istiyorum. Böylece aramak zorunda kalmayayım.
3. Kütüphane sahibi olarak birden çok yerine geçeni görmek istiyorum. Böylece ikiye bölünen bir kararın parçasını kaçırmayayım.
4. Kütüphane sahibi olarak yeni kararın `scope` bilgisini uyarıda görmek istiyorum. Böylece yalnız bir sürüm için geçerli kararı genel sanmayayım.
5. Kütüphane sahibi olarak ajanın kurduğu ilişkiyi kendi kararımdan ayırt etmek istiyorum. Böylece ajanın görüşünü onaylamış sayılmayayım.
6. Kütüphane sahibi olarak ilişkiyi kurunca eski Item'ı Deprecated yapmam önerilsin istiyorum. Böylece ikinci adımı unutmayayım.
7. Kütüphane sahibi olarak öneriyi reddedebilmek istiyorum. Böylece başka kapsamda geçerli karar aramada kalsın.
8. Kütüphane sahibi olarak Deprecated yapmanın doğrulamaya ve ajan düzeltmesine etkisini önceden görmek istiyorum. Böylece sonucu bilerek onaylayayım.
9. Kütüphane sahibi olarak arama ve Command Palette sonuçlarında "Superseded by" bilgisini görmek istiyorum. Böylece Item'ı açmadan doğru sonucu seçeyim.
10. Kütüphane sahibi olarak ajanın aramada, Collection açarken ve Item okurken aynı bilgiyi almasını istiyorum. Böylece eski kararı uygulamasın.
11. Kütüphane sahibi olarak ilişkiyi kaldırınca uyarının kaybolmasını istiyorum. Böylece yanlış bağı kolayca düzelteyim.

## Implementation Decisions

- **Yerine geçen (successor):** hedefi bu Item olan `supersedes` ilişkisinin kaynağıdır. Mevcut Relationship kayıtlarından okuma sırasında hesaplanır; şema değişmez, yeni durum saklanmaz.
- Uyarı Validity, Lifecycle ve Maturity değerlerini değiştirmez ([ADR-0002](../../adr/0002-bagimsiz-durum-eksenleri.md)). Yalnız doğrudan yerine geçenler gösterilir. Zincir izlenmez ve "en son geçerli" seçilmez.
- Karşılıklı `supersedes` ilişkisi PRD §6.7 gereği geçerlidir. İki Item da diğerini yerine geçen olarak gösterir.
- Trashed yerine geçen hiçbir yüzeyde görünmez ve sayılmaz; geri yüklenince döner. Archived ve Deprecated yerine geçen, durumu yazılarak gösterilir.
- **Sıra:** önce Active ve Deprecated olmayanlar, sonra diğerleri; her grupta başlık, sonra kimlik.
- **Item sayfası:** mevcut assessment notice bileşeninin yeni durumu olarak "Superseded" kartı. Her yerine geçen için bağlantı, varsa durumu, varsa `scope` metni ("Applies to") ve ajan kökenliyse "Added by {ad}" gösterilir. Deprecated kartındaki "Use … instead" satırı bu karta taşınır, bilgi iki kez yazılmaz. History'deki "Superseded by" notu da bütün yerine geçenleri kapsar.
- **Deprecated önerisi:** kullanıcı `supersedes` ilişkisini kaydettikten sonra, eski Item Deprecated veya Trashed değilse onay diyaloğu açılır: "Mark as Deprecated" ve "Keep as is". Diyalog, işlem hangi Item'ın sayfasından başlatılmış olursa olsun eski Item'ı adıyla belirtir. Aynı eylem Superseded kartında da bulunur; böylece atlanan veya ajanın kurduğu ilişki için de kullanılabilir.
- Onay metni Deprecated Item'ın varsayılan aramadan çıkacağını söyler. Item Verified ise güncel doğrulamanın geçmişe taşınacağını ve Deprecated geri alınınca kendiliğinden dönmeyeceğini, ajan tarafından düzeltilebilir durumdaysa bunun kapanacağını ekler.
- Mevcut Validity işlemi ve Revision kontrolü kullanılır. İlişki ile Validity ayrı işlemlerdir: Deprecated adımı başarısız olursa ilişki kalır. Revision değişmişse güncel durum yüklenir ve kullanıcı yeniden onaylar.
- **Arama:** ortak arama okuması her Item sonucuna yerine geçen özetini ekler. Search ve Command Palette satırı "Superseded by {başlık}" ve fazlası için "and N more" gösterir. Sıralama, filtre, sayaç ve varsayılan kapsam değişmez.
- **MCP:** `search_library` ve `open_collection` Item özetleri `supersededBy` (en çok 3 kayıt) ve `supersededByCount` alır. `read_item` bütün yerine geçenleri `supersededBy` içinde verir. Kayıt alanları: `id`, `title`, `scope` (en çok 200 karakter), `lifecycle`, `validity` ve ilişkinin `origin` değeri. Yerine geçen yoksa liste boş, sayı 0'dır. Mevcut `relationships` alanı değişmez.
- Ajan kullanım rehberi ve araç açıklamaları şunu söyler: yerine geçeni de oku, `scope` değerlerini görevle karşılaştır, ajan kökenli ilişkiyi kullanıcı kararı sayma, çelişki sonucu etkiliyorsa kullanıcıya sor.
- Ajanın yazma yetkisi değişmez ([ADR-0003](../../adr/0003-ajan-yazma-siniri.md)). Ajan bugünkü gibi yeni Item'la `supersedes` kurabilir, Validity değiştiremez.

## Testing Decisions

- Testler dışarıdan görülen sonucu doğrular: Item sayfası, arama sonucu ve MCP yanıtı. Yeni test sınırı açılmaz.
- Web davranışı mevcut Item detail, search ve palette Playwright senaryolarının; ajan davranışı agent-search, agent-collections ve agent-access senaryolarının yanına eklenir. Sıra, Trash ve sahiplik kuralları izole PostgreSQL integration testinde doğrulanır.
- Erişilebilirlik mevcut axe ve klavye kontrolleriyle, notice ve arama satırı mevcut Storybook desenleriyle sınanır.

### Kabul senaryoları

- Kullanıcı "5 can" Item'ını "3 can" Item'ının yerine geçirir ve öneride Keep as is seçer. "3 can" sayfası ve arama satırı yerine geçeni gösterir, Item varsayılan aramada kalır. Karttan Mark as Deprecated seçince Item varsayılan aramadan çıkar, uyarı kalır.
- Ajan yeni bir Item ve `supersedes` ilişkisi oluşturur. Eski Item'ın Validity'si değişmez; uyarı "Added by" ile görünür.
- Yerine geçen Trash'e taşınınca uyarı her yüzeyden kalkar, geri yüklenince döner.

## Out of Scope

- Otomatik Deprecated veya Archived yapma, aramada geriye itme veya gizleme.
- Zincir çözme, ilişki tarihi, Library ve Collection listelerinde (web) işaret.
- Collection paketindeki gösterim: [34 — Okunabilir Collection paketi](../34-readable-package/spec.md).

## Further Notes

- PRD izlenebilirliği: FR-11, FR-12, FR-16, FR-20, FR-21. Uygulama sırasında PRD §6.7, §9.5 ve §10.3'e türetilen uyarı eklenir. [PRD](../../PRD.md) · [GLOSSARY](../../../GLOSSARY.md) · [TECH-STACK](../../TECH-STACK.md).
- Tasarım: onaylı 07.3, 09.1 ve 10.1 bileşenlerinin yeni durumlarıdır; yeni bileşen dili getirmez.
- Ticket'lar: [56](tickets/56-superseded-notice.md), [57](tickets/57-offer-deprecated.md), [58](tickets/58-superseded-in-search.md), [59](tickets/59-agent-superseded.md).
