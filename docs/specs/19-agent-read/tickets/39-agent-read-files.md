# 39: MCP ile gerçek görsel ve özgün dosya erişimi

**Spec:** [Ajanla Seçili Kaydı ve Gerçek Dosyaları Okuma](../spec.md)

**What to build:** Yetkili Codex ve Claude Code seçili gerçek görseli ve özgün dosyaları alabilsin. Erişim ve medya sınırlamaları açıkça ayrılsın, iptal eski dosya adreslerine de uygulansın.

**Blocked by:** [38 — Seçili Item'ın tam MCP okuması](../../19-agent-read/tickets/38-agent-read-item.md)

**Status:** done

## Acceptance criteria

- [x] Codex ve Claude Code gerçek görseli ve seçili kod/dosyayı gerçek içeriği ve özgün yollarıyla alır.
- [x] Harici link, istemci görüntüleme desteği eksikliği ve geçici hata ayrı belirtilir; tüm dosyaları getirmek gerekmez.
- [x] Oturumsuz web ve iptal edilmiş bağlantının eski dosya adresine yeni erişimi reddedilir; geçerli web ve read bağlantısı aynı aktif içeriği alır.

## Implementation and verification

- `read_item`, saklanan dosyaların özgün yollarını ve yetkili indirme adreslerini döndürür. `inspect_image`, seçilen doğrulanmış PNG, JPEG veya WebP'yi 1 MiB'a kadar özgün image block olarak sunar. Ayrı durumlar harici linki, eksik dosyayı, HTTP indirme seçeneğini ve geçici hatayı belirtir.
- Codex CLI 0.177.3 ve Claude Code 2.1.346, `9437f5c` ürün sunucusunda aynı PNG'yi MCP üzerinden gördü. İki istemcinin indirdiği `src/focus.ts` ve `data/sample.bin` özgün dosyalarla bayt düzeyinde eşleşti. Kodun UTF-8 BOM ve CRLF baytları korundu. Seçime dahil olmayan ek dosya indirilmedi.
- Ürün endpoint'leriyle geçerli web oturumu ve yetkili Agent bağlantısından aynı Item ve dosya alındı. Oturumsuz istek ve iptal edilmiş bağlantı, arama, Item okuma ve eski dosya adresinden reddedildi. Eksik nesne ve geçici depolama hatası, MCP SDK ve HTTP sözleşmesinde izole PostgreSQL 16 ve bellek içi S3 uyumlu depolama ile sınandı.
