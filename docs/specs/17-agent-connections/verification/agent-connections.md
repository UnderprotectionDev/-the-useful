# Ticket 34 — Agent connection yönetimi doğrulaması

**Tarih:** 11.12.2026 · **Ortam:** macOS ARM64, Bun 1.4.5, Node 24.23.0, PostgreSQL 16.15 (ayrı disposable cluster/database), ayrı bellek içi sentetik S3-compatible endpoint. **Başlangıç:** `bc08514` (feat/agent-connections).

Bu kanıt yalnız [Ticket 34](../tickets/34-connections.md) içindir. [Ticket 01 prototipi](mcp-prototype.md) değiştirilmedi. Revocation, Library discovery, okuma, yazma, asset/upload ve Origin domain değişiklikleri sonraki ticket'larda. Gerçek `.env`, gerçek owner bilgisi, credential, Google OAuth veya R2 kullanılmadı; CI PostgreSQL 18.7 kullanmaya devam eder.

## Sorumluluk ve uygulama izlenebilirliği

| Sorumluluk | Uygulama / Tech Stack |
| --- | --- |
| Kimlik ve credential | `@better-auth/api-key@1.7.28` ve mevcut Better Auth Drizzle adaptörü. Server API create/list/update, PostgreSQL `apikey` tablosu ve migration 0015; owner FK, unique SHA-256 hash, başlangıç karakteri saklanmaz. Key/session köprüsü kapalı. Secret yalnız create yanıtında. |
| Owner ve origin politikası | Mevcut owner session + Google subject/owner ID denetimini kullanan oRPC owner procedure; mutation için yapılandırılmış origin ve Fetch Metadata. Better Auth'un key yönetim yolları HTTP'de kapalı, verify server-only. RPC `Cache-Control: private, no-store`. |
| Agent request | `server/access/agent.server.ts` her HTTP isteğinde plugin'in güncel DB kaydını doğrular, owner bağını kontrol eder; permission decoder fail-closed. Key başına plugin request window 120/60 s, finite quota yok. Revocation ticket 35 aynı doğrulama sınırını kullanabilir. |
| Protokol | `@modelcontextprotocol/server@2.4.0` + `@orpc/mcp@2.0.0-beta.53` production bağımlılıkları; stateless `createMcpHandler`, Registrar ve Zod; `/api/mcp` yalnız sentetik `test_read` / `test_create`. HTTP Bearer / origin denetimi, no-store, Pino yalnız operasyon metadata'sı. |
| Owner UI | Mevcut TanStack Router owner route ve Library navigation, oRPC/Query list ve invalidation, TanStack Form + Zod taslak yaşam döngüsü, shadcn Base UI Dialog/Checkbox/Empty/Item. Yalnız setup dialog'unda geçici React state; mutation sonucu credential'ı cache'e koymaz. Clipboard kullanıcı eylemi ve hata bildirimi. |
| İstemci setup | Codex CLI `mcp add --url ... --bearer-token-env-var TUP_AGENT_KEY`; Claude Code proje `.mcp.json` HTTP Bearer header'da environment expansion ([resmi MCP dokümanı](https://code.claude.com/docs/en/mcp#environment-variable-expansion-in-mcpjson)). Secret prompt'a, log'a veya config'e yazılmamalı; uzak bağlantıda HTTPS ve normal client approval. |

## TDD ve kabul kontrolleri

Onaylı public seam'ler: MCP SDK istemci çağrısı (gerçek HTTP, kalıcı izin ve hata davranışı) ve gerçek owner web akışı. Testler sentetik fixture kullanır; private access DB integration suite migration'ı gerçek PostgreSQL'e uygular. Hash-only storage DB değişmezi ayrıca digest ve boş plaintext başlangıç alanıyla kontrol edilir (secret test çıktısına yazılmaz).

| Kabul kriteri | Kanıt |
| --- | --- |
| Gezinmeden ayrı Codex/Claude Code connection oluşturma | `tests/e2e/agent-access.spec.ts`: gerçek owner login fixture, navigation, iki ayrı ad ve bağımsız fresh credential, reload sonrası izinler, secret DOM'da yok. `private-access.database.test.ts`: ayrı session list, farklı kimlik, digest ve no plaintext. |
| Bağımsız Read/Create, izinli test isteği ve reddedilen işlem | SDK contract: eşzamanlı iki istemci, karşıt izinler, aynı bağlı istemcide izin güncellemesi ve iki izin de kapalı; diğer bağlantı etkilenmez. Playwright'ta gerçek `/api/mcp` çağrısı + web permission edit, reconnect olmadan yeni karar. Owner, anonymous, non-owner, key-only, origin, key/session ve kapalı plugin HTTP yolları kontrol edildi. |
| Açık kullanıcı isteğine dayalı setup | Playwright setup'ta İngilizce talimatı, gerçek endpoint, Codex komutu, Claude Code bölümü, tek kullanımlık credential kopyalama ve tekrar gösterilmeme kontrolü. |

