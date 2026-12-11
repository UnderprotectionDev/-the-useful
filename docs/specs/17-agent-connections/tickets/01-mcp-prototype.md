# 01: Codex ve Claude Code ile MCP teknik prototipini doğrulama

**Spec:** [Ajan Bağlantılarını Yönetme](../spec.md)

**What to build:** İki hedef istemciyle küçük MCP prototipinde keşif, tam içerik okuma, gerçek görsel ve dosya erişimi ile dosyalı Item oluşturma uygulanabilirliğini doğrula.

**Blocked by:** None (can start immediately)

**Status:** done

## Acceptance criteria

- [x] Küçük bir özel test kütüphanesinde iki hedef istemciyle Collection arama ve seçilen Item'ın tam okuması doğrulanır.
- [x] Her iki istemci gerçek görseli inceler, kod ve özgün dosyaları alır.
- [x] İki istemcide yeni Item oluşturma, görsel/dosya aktarımı ve oluşturulan içeriğin tekrar erişilebilmesi doğrulanır.
- [x] İstemci bazında sonuçlar kaydedilir. Gerçek medya veya aktarım desteği başarısızsa erişim tasarımı/hedef istemci ve PRD yeniden değerlendirilir.

## Implementation and verification

- Yalnız test fixture'ında exact MCP SDK 2.4.0 ve oRPC MCP 2.0.0-beta.53 ile Streamable HTTP, MCP image content block ve yetkili HTTP raw-byte aktarımı doğrulandı. Özgün dosya baytları Bun.S3Client üzerinden izole bellek içi S3-compatible endpoint'te tutuldu; ürün route'u, DB şeması ve kalıcı istemci ayarı değiştirilmedi.
- [Gerçek istemci deneyi](../verification/mcp-prototype.md): Codex CLI 0.172.0 ve Claude Code 2.1.335, ayrı sentetik bağlantılarıyla Collection keşfi, seçili Item'ın tam okuması, gerçek PNG'yi doğrudan MCP image block'ta inceleme, BOM/CRLF içeren code ve binary dosya indirme, PNG/binary upload + Item oluşturma ve byte-for-byte yeniden indirme kontrollerini geçti. Her iki istemcinin yeni Item kimliği, client tool kayıtları, server audit olayları, SHA-256 ve cmp sonuçları kaydedildi.
- İlk Codex tool approval ve Claude bileşik shell permission engelleri, yalnız geçici sentetik çalıştırmaya özgü ayarlar/ayrı izinli komutlar ile çözüldü. Gerçek medya ve aktarım yeteneği iki istemcide de doğrulandığından hedef istemci veya PRD kapsamı değişmedi. Ürün auth, revocation, production R2 ve tam V-08 kabulü sonraki ticket'ların kapsamındadır.
- Frozen install ve `bun run verify` (ayrı disposable PostgreSQL 16.15, Bun 1.4.5, Node 24.23.0, memory S3 stub, test-only env) geçti: lint/format, strict typecheck, Knip, 107 Bun testi (4 yeni MCP contract testi dahil), production build ve gzip bütçesi (913389 / 913408 byte), 76 production + 76 development Playwright, Storybook build, 139 interaction + 37 browser regression. İlk koşudaki tek E2E hatası `quick-capture.spec.ts:2833` için Node process'ine `S3_ENDPOINT` export edilmemesiydi; temiz disposable DB/stub ve test env'nin açık export'u ile tüm suite geçti, test/ürün değişikliği gerekmedi. Mevcut lint uyarıları dışında yeni uyarı/hata yok; gerçek Google, R2 ve uzak bağlantı doğrulanmadı.
