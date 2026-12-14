# 42: Ajanla atomik görsel ve çok dosyalı katkı

**Spec:** [Ajanla Yeni Kayıt Ekleme](../spec.md)

**What to build:** Yetkili ajan görsel ve çok dosyalı Item'ı içerik, üyelik, etiket ve ilişkileriyle birlikte atomik oluşturabilsin. Özgün dosyalar yeniden açılabilsin ve katkı kökeni izlenebilsin.

**Blocked by:** [39 — MCP ile gerçek görsel ve özgün dosya erişimi](../../19-agent-read/tickets/39-agent-read-files.md), [41 — Ajanla URL ve metin Item oluşturma](../../21-agent-contribute/tickets/41-agent-create-basic.md)

**Status:** done

## Acceptance criteria

- [x] Codex ve Claude Code çok dosyalı tarif ve görsel içeren Item oluşturur; sağlanan Membership, Tag ve Relationship aynı işlemde saklanır.
- [x] Dosya aktarımı başarısızsa görünür Item, yeni üyelik, etiket katkısı veya ilişki kalmaz; başarısızlık bildirilir.
- [x] Web ve MCP gerçek medya/dosyaları aynı yollar ve baytlarıyla açar.
- [x] Item, Content, Tag katkıları ve Relationship oluşturucu Agent connection ile ayırt edilir; ilişki hedefi değişmez.
- [x] Yüklenen dosyalar private R2 nesneleri olarak saklanır; sunucu diskine yazılmaz. R2 başarısızlığı kısmi kayıt bırakmaz.

## Implementation and verification

- Codex CLI 0.177.3 ve Claude Code 2.1.346, iki Collection üyeliği, Tag’ler ve mevcut Item’a Relationship içeren birer Recipe yayımladı. İki istemci özgün kod, ikili dosya ve PNG’yi aynı göreli yollarla tekrar açtı ve bayt eşitliğini doğruladı. Owner detail, görseli ve katkı kökenlerini gösterdi. İlişki hedefinin revizyonu değişmedi.
- Bellek içi S3 uyumlu test servisinde ikinci dosyanın yazımı başarısız olduğunda iki istemci 503 aldı. Kısmi R2 nesnesi veya Item kalmadı. PostgreSQL ve MCP SDK testleri ayrıca başarısız yayının geri alınmasını, parti sahipliğini, eşzamanlı yayınlamayı, yarıda kalan aktarımın temizlenmesini ve geri eklenen özgün dosyanın Origin bilgisini doğruladı.
- `89bc18a` üzerinde `bun run verify` geçti. PostgreSQL 18.7’de taze ve dolu veritabanı migration’ları, Drizzle ve Squawk kontrolleri geçti.
