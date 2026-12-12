# 34: Agent connection oluşturma ve izin yönetimi

**Spec:** [Ajan Bağlantılarını Yönetme](../spec.md)

**What to build:** Kullanıcı ayrı Agent connection'lar oluşturup read ve create izinlerini bağımsız yönetebilsin ve açık isteğe dayalı bağlantı talimatını görebilsin.

**Blocked by:** [01 — Codex ve Claude Code ile MCP teknik prototipini doğrulama](../../17-agent-connections/tickets/01-mcp-prototype.md), [32 — Kütüphane başlangıcı ve klavye gezinmesi](../../15-navigation/tickets/32-navigation.md)

**Status:** done

## Acceptance criteria

- [x] Kullanıcı gezinmeden bağlantı ekranına ulaşır ve Codex/Claude Code için ayrı bağlantılar oluşturur.
- [x] read ve create ayrı yönetilir; geçerli bağlantı izinli test isteğine erişir, izinsiz işlem reddedilir.
- [x] Kurulum rehberi açık kullanıcı isteğiyle başvuruyu belirtir.

## Implementation and verification

- Owner kabuğunda doğrudan Agent connections girişi ve `/agent-access`; ayrı adla oluşturma, bağımsız Read/Create, liste ve Manage permissions. Tek kullanımlık credential / setup diyaloğu ve kopyalama; Codex CLI ile Claude Code proje yapılandırması için environment referansı, açık kullanıcı isteği ve normal approval akışı.
- Kurulum ekranında istemci seçimi, kopyalanabilir Bash komutu ve varsayılan olarak maskelenen credential var. Komut, anahtarı terminalde gizli girişle alır ve istemciyi açar. Codex kullanıcı ayarlarına, Claude Code proje için local kapsama bağlantıya özgü bir environment referansı yazar. Yeni oturumlar için aynı komut ve saklanan credential kullanılabilir.
- Better Auth API key plugin'i owner'a bağlı hash-only credential ve izinleri PostgreSQL'de yönetir; public key-management endpoint'leri ve key ile owner session kapalıdır. Her MCP HTTP isteği yeniden doğrulanır. Yalnız `test_read` ve `test_create` permission tool'ları açıktır; asıl Library keşif/yazma/medya ve revocation sonraki ticket'larda.
- [Ticket 34 doğrulama kanıtı](../verification/agent-connections.md): izole gerçek PostgreSQL, sentetik S3 stub, MCP SDK contract ve gerçek owner Playwright akışı. Üç kriterin tamamı doğrulandı; gerçek uzak HTTPS, Google OAuth, R2 ve gerçek Library verisi kullanılmadı.
- Yeni kurulum komutları Codex CLI 0.177.3 ve Claude Code 2.1.346 ile geçici istemci ayarlarında doğrulandı. [Kurulum komutu kanıtı](../verification/agent-connections.md#kurulum-komutu-ve-anahtar-limiti-12122026): ilk kurulum, tekrar çalıştırma ve endpoint uyuşmazlığı denendi. Anahtar terminal çıktısında görünmedi ve istemci ayarlarında yalnız environment referansı saklandı.
