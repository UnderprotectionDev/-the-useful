# Ticket 35 — Agent connection iptali doğrulaması

**Tarih:** 11.12.2026 · **Ortam:** macOS ARM64, Bun 1.4.5, Node 24.23.0, PostgreSQL 16.15 (ayrı disposable cluster/database), ayrı bellek içi sentetik S3-compatible endpoint. **Başlangıç:** `ea9d160ad099a2d0349295cf77c76827d6329ac2` (feat/agent-connections).

Bu kanıt yalnız [Ticket 35](../tickets/35-revoke-connection.md) içindir. Gerçek owner, credential, Google OAuth, uzak HTTPS veya R2 kullanılmadı. Ticket 01 veya 34'ün doğrulama kanıtı değiştirilmedi.

## Sorumluluk ve uygulama izlenebilirliği

| Sorumluluk | Uygulama / Tech Stack |
| --- | --- |
| Owner mutation ve bağ | `agentAccess.revoke`, mevcut `connectionProcedure` (owner session + Google subject/owner ID + origin/Fetch Metadata), Zod kimlik girdisi ve oRPC hataları. Yetki politikası aynı server sınırından geçer. |
| Credential iptali | `@better-auth/api-key@1.7.28` database storage server `updateApiKey`: `agent-connection` config ID, seçili key ID ve doğrulanmış owner ID ile `enabled: false`. Plugin config/owner bağını denetler. Kimlik ve ad gelecekteki Origin başvuruları için saklanır; aktif listede yalnız enabled key'ler gösterilir. Yönetim API'sinde yeniden etkinleştirme yoktur; eski permission formu yalnız izinleri günceller, credential'ı yeniden açamaz. Schema/migration veya yeni bağımlılık yok. |
| İstek yetkisi | Mevcut `server/access/agent.server.ts#getAgentAccess`: Better Auth doğrulaması, enabled ve owner kontrolü, fail-closed read/create decoder. `server/mcp/handler.server.ts#handleMcpRequest` her yeni HTTP isteğinde bunu çağırır, 401/no-store ile reddeder, yalnız geçerli isteğin scope'larını stateless SDK/Registrar'a verir. Açık MCP istemcisi önceki yetkiyi kullanamaz. |
| Owner UI | [14.1 ve 14.3](../../../design/pages/14-agent-connections.md) ile uyumlu liste ve Manage permissions eylemleri. Mevcut shadcn Base UI AlertDialog (Cancel ilk odak, ayrı onay ve keyboard/focus yönetimi); Query mutation pending/error durumu ve list invalidation, yerel React state yalnız onay diyaloğunun açık/kapalı ve pending sırasında dismiss engeli için. TanStack Form permission taslağını yönetmeye devam eder. İngilizce hata/eylem metni, credential gösterimi yok. |
| Test | Bun integration + izole PostgreSQL, gerçek MCP SDK HTTP client (2.4.0), Playwright Chromium gerçek owner route; yeni mock veya dependency yok. |

## TDD ve kabul kontrolleri

Onaylı public seam'ler: MCP SDK HTTP tool çağrısı ve owner web akışı (spec 17). İlk contract testi `agentAccess.revoke` bulunmadığı için başarısız oldu; Better Auth server update ve aktif liste filtresi sonrası geçti. SDK 2.4.0'ın Bearer-only HTTP hata sözleşmesi `data.status: 401` ile doğrulandı. İlk browser testi Revoke eylemi bulunmadığı için başarısız oldu; AlertDialog ve Query mutation bağlantısı sonrası geçti.

