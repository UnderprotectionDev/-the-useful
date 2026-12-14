# 41: Ajanla URL ve metin Item oluşturma

**Spec:** [Ajanla Yeni Kayıt Ekleme](../spec.md)

**What to build:** Create izinli ajan kullanıcının açık isteğiyle URL ve metin Item'ını doğru kimlikli hedefe veya Inbox'a ekleyebilsin. Tekrar kontrolü, varsayılan durumlar ve Origin kuralları uygulansın.

**Blocked by:** [37 — MCP ile göreve göre kapsamlı arama](../../18-agent-discovery/tickets/37-agent-search.md)

**Status:** done

## Acceptance criteria

- [x] Codex ve Claude Code create izniyle URL/metin Item oluşturur; kimlikli hedef veya Inbox seçilir.
- [x] Belirsiz/olmayan hedef adında rehberlik kullanıcıya sormayı sağlar; belirtilmeyen hedef Inbox'tır.
- [x] Item Active, Raw, Unspecified Stance ile görünür; ajan açıklaması ve teknik gözlem kendi Origin'iyle kişisel not/doğrulamadan ayrılır.
- [x] Normalize URL eşleşmesinde mevcut kimlik döner; açık override ile ayrı Item oluşur.
- [x] Read-only, iptal edilmiş bağlantı ve tutum/durum/kural belirleme girişimi reddedilir.

## Implementation and verification

- Codex CLI 0.177.3 ve Claude Code 2.1.346, seçilen Collection’a bir URL ve Inbox’a bir metin kaydetti. İkisi de belirsiz ve bulunamayan hedef için açıklama istedi. Normalize URL tekrarında mevcut kimliği aldı ve açık istekle ayrı Item oluşturdu.
- Owner Item detail, iki bağlantının açıklamasını ve teknik gözlemini kendi Origin’iyle gösterdi. İzole PostgreSQL ve MCP SDK testleri varsayılan durumları, Archived URL tekrarını, güncel `create` iznini ve korunan alanların reddini doğruladı.
- `89bc18a` üzerinde `bun run verify` geçti. Development tarayıcı koşusu ayrı hazırlanmış test verileriyle, üç worker ve 60 saniyelik test süresiyle çalıştı.
