# Tickets 34 ve 35 · İnceleme düzeltmelerinin doğrulaması

12.12.2026 · Başlangıç commit'i `932dc87fb48f7f1e05cfc0e828d1aac41a2913a6`. macOS ARM64, Bun 1.4.5, Node 24.23.0, disposable PostgreSQL 16.15, bellek içi sentetik S3 endpoint'i ve loopback ürün sunucusu kullanıldı.

## Uygulama ve regresyon kanıtı

| Sorumluluk | Kod yolu ve kontrol |
| --- | --- |
| Uygulama rate limit'i | `/api/mcp` → `handleMcpRequest` → origin ve Better Auth doğrulaması → ortak `limitApplicationRequest` → stateless MCP SDK. `@orpc/ratelimit@2.0.0-beta.53` MemoryRateLimiter doğrulanmış Agent connection kimliği başına, instance içinde 60 istek/60 saniye uygular. Bu eşik Better Auth'un key başına 120 istek/60 saniye penceresinden bağımsızdır. Aşımda HTTP 429, `Retry-After` ve `Cache-Control: no-store` döner. Log yalnız işlem ve durum kodu içerir. Gerçek HTTP kontratında ilk 60 izinli çağrı başarılı, 61. çağrı 429 ve ayrı bağlantının izinli çağrısı başarılı. Düzeltmeden önce 61. çağrı 200 döndü. |
| Tam ve kapsamlı bağlantı listesi | Owner session/origin kontrollü `agentAccess.list` yalnız ID, ad ve izinleri feature-local Drizzle SELECT ile okur. WHERE koşulu doğrulanmış owner referansı, `agent-connection` config ID ve `enabled = true` içerir. Kilitli `@better-auth/api-key@1.7.28` server `listApiKeys` API'si database adaptörüne limit/offset göndermeden `findMany` çağırır, sonra filtre ve sayfalamayı JavaScript'te uygular. Adaptörün 100 satırlık varsayılan sınırı API sayfalarıyla aşılamaz. Credential create/update/revoke ve her istekte güncel key doğrulaması Better Auth server API'sindedir. Owner RPC kontratında 101 saklanan iptal kaydından sonra ayrı bir bağlantı oluşturulur, listelenir, izinleri güncellenir ve iptal edilir. Başka owner/config kapsamındaki satırlar ve iptal edilmiş satırlar dışarıda kalır. Düzeltmeden önce yeni bağlantı listede bulunamadı. |
| Form gönderimi ve mutation hataları | `ConnectionDialog` mevcut TanStack Form `isSubmitting` selector'ı ile shadcn Button üzerinde `Creating…` ve `Saving…` gösterir ve submit'i devre dışı tutar. Playwright gerçek create/update RPC isteğini kısa süre tutup her iki görünür pending durumunu doğrular. İlk test `Creating…` görünmediği için kırmızıydı. Update ve revoke aynı Better Auth `APIError` → oRPC hata eşlemesini kullanır. |

## Gerçek ürün istemcileri

Owner oRPC ile iki ayrı sentetik credential üretildi. Codex CLI 0.172.0 geçici invocation ayarında ürünün Bearer environment referansını kullandı. Claude Code 2.1.335 geçici proje `.mcp.json` dosyasındaki aynı referansla bağlandı. Credential yalnız istemci sürecinin `TUP_AGENT_KEY` environment değişkenine verildi. Deneme, mevcut normal istemci onay akışlarıyla ve oturum kaydı kapalı olarak çalıştı. Yalnız sentetik MCP config'ini yükleyen Claude Code tekrarı da aynı tool onayı engelini verdi.

| İstemci | İlk bağlantı ve çağrı | Codex bağlantısı iptal edildikten sonra |
| --- | --- | --- |
| Codex CLI | MCP startup başarılı. CLI iki tool çağrısını da denedi. Noninteractive `exec`, her çağrıyı “MCP tool call requires approval, but approval policy is never” ile durdurdu. | Yeni MCP handshake `AuthRequired` ve Bearer challenge ile başarısız oldu. |
| Claude Code | MCP durumu `connected`. Her iki tool'a yönelik çağrı “Claude requested permissions to use …, but you haven't granted it yet” ile istemcide durdu. | Ayrı bağlantı `connected` kaldı. Tool onayı hâlâ gerekti. Ardından Claude Code bağlantısı ayrıca iptal edildiğinde yeni istemcide MCP durumu `failed` oldu. |

Aynı iki credential ve gerçek ürün HTTP endpoint'i ile MCP SDK kontrolü karşıt Read/Create izinlerini, açık istemcide izin değişikliğini, iptalden sonra yeni çağrıda HTTP 401'i ve diğer bağlantının izinli çağrısını doğruladı. İki CLI'da onay sonrası tool yürütmesi gözlemlenemedi. [Ticket 01 prototipinin](mcp-prototype.md) medya ve dosya deneyleri ayrı kanıttır. Gerçek arama, yazma, önceki dosya URL'leri ve uzak HTTPS/OAuth/R2 doğrulaması ilgili ticket'larda açıktır.

## Tam doğrulama

`bun install --frozen-lockfile` ve ayrı boş PostgreSQL veritabanında `bun run db:migrate` geçti. `bun run db:check` şema farkı bulmadı. `bun run db:lint drizzle/0015_agent-connections.sql` 0 sorun bildirdi.

İlk tamamlanan `bun run verify` koşusunda 113 Bun testi, 79 production Playwright testi ve yeni Agent connections development kontrolleri geçti. Mevcut Collection tree development testi 30 saniyelik test timeout'una ulaştı ve koşu 78/79'da durdu. PostgreSQL ve storage fixture'ları yeniden oluşturularak tam suite tekrar çalıştırıldı.

Temiz tekrar exit 0 ile tamamlandı. Oxlint/Oxfmt, TypeScript ve Knip geçti. Yalnız mevcut 15 lint uyarısı görüldü. 113 Bun testi, 79 production ve 79 development Playwright testi, 139 Storybook interaction testi ve 37 Storybook browser regression testi geçti. Production bundle 925.735 gzip byte, bütçe 926.720 byte.
