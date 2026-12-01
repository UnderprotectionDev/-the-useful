# 10: Yinelenen kaynak URL uyarısı

**Spec:** [İçeriği Kütüphaneye Kaydetme](../spec.md)

**What to build:** Yinelenen normalize URL için kullanıcı mevcut Item'ı tanıyabilsin ve isterse açıkça ayrı kayıt oluşturabilsin.

**Blocked by:** [08 — Tek içerikle hızlı kayıt](../../04-capture/tickets/08-quick-capture.md)

**Status:** done

## Acceptance criteria

- [x] Normalize URL Active/Archived Item'da bulunursa mevcut kimlik ve ayırt edici bilgi gösterilir.
- [x] Kullanıcı vazgeçebilir veya açıkça ayrı kayıt oluşturabilir.
- [x] Trash'teki URL olağan tekrar kontrolüne girmez; uyarıdan ayrıntıya geçiş detail ticket'ında tamamlanır.


## Implementation and verification

- WHATWG URL ile karşılaştırma: host büyük/küçük harfi, varsayılan port, nokta segmentleri ve boş kök yol normalize edilir; fragment yok sayılır. Protokol, path büyük/küçük harfi, trailing slash (kök dışında), özgün query ve parametre sırası anlamlı kalır. Özgün Source URL ve Content değiştirilmez.
- `items.capture` owner korumalı oRPC procedure'ı, yayın işleminin başında URL'leri karşılaştırır. Owner satırı üzerindeki PostgreSQL transaction lock eşzamanlı kayıtları sıraya alır; eşleşme yoksa yeni Item yazılır. Normalizasyon sonucu özgün Source URL yanında saklanır ve unique olmayan PostgreSQL hash index ile doğrudan eşleşen Active/Archived Source'lar sorgulanır. Aynı Item'ın eşleşmeleri bir araya getirilir; Trashed hariçtir. Global unique constraint yoktur.
- oRPC `CONFLICT` (HTTP 409) eşleşen Item kimlikleri, başlık, Lifecycle, güncel Collection yolları ve özgün eşleşen Source URL'lerini taşır. Collection/Membership işlemlerinin sahibi Collection feature'ıdır. TanStack Query hata sonucundan shadcn Alert Dialog açılır; Cancel kayıt oluşturmadan uyarıyı kapatır ve taslağı korur, Create separate Item TanStack Form submit metadata ile açık `allowDuplicate: true` gönderir. Open existing yönlendirmesi detail ticket'ına bırakıldı.
- Bun 1.4.5 ve izole PostgreSQL 16.15/private storage ile `bun run verify` başarılı (10 Bun test, production/development 15'er Playwright test; paralel delegate'e çakışmamak için geçici 4273/4274 portları). RPC normalize/orijinal URL, Active/Archived/Trashed, bütün eşleşmeler, Collection yolu, açık ayrı kayıt ve yarış durumunu test eder. Gerçek browser route'u uyarı, iptal, ayrı kayıt, ilk odak ve Axe kontrolünü doğrular. Bundle: 299208 gzip byte / 307200 bütçe. PostgreSQL 18.7 ve gerçek OAuth doğrulanmadı.

- Standards review sonrasında normalize URL indeksi, owner lock korunarak eklendi; izole PostgreSQL ile normalizasyon, Lifecycle ve eşzamanlı kayıt testleri ayrı davranış testlerinde tekrar doğrulandı.
