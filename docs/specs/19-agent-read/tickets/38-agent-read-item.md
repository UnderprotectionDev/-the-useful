# 38: Seçili Item'ın tam MCP okuması

**Spec:** [Ajanla Seçili Kaydı ve Gerçek Dosyaları Okuma](../spec.md)

**What to build:** Yetkili ajan seçili Item'ın tam metnini, kaynak ve metadata'sını, durumlarını, doğrulama geçmişini ve ilişkilerini okuyabilsin. Kimliği bilinen Archived Item da açılabilsin.

**Blocked by:** [28 — Güncel kaydı yeniden doğrulama](../../12-state/tickets/28-reverify-item.md), [36 — MCP ile bilinen Collection'ı keşfetme ve açma](../../18-agent-discovery/tickets/36-agent-open-collection.md)

**Status:** done

## Acceptance criteria

- [x] Seçili Item'ın metin, kod, Source, kişisel not, ajan açıklaması, Origin, Stance, durum, güncel/eski doğrulama ve uyumluluğu ayırt edilir.
- [x] Relationship türü ve hedef kimliği döner; hedef gerektiğinde ayrıca açılır.
- [x] Kimliği bilinen Archived Item açılır; Trash, izinsiz ve iptal edilmiş bağlantı erişimi reddedilir.

## Implementation and verification

- `read_item({ id })`, web ile aynı owner kapsamlı Item servisini kullanır. İçerik, Origin, kişisel not, Agent açıklaması, durum eksenleri ve doğrulama geçmişi ayrı alanlarda gelir.
- MCP SDK sözleşmesi tam ayrıntı eşitliğini, Relationship hedefini ve güncel Read iznini izole PostgreSQL 16 üzerinde sınadı. Read izni kapalı bağlantı reddedildi, iptal edilmiş bağlantı HTTP 401 aldı ve Trash açılmadı.
- Codex CLI 0.177.3 ve Claude Code 2.1.346, `9437f5c` ürün sunucusunda aynı Item'ın inline kodunu, kişisel notunu ve Relationship türünü aldı. İki istemci dönen kimlikle aynı Archived Item'ı açtı.
