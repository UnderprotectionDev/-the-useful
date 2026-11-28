# Spec implementation report

Her spec için, spec klasöründe tek bir `implementation.md` tut. Raporun okuyucusu ürün sahibi ve sonraki implementer agent'tır; spec ve ticket'lar gereksinimlerin kaynağı, rapor ise teslim edilen davranışın ve doğrulamanın kaydıdır.

## Ne zaman yazılır?

- `$implement-spec` çalışmasında her ticket integration branch'e alındıktan sonra ilgili satırları güncelle.
- Spec tamamlandığında veya çalışma bir engel nedeniyle devredildiğinde raporu son kod, ticket durumu ve doğrulama sonuçlarıyla eşleştir.
- Sonraki bir ticket önceki spec'in açık kontrolünü doğrularsa önceki raporu da güncelle.

## Şablon

```markdown
# NN — [Spec adı]: Implementation report

**Durum:** Tamamlandı / Kısmi / Engelli
**Spec / ticket'lar:** [Göreli bağlantılar]
**Integration branch:** [branch]
**Kod referansı:** [Son kod commit SHA]

## Özet

[Problemi, çalışmanın amacını ve teslim edilen sonucu ürün diliyle anlat.]

## Gereksinim ve doğrulama matrisi

| Ticket / gereksinim | Durum | Nasıl uygulandı? | Doğrulama ve kanıt |
| --- | --- | --- | --- |
| [Kriter veya davranış] | ✅ Doğrulandı | [Mekanizma ve kod bağlantısı] | [Test adı, gerçek ortam kontrolü veya diğer kanıt] |

## Nasıl çalışır?

[Kullanıcı akışı, iş kuralları, veri akışı ve hata davranışı.
Anlamayı kolaylaştırıyorsa küçük bir Mermaid diyagramı kullan.]

## Teknik değişiklikler

[Önemli modüller, API/route sözleşmeleri, veri modeli/migration,
entegrasyonlar ve kararların gerekçesi; göreli kod bağlantıları.]

## Doğrulama

[Çalıştırılan komut, ortam, başarılı/başarısız/atlanmış sonuçlar.
Otomatik test ile gerçek ortam doğrulamasını ayır.]

## Açık kalanlar ve sonraki faz

[Her eksik kontrol için gerekçe, bağlı ticket, kapatma koşulu;
ürün sahibinden gereken işlem varsa belirt. Yoksa "Yok".]
```

## Tamamlama kuralları

- Matriste her ticket kabul kriterini kapsa. Bir kriter birden fazla davranış içeriyorsa ayrı satırlara böl.
- Durumu kanıta göre yaz: **✅ Doğrulandı** (test veya gözlem), **🟡 Uygulandı, doğrulanmadı**, **⏳ Sonraki ticket/bağımlılık**, **❌ Eksik veya başarısız**. Genel durum ancak bütün kapsam ve kabul kriterleri doğrulandığında Tamamlandı olur.
- Kullanıcı davranışını ve nedenini önce, teknik ayrıntıyı sonra anlat. Her önemli iddiayı ilgili kod, test veya gerçek ortam gözlemine bağla; dosya listesi veya commit özetiyle yetinme.
- Ticket checkbox ve status değerleriyle rapor tutarlı olmalı. Başarısız ve atlanan kontrolleri açıkça belirt. Önceden yapılan testleri son çalıştırmış gibi sunma.
- Ortam değişkenlerinin yalnız adını yaz; bağlantı dizesi, token, secret, kişisel içerik veya ham log ekleme.
- Raporu integration branch'e dahil et ve son yanıtta bağlantısını paylaş.
