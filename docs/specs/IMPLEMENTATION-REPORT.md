# Spec delivery brief

`$implement-spec` tesliminde ürün sahibine **neyin teslim edildiğini, nasıl çalıştığını ve kabul için neyin açık kaldığını** anlatan kısa bir Markdown raporu hazırla. Spec ve ticket'lar kalıcı gereksinim kaynağı; rapor ise o çalışmanın teslim özetidir.

## Teslim

1. Son kodu, spec'i, ticket kabul kriterlerini ve doğrulama sonuçlarını karşılaştır. Ticket durumlarıyla tutarlı bir teslim kararı belirle.
2. Repo dışında benzersiz bir geçici dizinde (`mktemp -d`) `implementation.md` oluştur. Git'e ekleme.
3. Son yanıtta teslim kararını, önemli açık işi ve raporun mutlak dosya bağlantısını paylaş.

Doğrulamayı AGENTS.md'ye göre yap. Rapor karar vermeyi sağlayan sonucu anlatır; rutin test dökümü ayrı tutulur.

## Format

```markdown
# NN · [Spec adı]

> **[✅ Tamamlandı / 🟡 Kısmi teslim / ❌ Engelli]**
>
> [Ürün açısından sonuç, varsa teslimi sınırlayan temel durum.]
>
> [Spec](/absolute/path/spec.md) · [Ticket NN](/absolute/path/ticket.md)

## Teslim edilen davranışlar

| Kabul kriteri | Durum | Teslim edilen davranış |
| --- | --- | --- |
| NN / 1 · [kısa kriter adı] | ✅ Tamamlandı | [Kullanıcı ne yapabilir, önemli koşul veya istisna.] |
| NN / 2 · [kısa kriter adı] | 🟡 Kısmi | [Gerçekten uygulanan kısmı anlat.] |

## Önemli uygulama kararları

- **[Karar]:** [Neden bu yaklaşım seçildi ve hangi davranışı sağlıyor?]
  [İlgili kod veya dokümantasyon](/absolute/path/file).

## Açık kalanlar

| Açık kontrol | Durum | Kapatma koşulu |
| --- | --- | --- |
| [Kriter referansı + eksik davranış] | [🟡 Doğrulama bekliyor / ⏳ Bağımlı / ❌ Eksik] | [Ne yapılınca kapanır, gerekiyorsa kim yapar?] |

[Ürün sahibinden gerçekten bir işlem gerekiyorsa onu açıkça belirt.]
```

## Raporlama kuralları

- **İzlenebilirlik:** Kriterleri ticket numarası ve listedeki sırası ile referansla; örneğin `02 / 1`. Birleşik kriterin bölümlerini gerekirse ayrı satırlarda göster ama aynı referansı koru. Çok ticket'lı spec'lerde tabloyu ticket bazında gruplayabilirsin. Her kriter raporda karşılık bulmalı.
- **Durum:** ✅ Tamamlandı = uygulanmış ve doğrulanmış; 🟡 Kısmi = kriterin bir bölümü tamamlanmış; 🟡 Doğrulama bekliyor = uygulama mevcut ama kontrol yapılmamış; ⏳ Bağımlı = gerekli başka davranış henüz yok; ❌ Eksik/Başarısız = gerekli davranış yok veya kontrol başarısız. Emoji yanında metin kullan. Genel teslim durumu ticket'larla uyumlu olsun.
- **Ürün sonucu:** Başlık ve ilk cümle en önemli bilgiyi verir. Kullanıcının gözleyeceği davranışı, gerekiyorsa sınırını anlat. Çalışan altyapıyı mevcut olmayan bir kullanıcı özelliği gibi sunma; geliştirme ortamındaki başarıyı production teslimi olarak niteleme.
- **Teknik gerekçe:** Gerçekten önemli kararları seç; yaklaşım ve gerekçesini kısa anlat, birkaç anlamlı bağlantı kullan. Tekrar eden veya yalnız dosya envanteri olan bilgiyi çıkar. Karmaşık iş akışlarında kısa adımlar veya diyagram eklenebilir.
- **Açık kontrol:** Uygulanmış ancak doğrulanmamış davranışı uygulanmamış davranıştan ayır. Kapatma koşulunu yaz. Kullanıcının yapabileceği işlemi agent'ın sorumluluğuyla karıştırma. Açık iş yoksa bölümü atla.
- **Doğrulama:** Başarısız/atlanmış kontroller teslim kararını etkiliyorsa ilgili kriter veya açık işte belirt. Rutin test sayıları, ayrı test/gerçek ortam tabloları, ham loglar, commit geçmişi ve sonraki faz planı ekleme.
- Geçici rapordaki yerel dosya bağlantıları mutlak olmalı; secret ve kişisel içerik dışarıda kalmalı.

## Tasarım dayanağı

[Spec teslim raporu araştırması](../research/spec-delivery-report.md): GitHub/GitLab/Stripe ürün anlatımı, Microsoft kabul izlenebilirliği, Google teknik karar gerekçeleri, Atlassian paydaş iletişimi ve Scrum Definition of Done.
