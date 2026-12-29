# Okunabilir Collection Paketi

**Status:** ready-for-agent

## Problem Statement

Oyunun bilgisini koda koymak için Collection paketini indiriyorum. Item'ın Markdown dosyasında ilişkiler, görsel yorumları, URL dışı kaynaklar ve doğrulama bilgisi yok; bunlar yalnız `manifest.json` içinde. Dosyayı okuyan ben veya ajan, kararın eskidiğini ya da görselin neden saklandığını göremiyoruz.

## Solution

Paketteki her Item dosyası tek başına okununca eksiksiz anlam taşır. İlişkiler paket içinde bağlantı olur, yerine yenisi geçen veya Deprecated bilgi en üstte belirtilir, görsel yorumları görselle eşleşir. Paket dışındaki Item'ların adı ilişkiler üzerinden pakete yazılmaz.

## User Stories

1. Kütüphane sahibi olarak ilişkileri Item dosyasında okumak istiyorum. Böylece manifest'i açmadan bağlamı anlayayım.
2. Kütüphane sahibi olarak ilişkiden ilgili dosyaya geçmek istiyorum. Böylece paket içinde gezebileyim.
3. Kütüphane sahibi olarak yerine yenisi geçen kararın dosyanın başında belirtilmesini istiyorum. Böylece ajan eski kuralı kodlamasın.
4. Kütüphane sahibi olarak Deprecated Item'ın dosyada ve listelerde belli olmasını istiyorum. Böylece onu güncel sanmayayım.
5. Kütüphane sahibi olarak bütün Source alanlarını görmek istiyorum. Böylece bilginin hangi projeden, commit'ten veya belgeden geldiğini bileyim.
6. Kütüphane sahibi olarak güncel ve geçmiş doğrulamayı ayrı okumak istiyorum. Böylece eski testi bugünkü içeriğe saymayayım.
7. Kütüphane sahibi olarak görsel yorumlarını doğru görsel ve bölgeyle okumak istiyorum. Böylece referansı neden sakladığım kaybolmasın.
8. Kütüphane sahibi olarak paket dışındaki Item'ların adının yazılmamasını istiyorum. Böylece oyunun kodunu paylaşırken özel başlıklarım görünmesin.
9. Kütüphane sahibi olarak dışarıda bağlantı kalabileceğini bilmek istiyorum. Böylece paketi eksiksiz ilişki kaydı sanmayayım.

## Implementation Decisions

- Kapsam yalnız Collection paketidir. Library export'un Markdown çıktısı ve her iki paketin `manifest.json` biçimi değişmez; `version: 1` kalır. Ortak Markdown üreticisi yeni bölümleri yalnız paket için yazar.
- Mevcut snapshot'taki kayıtlar kullanılır; yeni veri veya şema gerekmez.
- **Item dosyasının başı:** pakette yerine geçeni olan Item, başlıktan hemen sonra "Superseded by" ve bağlantılarını gösterir; ajan kökenli ilişki belirtilir. Deprecated Item aynı yerde Deprecated olduğunu söyler. İkisi birlikte olabilir ve biri diğerini ima etmez.
- **Relationships:** her ilişki, web'deki yön adıyla ("Supersedes", "Superseded by", "Derived from", "Source of" …), hedef bağlantısı ve ajan kökenliyse kökeniyle yazılır.
- Bağlantı, hedefin manifest'teki kanonik dosyasına (`markdownPath`) gider ve ilişkinin yazıldığı kopyanın klasörüne göre görelidir.
- **Gizlilik:** ilişkinin diğer ucu pakette değilse adı, kimliği veya sayısı Markdown'a yazılmaz. Kök `README.md` ve `INDEX.md`, paket dışındaki Item'larla ilişkilerin listelenmediğini her pakette aynı cümleyle söyler. Archived Item dahil edilmediyse aynı kural geçerlidir. Kullanıcının kendi yazdığı metin ve bağlantılar değiştirilmez.
- **Sources:** URL, project, commit ve document alanlarının dolu olanları Source başına birlikte yazılır. Mevcut URL satırları bu bölümle tekrarlanmaz.
- **Verification:** güncel kayıt scope, version, conditions, date, notes ve köken bilgisiyle yazılır. Geçmiş kayıtlar ayrı başlıkta, ne zaman geçmişe taşındığıyla yer alır.
- **Region comments:** yalnız güncel Content'teki görsellerin yorumları yazılır. Yorumlar görsele göre gruplanır; grup, paketteki asıl görselin yoluna bağlanır ve dosya adı yanında yolu da ayırt edicidir. Bölge, web'deki yönlendirilmiş görsele göre soldan, üstten, genişlik ve yükseklik yüzdeleriyle verilir.
- Asıl dosyası kayıp görselin yorumları korunur; mevcut "Missing files" bildirimi geçerlidir.
- Collection `README.md` ve `INDEX.md` Item listeleri Deprecated durumunu gösterir.
- Kullanıcı metni mevcut Markdown kaçış kurallarıyla yazılır; yorum veya Source içeriği başlık ya da bağlantı üretemez. Boş bölümler yazılmaz ve sıra belirlenimcidir.

## Testing Decisions

- Tek test sınırı gerçek paketi indirip ZIP içeriğini okumaktır. Mevcut collection-package senaryosu genişletilir; bağlantıların pakette var olan dosyalara gittiği kontrol edilir.
- Library export senaryosu, çıktının değişmediğinin kanıtıdır.

### Kabul senaryoları

- İki klasörde kopyası bulunan bir karar, alt klasördeki yenisine bağlıdır. Her iki kopyadaki bağlantı doğru dosyayı açar ve eski karar başında yenisini gösterir.
- Paket dışındaki özel bir Item'a ilişki kurulur. Başlığı, kimliği ve sayısı ZIP'teki ilişkilerde bulunmaz.
- Aynı adlı iki görselin yorumları doğru yola bağlanır.

## Out of Scope

- Library export Markdown'u, Copy for agent, YAML frontmatter, PDF veya DOCX.
- Paketi repoya otomatik yazma, iki yönlü eşitleme, üst Collection rehberliğini pakete ekleme.
- Metin içi Item bağlantılarını dönüştürme.

## Further Notes

- PRD izlenebilirliği: FR-10, FR-12, FR-30, FR-33 · V-15, V-22. Uygulama sırasında PRD §12.2 ve TECH-STACK'teki Collection package kararı güncellenir. [PRD](../../PRD.md) · [GLOSSARY](../../../GLOSSARY.md) · [TECH-STACK](../../TECH-STACK.md).
- Ticket'lar: [61](tickets/61-package-relationships.md), [62](tickets/62-package-evidence.md), [63](tickets/63-package-region-comments.md). Üçü birbirini beklemez, ancak aynı Item dosyasını ürettikleri için sırayla birleştirmek çakışmayı azaltır.
