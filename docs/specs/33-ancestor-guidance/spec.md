# Üst Collection Rehberliğini Ajana İletme

**Status:** ready-for-agent

## Problem Statement

Oyunun genel ilkelerini ana Collection'ın notuna yazıyorum. Ajan "Combat" gibi bir alt Collection'ı açınca yalnız üstlerin adlarını görüyor, ilkeleri görmüyor. Her seferinde yeniden anlatmam gerekiyor.

## Solution

Ajan bir Collection açtığında, üst Collection'ların Purpose, Description ve Notes bilgisini de alır. Her blok hangi Collection'dan geldiğini söyler. Toplam boyut sınırlıdır ve bir şey kısaltıldıysa ajan bunu görür.

## User Stories

1. Kütüphane sahibi olarak ilkeleri bir kez ana Collection'a yazmak istiyorum. Böylece her alt Collection'da tekrarlamayayım.
2. Kütüphane sahibi olarak ajanın alt Collection'ı açtığında bu ilkeleri kendiliğinden almasını istiyorum. Böylece ayrıca hatırlatmayayım.
3. Kütüphane sahibi olarak her bilginin hangi Collection'dan geldiğinin belli olmasını istiyorum. Böylece ajan oyunun ilkesini bölümün notuyla karıştırmasın.
4. Kütüphane sahibi olarak uzun notların ajanın bağlamını doldurmamasını istiyorum. Böylece asıl göreve yer kalsın.
5. Kütüphane sahibi olarak ajanın eksik rehberliği fark etmesini istiyorum. Böylece gerekirse üst Collection'ı açsın.
6. Kütüphane sahibi olarak rehberliğin yalnız kendi oyunumun üst zincirinden gelmesini istiyorum. Böylece başka oyunun kuralı karışmasın.
7. Kütüphane sahibi olarak Collection'ı taşıyınca yeni üstün rehberliğinin geçerli olmasını istiyorum. Böylece ayrıca ayar yapmayayım.
8. Kütüphane sahibi olarak iki seviye çelişirse ajanın bana sormasını istiyorum. Böylece benim yerime seçmesin.

## Implementation Decisions

- `open_collection` yanıtına `ancestorGuidance` eklenir: `entries` ve `omittedCount`. Her giriş `id`, `name`, `purpose`, `description`, `notes` ve `truncated` taşır.
- `entries` kökten en yakın üste doğru sıralıdır. Açılan Collection dahil değildir; onun kendi alanları bugünkü gibi eksiksiz döner.
- Üç alanı da boş olan üst Collection listelenmez ve sayılmaz. Space'in üstü olmadığı için `entries` boştur.
- **Bütçe:** bütün üst blokların üç metin alanı toplam 8.000 karakterdir. Yer önce en yakın üste, bir blok içinde Purpose, Description, Notes sırasıyla verilir. Sığmayan alan kesilir ve `truncated` true olur. Hiç yeri kalmayan bloklar listeye girmez, `omittedCount` ile sayılır. Kesme Unicode karakterini bölmez.
- Rehberlik yalnız ilk Item sayfasında döner; sonraki sayfalarda `ancestorGuidance` null'dır.
- Üst zincir ve rehberlik mevcut tek, salt okunur transaction içinde ve aynı owner kapsamıyla okunur. Şema değişmez; taşıma sonrası sonuç güncel üst zincirden gelir.
- `search_library`, `list_collections` ve `read_item` rehberlik taşımaz. Üst Collection'lardaki Item'lar otomatik gelmez.
- Ürün çelişkiyi çözmez veya öncelik atamaz. Araç açıklaması ve kullanım rehberi şunu söyler: üst rehberlik bağlamdır; yakın olan kendiliğinden üstün değildir; gerçek çelişkide kullanıcıya sor; kısaltılmış veya atlanmış rehberlik görev için gerekliyse üst Collection'ı aç.
- Kısa tutma önerisi rehberlik metnindedir: her zaman görülmesi gereken birkaç ilke Notes'a yazılır, ayrıntı Item'da kalır.

## Testing Decisions

- Tek test sınırı yetkili MCP istemcisiyle `open_collection` çağrısıdır; mevcut agent-collections senaryosunun yanına eklenir. Bütçe, sıra ve sahiplik kuralları izole PostgreSQL integration testinde aynı işlem üzerinden doğrulanır.
- Test, yanıtı doğrular; sorgunun nasıl kurulduğunu doğrulamaz.

### Kabul senaryoları

- "Games / Kule / Combat" ağacında "Kule" notu "Şiddet yok" der. Ajan Combat'ı açınca kendi notunu eksiksiz, "Kule" bloğunu ayrı ve adıyla alır. Combat başka bir üst Collection'a taşınınca "Kule" bloğu artık gelmez.
- 8.000 karakterden uzun üst notta en yakın üst önce yer alır, kesinti ve atlanan blok sayısı görünür.

## Out of Scope

- Web arayüzünde üst rehberliği gösterme, Item düzeyinde Rule mirası, otomatik çelişki tespiti.
- Collection paketi: paket yalnız seçilen kökten aşağısını taşır.

## Further Notes

- 8.000 karakter başlangıç değeridir; gerçek Collection'larda ölçülüp ayarlanabilir.
- PRD izlenebilirliği: FR-04, FR-18, FR-19, FR-26. Uygulama sırasında PRD §6.6 ve §10.3 güncellenir. [PRD](../../PRD.md) · [GLOSSARY](../../../GLOSSARY.md) · [TECH-STACK](../../TECH-STACK.md).
- Ticket: [60 — Ajanın üst Collection rehberliğini alması](tickets/60-ancestor-guidance.md).