Red → green: ilk owner kontratı `agentAccess.create` bulunmadığı için başarısız oldu; plugin ve migration sonrası geçti. SDK kontratı MCP sınırı 404 verdiği için başarısız oldu; test-only Registrar/HTTP doğrulamasıyla geçti. Owner Playwright navigation link bulunmadığı için timeout verdi; gerçek route/dialog/permission flow ile geçti.

Ek lokal CLI setup kontrolü (yalnız sentetik credential, ayrı temporary client config; model veya tool approval kullanılmadı): Codex CLI 0.172.0 komutu kabul etti ve config yalnız `bearer_token_env_var = "TUP_AGENT_KEY"` sakladı. Claude Code CLI 2.1.335 proje yapılandırmasını tanıdı ve **Pending approval (run `claude` to approve)** gösterdi; approval zorlanmadı veya atlanmadı. Gerçek tool çağrılarının iki hedef istemcide uygulanabilirliği Ticket 01 prototipinde doğrulanmıştı; bu ticket'ın permission tool'ları SDK ve gerçek ürün route'u üzerinden doğrulandı.

## Tam doğrulama

Temiz disposable DB ve S3 stub ile `bun run verify` tam olarak geçti:

- Oxlint + Oxfmt (yalnız mevcut 15 uyarı), strict TypeScript, Knip.
- Bun coverage: 110 pass, 0 fail (3 yeni Agent connection entegrasyon testi).
- Production build ve gzip gate: 925,923 / 926,720 byte (905 KiB); MCP SDK ve API key plugin'i client asset'lerine taşınmadı.
- Playwright: production 78/78, development 78/78; her birinde yeni Agent connections akışı ve anonymous sınır testi geçti, skip yok.
- Storybook build, Vitest browser interaction 139/139 (64 test file), static Playwright 37/37.
- `bun run db:check`: schema drift yok. `bun run db:lint drizzle/0015_agent-connections.sql`: 0 sorun. PostgreSQL authenticated CI listesindeki yeni spec için actionlint ve offline zizmor geçti.

İlk tam koşuda iki Playwright kontrolü (Copy toast'ın ayrıca dialog role'ü taşıması ve yeni navigation link'inin önceki Trash → New Item tab sırasını değiştirmesi) hata verdi. Setup locator'ı ilgili dialog adına sınırlandı, yeni navigation link'i Trash'ten önce taşındı; son tam koşu her iki kontrolü ve tüm mevcut testleri geçirdi. PostgreSQL 18.7 CI, gerçek uzak HTTPS/OAuth/R2 ve ürünle gerçek model-invocation tool çağrıları bu lokal doğrulamada çalıştırılmadı.

İnceleme sonrası güncel [liste, pending durum ve ürün istemcisi doğrulaması](review-fixes.md).

## Kurulum komutu ve anahtar limiti (12.12.2026)

`connectionSetupCommand` çıktısı Codex CLI 0.177.3 ve Claude Code 2.1.346 ile geçici `CODEX_HOME` / `CLAUDE_CONFIG_DIR`, sentetik anahtar ve sentetik yerel MCP sunucusu kullanılarak pseudo-terminalde çalıştırıldı. `mcp` alt komutları gerçek CLI'a gitti; istemcinin açılışı, anahtarın export edildiğini denetleyen bir sarmalayıcıyla değiştirildi.

- İlk kurulum ve tekrar çalıştırma iki istemcide de başarılı. Aynı adlı kayıt başka endpoint gösterdiğinde komut kayda dokunmadan, silme komutunu bildirip çıkış 1 ile durdu.
- Anahtar terminal çıktısında ve istemci ayar dosyalarında bulunmadı.
- `claude mcp get` sunucuya bağlandı (`Connected`); `codex mcp get` yalnız kaydı gösterir. Codex oturumunun bağlantısı bu kontrolde denenmedi.

**Anahtar limiti düzeltmesi:** Yukarıdaki ve [review düzeltmeleri](review-fixes.md) kaydındaki "key başına 120 istek/60 saniye" ifadesi yanlıştı. `@better-auth/api-key@1.7.28` sayacı yalnız iki istek arası pencereyi aşınca sıfırlar. Plugin limiti kapatıldı; bağlantı başına 60 istek/60 saniye uygulama limiti geçerlidir.
