# Spec implementation report

`$implement-spec` tesliminde ürün sahibine doğrudan okunabilir bir Markdown raporu sun. Spec ve ticket'lar gereksinimlerin kalıcı kaynağıdır; bu rapor yalnız teslim çıktısıdır.

## Teslim

- Her ticket merge'ünden sonra doğrulama kanıtlarını topla; spec tamamlandığında veya engel nedeniyle devredildiğinde güncel kod, ticket ve kanıtları birleştir.
- Repo dışında benzersiz bir geçici dizin oluştur (`mktemp -d`) ve raporu orada `implementation.md` olarak yaz. Raporu Git'e veya spec klasörüne ekleme.
- Son yanıtta sonuç durumunu, açık kontrolleri ve raporun mutlak dosya bağlantısını ver. Raporun kendisini sohbet içinde tekrarlama.

## Format

```markdown
# NN · [Spec adı]

> **[Durum]** — [Tek cümlelik sonuç / açık kontrol sayısı]
>
> **Ticket:** [Bağlantılar] · **Branch:** [branch] · **Kod:** [commit SHA]

## Sonuç

[Ürün sahibinin artık ne yapabildiğini ve temel iş kuralını 2–3 cümleyle anlat.]

| ✅ Doğrulandı | 🟡 Doğrulama bekliyor | ⏳ Bağımlı | ❌ Başarısız |
| :---: | :---: | :---: | :---: |
| **[sayı]** | **[sayı]** | **[sayı]** | **[sayı]** |

## Neler teslim edildi?

| Gereksinim | Durum | Nasıl çalışıyor / gözlem |
| --- | --- | --- |
| [Ticket kriterinden somut davranış] | [Durum rozeti] | [Kısa davranış ve kanıt; teknik jargon olmadan] |

## Kullanırken ne olacak?

[Kullanıcı akışını ve iş kurallarını kısa, numaralı adımlarla anlat.
Faydalıysa küçük Mermaid diyagramı ekle; akış metinle de anlaşılabilmeli.]

## Nasıl geliştirildi?

[Önemli teknik kararlar, gerekçeleri ve ilgili kod/test bağlantıları.
En fazla birkaç satırlık tablo veya kısa liste.]

## Test ve gerçek ortam kanıtı

| Koşu | Sonuç |
| --- | --- |
| [Son doğrulama komutu, tarih ve ortam] | [Geçen, başarısız, atlanan kontroller] |
| [Önceki doğrulama veya gerçek ortam kontrolü] | [Ayrı kanıt] |

## Açık kontroller

[Kontrol, neden açık ve kapatma koşulu; kullanıcıdan gereken işlem varsa açıkça belirt.
Açık kontrol yoksa "Yok".]
```

## Kurallar

- Her ticket kabul kriterini matriste kapsa. Birleşik kriterleri ayrı doğrulanabilir davranışlara böl; özet sayıları matristen hesapla.
- ✅ gözlem/test ile doğrulandı; 🟡 uygulandı ancak doğrulanmadı; ⏳ bağımlılık nedeniyle açık; ❌ eksik/başarısız. Genel durumu ticket durumundan ve kanıttan türet.
- Son test koşusunu önceki koşulardan ayır; her atlamayı adı ve nedeniyle yaz. Gerçek ortam gözlemi ile otomatik test kanıtını ayırt et.
- Kullanıcıya dönük davranışı önce, teknik gerekçeyi sonra ver. Uzun dosya listeleri yerine anlamlı kod referansları kullan. Geçici dizindeki bağlantılar mutlak yerel dosya yolu olmalı.
- Açık kontrollerde yalnız bu spec'in eksik doğrulamasını anlat; sonraki faz planı veya başka spec'in kapsam özetini ekleme.
- Ortam değişkenlerinin yalnız adını yaz; secret, bağlantı dizesi, token, özel içerik ve ham logları dışarıda bırak.
