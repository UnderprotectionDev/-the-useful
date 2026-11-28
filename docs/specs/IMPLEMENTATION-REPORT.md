# Spec implementation report

`$implement-spec` tesliminde ürün sahibine neyin eklendiğini, nasıl çalıştığını, hangi teknik değişikliklerin yapıldığını ve neyin eksik kaldığını anlatan kısa bir Markdown raporu hazırla. Spec ve ticket'lar kalıcı gereksinim kaynağıdır; rapor bir teslim özetidir.

## Teslim

1. Son kodu, spec'i, ticket kabul kriterlerini ve doğrulama sonuçlarını karşılaştır. Durumu gerçek sonuçlardan belirle.
2. Repo dışında benzersiz bir geçici dizinde (`mktemp -d`) `implementation.md` oluştur. Git'e ekleme.
3. Son yanıtta önemli sonucu ve raporun mutlak dosya bağlantısını paylaş.

Doğrulamayı AGENTS.md'ye göre tamamla. Rapor yalnız karar vermeyi etkileyen doğrulama sonuçlarını içerir.

## Format

```markdown
# NN · [Spec adı]

> **[✅ Tamamlandı / 🟡 Kısmi / ❌ Engelli]** — [Ne teslim edildi ve varsa temel eksiklik.]
>
> [Spec](/absolute/path/spec.md) · [Ticket NN](/absolute/path/ticket.md)

## Neler yapıldı?

| İşlev | Durum | Nasıl çalışır? |
| --- | :---: | --- |
| [Anlaşılır ürün işlevi] | ✅ | [Kullanıcının gördüğü davranış, önemli iş kuralı.] |
| [Başka bir işlev] | 🟡 | [Uygulanan davranış ve kısa sınırlaması.] |

## Teknik olarak neler eklendi?

- **[Teknoloji / modül / yapısal değişiklik]:** [Somut olarak ne eklendi veya değiştirildi, ne için kullanılıyor.] [Kod veya belge](/absolute/path/file)
- **[Veri, API, entegrasyon, UI veya başka önemli değişiklik]:** [Ne yapıldı, neden.]

## Açık kalanlar

- **[Eksik veya doğrulanmamış davranış]:** [Neden açık, ne zaman kapanır.]

[Gerçekten gerekli ise ürün sahibinden beklenen eylem.]
```

## Raporlama kuralları

- **İşlev odaklı:** Tabloda somut, anlaşılır ürün davranışları kullan; bir kabul kriteri birden fazla işlev içeriyorsa ayrı satırlara böl. Ticket/kriter numaralarını her satıra zorunlu ekleme. Karmaşık veya çok ticket'lı spec'lerde anlamlı başlıklarla grupla ve gerekli yerlerde ticket bağlantısı ver. Yazmadan önce her kabul kriterinin raporda karşılık bulduğunu kontrol et.
- **Durum:** ✅ tamamlandı ve doğrulandı; 🟡 kısmi veya doğrulama bekliyor; ⏳ bağımlılık nedeniyle açık; ❌ eksik/başarısız. Satırdaki açıklama sarı/kum saati durumunun nedenini belirtir. Genel durum ticket'larla tutarlı olmalı.
- **Teknik değişiklikler:** Eklenen veya değiştirilen önemli kütüphane, teknoloji, bileşen, route/API, şema/migration, entegrasyon ve yapılandırmayı açıkça isimlendir. Ne yapıldığını ve hangi amaçla kullanıldığını anlat; önemli kararın gerekçesini gerektiğinde ekle. Teknoloji ismini gizleme, tüm dosya/dependency listesini de dökme. Birkaç anlamlı kod bağlantısı kullan.
- **Kapsam:** Kullanıcıya açık işlev ile teknik altyapıyı ayır; mevcut olmayan özelliği tamamlandı olarak gösterme. Yerel çalışma ortamındaki başarıyı production teslimi olarak niteleme.
- **Açık iş:** Eksik implementasyon ile eksik doğrulamayı ayır; kapatma koşulunu açıkla. Senden veya kullanıcıdan gerekli aksiyonu ancak gerçekten varsa belirt. Açık iş yoksa bölümü atla.
- **Okunabilirlik:** Kısa özet, taranabilir tablo ve somut teknik maddeler. Karmaşık iş akışında kısa adımlar veya diyagram eklenebilir. Rutin test sayıları, ayrı test/gerçek ortam tabloları, ham loglar, commit geçmişi, sonraki faz planı yok; ancak teslimi etkileyen başarısız/atlanmış kontrolleri gizleme.
- Geçici rapordaki bağlantılar mutlak yerel dosya yolu olmalı; gizli değerler ve kişisel içerik dışarıda kalmalı.

## Tasarım dayanağı

[Derin araştırma](../research/spec-delivery-report.md): ürün anlatımı, kabul izlenebilirliği, teknik değişikliklerin açıklanması ve tamamlanma durumunun doğru gösterilmesi. Kriter doğrulaması rapor hazırlanırken yapılır; okuyucuya teknik kriter matrisi zorla gösterilmez.
