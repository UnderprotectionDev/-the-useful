# Spec implementation report

`$implement-spec` tesliminde ürün sahibine neyin değiştiğini, nasıl çalıştığını ve neyin eksik kaldığını anlatan kısa bir Markdown raporu hazırla. Spec ve ticket'lar kalıcı gereksinim kaynağıdır; rapor bir teslim özetidir, test dökümü değildir.

## Teslim

- Spec tamamlandığında veya engel nedeniyle devredildiğinde mevcut kodu, ticket kabul kriterlerini ve doğrulama sonuçlarını karşılaştır.
- Repo dışında benzersiz geçici dizinde (`mktemp -d`) `implementation.md` oluştur. Raporu Git'e ekleme; son yanıtta durumunu ve mutlak dosya bağlantısını paylaş.
- Doğrulama çalışmasını AGENTS.md'deki kurallara göre tamamla. Sonuçları durumları belirlemek için kullan; raporda yalnız teslim kararını etkileyen başarısız, atlanmış veya henüz doğrulanmamış kontrolleri belirt.

## Format

```markdown
# NN · [Spec adı]

> **[✅ Tamamlandı / 🟡 Kısmi / ❌ Engelli]** — [Sonucu ve varsa önemli eksikliği tek cümlede anlat.]
>
> **Spec:** [bağlantı] · **Ticket:** [bağlantılar]

## Neler yapıldı?

| İşlev | Durum | Nasıl çalışır? |
| --- | --- | --- |
| [Somut ürün davranışı] | ✅ / 🟡 / ⏳ / ❌ | [Kullanıcı açısından davranış ve önemli kural] |

## Uygulama yaklaşımı

[Kullanıcı akışı veya iş kuralları tablodan anlaşılmıyorsa kısa adımlarla açıkla.
Gerekli teknik kararları, nedenleri ve ilgili kod referanslarını birkaç maddeyle ver.]

## Açık kalanlar

[Varsa eksik davranışı, nedenini ve kapatma koşulunu yaz.
Kullanıcının yapması gerekeni açıkça ayır. Eksik yoksa bu bölümü atla.]
```

## Yazım kuralları

- Her kabul kriterini kapsa; birlikte anlamlı olan davranışları grupla. ✅ doğrulandı, 🟡 uygulandı ancak doğrulaması eksik, ⏳ bağımlılık nedeniyle açık, ❌ uygulanmadı veya başarısız. Durumu kanıta göre ver.
- Önemli sonucu başa koy; ürün dilini kullan. Teknik seçimin kullanıcı davranışını nasıl sağladığını açıkla; teknik dosya envanteri yerine birkaç anlamlı referans ver.
- Her bilgiyi bir kez anlat. Sayısal rozet toplamı, ayrı test ve gerçek ortam kanıtı tablosu, rutin komut çıktısı, commit geçmişi ve sonraki faz planı ekleme. Teknik ayrıntı yalnız anlamayı kolaylaştırıyorsa yer alsın.
- Başarısız ve doğrulanmamış kabul kriterlerini gizleme. Test sayısı veya testin nerede çalıştığı ancak açık bir durumun nedenini açıklamak için gerekliyse kullan.
- Geçici rapordaki yerel dosya bağlantıları mutlak olmalı. Gizli değerleri, kişisel içerikleri ve ham logları dışarıda bırak.

## Tasarım dayanağı

- [GOV.UK – Writing user stories](https://www.gov.uk/service-manual/agile-delivery/writing-user-stories): kullanıcı sonucu ve kabul kriterleri.
- [GOV.UK – Create a clear structure](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-structure/): en önemli bilgiyi başa koy, tekrarları azalt.
- [Keep a Changelog](https://keepachangelog.com/en/2.0.0/): tüm değişiklikler yerine okuyucu için önemli değişiklikler.
