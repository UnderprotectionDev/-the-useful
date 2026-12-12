# 37: MCP ile göreve göre kapsamlı arama

**Spec:** [Ajanla Kütüphanede İçerik Keşfetme](../spec.md)

**What to build:** Yetkili ajan görevle ilgili kısa ve seçilebilir sonuçlar alabilsin. Web ile aynı kapsam, tekilleştirme ve geçmiş filtreleri kullanılsın, boş sonuç ve erişim hatası ayırt edilsin.

**Blocked by:** [36 — MCP ile bilinen Collection'ı keşfetme ve açma](../../18-agent-discovery/tickets/36-agent-open-collection.md)

**Status:** done

## Acceptance criteria

- [x] Codex ve Claude Code sidebar göreviyle ilgili kısa, sınırlı ve seçilebilir sonuç alır; devamı getirilebilir.
- [x] Web ile aynı kapsam, doğrudan üyelik seçimi, tekil kimlik ve geçmiş filtreleri uygulanır.
- [x] Archived/Deprecated açık filtreyle, tutum ve geçerlilikle ayırt edilir; Trash hiçbir sorguda dönmez.
- [x] Boş sonuç, izin ve geçici sunucu hatası ayrı anlaşılır.

## Implementation and verification

- `search_library` web aramasının kapsamını, sıralamasını, filtrelerini ve tekilleştirmesini kullanır. Kısa Item ve Collection sonuçları kimlikleriyle döner. `page` sıfırdan başlar, `hasNext` sonraki sayfayı belirtir.
- Codex CLI 0.177.3 ve Claude Code 2.1.346, izole PostgreSQL 18.7 üzerindeki aynı sentetik Library'de sidebar Item'ının aynı kimliğini ve 24+2 sayfayı aldı (`148146b`). Playwright ve MCP SDK ile doğrudan kapsam, tekilleştirme, bağımsız geçmiş filtreleri ve Trash dışlaması doğrulandı.
- İki istemcide de boş arama başarılı ve boş listelerle sonuçlandı. Ayrı testlerde Read izni kapalıyken `FORBIDDEN`, arama altyapısı geçici olarak kullanılamadığında `SERVICE_UNAVAILABLE` döndü. MCP SDK ile canlı izin değişikliği ve iptal sınandı.
