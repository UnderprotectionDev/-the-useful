# 40: Ajanla izinli alt Collection açma

**Spec:** [Ajanla Alt Koleksiyon Açma](../spec.md)

**What to build:** Create izinli ajan açık istekle mevcut Collection altında alt Collection açabilsin. Aynı üst/ad tekrarında mevcut kimlik dönsün ve Origin görünür olsun.

**Blocked by:** [36 — MCP ile bilinen Collection'ı keşfetme ve açma](../../18-agent-discovery/tickets/36-agent-open-collection.md)

**Status:** done

## Acceptance criteria

- [x] Create izinli ajan Engineering altında Drizzle adında Collection açar; açıklama isteğe bağlıdır.
- [x] Aynı üst/ad tekrarında mevcut kimlik döner; webde oluşturucu bağlantı görünür.
- [x] Read-only ve iptal edilmiş bağlantı, kök Space oluşturma ve sonradan rename/edit/move/delete girişimleri reddedilir.

## Implementation and verification

- `create_collection` güncel Create izni ve mevcut üst Collection kimliği ister. Aynı üstte trim ve NFC sonrası aynı ad varsa var olan kimliği döndürür. Web’de Collection guidance, Origin altında oluşturan bağlantının adını ve kimliğini gösterir.
- Codex CLI 0.177.3, Engineering altında açıklamasız Drizzle açtı ve tekrarda aynı kimliği aldı. Claude Code 2.1.346 aynı kimliği aldı ve Drizzle altında açıklamalı bir Collection oluşturup tekrarladı. MCP SDK ve PostgreSQL testleri eşzamanlı tekrarları, yetki sınırlarını ve kayıt durumunu doğruladı.
- Entegrasyon dalında `b270fb3` üzerinde `bun run verify` geçti. Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3 uyumlu test servisi kullanıldı. İlk uygulama koşusundaki development klavye gezintisi zaman aşımı, iki Playwright worker ile yapılan son koşuda tekrarlanmadı. PostgreSQL 18.7 yerelde çalıştırılmadı.
- 0016 migration’ı boş ve dolu veritabanlarında geçti. Mevcut 84 Collection’ın alanları korundu. Drizzle şema farkı bulmadı ve PostgreSQL 18 kurallarıyla Squawk lint geçti. Standards ve Spec incelemelerinin bulguları giderildi.
