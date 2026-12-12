# 36: MCP ile bilinen Collection'ı keşfetme ve açma

**Spec:** [Ajanla Kütüphanede İçerik Keşfetme](../spec.md)

**What to build:** Yetkili Codex ve Claude Code, açık istekle Collection ağacını keşfedebilsin ve bilinen Collection'ı rehberliği, alt Collection'ları ve kısa doğrudan kayıtlarıyla açabilsin.

**Blocked by:** [07 — Collection amacı, açıklaması ve notu](../../03-collection-guidance/tickets/07-collection-guidance.md), [35 — Agent connection iptali](../../17-agent-connections/tickets/35-revoke-connection.md)

**Status:** done

## Acceptance criteria

- [x] Codex ve Claude Code ile açık istek üzerine Space ve alt Collection ad/kimlik/kapsamları keşfedilir.
- [x] Bilinen Breadcrumb Collection amacı, açıklaması, notu, varsayılan görünümü, alt Collection'ları ve kısa doğrudan Active Item listesiyle açılır.
- [x] read izni olmayan veya iptal edilen bağlantı reddedilir; belirsiz ad ayırt edilir.

## Implementation and verification

- `list_collections` Space'leri veya seçili Collection'ın doğrudan çocuklarını kimlik, kapsam yolu ve kısa açıklamayla sayfalar. `open_collection` bilinen adı veya kimliği kullanır, rehberliği ve web ile aynı doğrudan Active Item özetlerini döndürür.
- Codex CLI 0.177.3, Claude Code 2.1.346 ve MCP SDK ile izole PostgreSQL 18.7 üzerinde doğrulandı (`148146b`). İki gerçek istemci de aynı Breadcrumb kimliğini adla ve kimlikle açtı. Belirsiz ad `CONFLICT`, eksik Read izni `FORBIDDEN`, iptal edilmiş bağlantı HTTP 401 döndürdü.
- Başlangıç Space'leri owner akışında hazırlanır. MCP okuması salt okunur PostgreSQL transaction kullanır. Başlangıç işaretçisi eksik bir Library'deki okuma, MCP SDK regresyon testiyle sınandı.