| Kabul kriteri | Kanıt |
| --- | --- |
| Seçili bağlantı iptali, sonraki yetkili isteklerin reddi, diğer bağlantının korunması | `tests/integration/private-access.database.test.ts`: iki ayrı bağlantı ve bağlı SDK istemcisi, her ikisinin read/create test tool'ları önce başarılı; revoke sonrası aynı istemcinin her iki yeni isteği ve yeniden bağlantı HTTP 401. Diğer istemci her iki tool'a erişmeye devam eder, ayrı owner oturumunda liste yalnız seçili bağlantıyı çıkarır. Eski permission güncellemesi erişimi geri getirmez. Anonymous, non-owner, credential-only, cross-origin ve cross-site Fetch Metadata istekleri reddedilir; olmayan connection ID NOT_FOUND. Plugin public key yönetimi kapalı kalır. |
| Owner onayı, hata/pending ve yenileme | `tests/e2e/agent-access.spec.ts`: liste Revoke seçili adı gösterir; Cancel ilk odaktır, vazgeçme MCP erişimini korur. Manage permissions içinden ayrı AlertDialog, oturum çerezi kaldırıldığında gerçek server reddi ve açık hata durumu. Owner oturumu tekrar sağlandığında gerçek request devam ettirilir; pending süresince onay, Cancel ve Escape ikinci işlem/kapatma yapmaz. Başarıda diyaloglar kapanır; seçili bağlantı listeden çıkar, diğer bağlantının bağımsız izinleri görünür; yenilemede kalıcıdır. Aynı SDK client sonraki read test çağrısında 401 alır. |
| Arama, yazma, önceki dosya adresi | Henüz uygulanmadı / doğrulanmadı. İlgili ticket'ların mevcut kriterleri açık kalır (aşağıdaki ortak erişim sınırı). |

## Sonraki ticket'ların ortak erişim sınırı

Ticket 35 yalnız `test_read` ve `test_create` test tool'ları için erişim iptalini doğrular. [36–37](../../18-agent-discovery/spec.md) gerçek keşif/arama, [38–39](../../19-agent-read/spec.md) Item, görsel ve dosya okuma, [40](../../20-agent-subcollection/spec.md) alt Collection ve [41–42](../../21-agent-contribute/spec.md) kayıt/dosya katkısı geldiğinde her yeni istekte `getAgentAccess(request.headers)` (doğrulanmış connection ID, owner ID, read/create) kullanılmalı; önceki transport session, permission snapshot, URL veya upload ID tek başına yetki sağlamamalıdır. Gerçek MCP tool'ları geçerli isteğin permission'ını, raw HTTP asset/upload uçları da aynı güncel credential ve uygun permission'ı denetlemelidir; bağlantıya özgü hazırlama/yayınlama ve Origin davranışı ilgili katkı ticket'larının sorumluluğundadır. Eski dosya adresine yeni isteğin iptal sonrası byte döndürmediği 39'da; gerçek arama ve yazma retleri ilgili keşif/katkı ticket'larında doğrulanacak. Bu ticket yeni Library tool'u, media route'u, upload, Origin domain şeması veya ADR-0003 yazma davranışı eklemez.

## Tam doğrulama

Temiz disposable DB ve S3 stub ile ikinci `bun run verify` koşusu exit 0 ile tamamlandı:

- Oxlint + Oxfmt (mevcut 15 uyarı, hata yok), strict TypeScript, Knip.
- Bun coverage: 111 pass, 0 fail (18 test file; bir yeni revocation contract testi, genişletilmiş owner sınır testi).
- Production build ve gzip gate: 925,687 / 926,720 byte (905 KiB); mevcut gate değişmedi.
- Playwright: production 79/79 (51.6s), development 79/79 (1.7m); yeni gerçek owner revocation akışı iki ortamda da geçti, skip yok.
- Storybook build, Vitest browser interaction 139/139 (64 test file), static Playwright 37/37.

İlk tam koşuda Bun 111/111, production 79/79 ve yeni revocation akışı development'ta geçti; mevcut Restore to Active development testinin restore sonrası URL kontrolü 5 saniyede tamamlanmadı (78 pass, 1 fail). Ticket kapsamı dışındaki kod/test değiştirilmeden, temiz DB ve storage ile tam koşu tekrarlandı; aynı test dahil tüm kontroller geçti. Mevcut Vite/Storybook build ve development uyarıları başarısız kontrole yol açmadı. PostgreSQL 18.7 CI, gerçek uzak HTTPS/OAuth/R2, gerçek Library tool ve dosya endpoint'leri bu lokal doğrulamada çalıştırılmadı.

İnceleme sonrası güncel [rate limit, iptal ve ürün istemcisi doğrulaması](review-fixes.md).
