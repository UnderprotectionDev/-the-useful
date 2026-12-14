# 44: Unreviewed agent items takip görünümü

**Spec:** [İncelenmemiş Ajan Kayıtlarını Takip Etme](../spec.md)

**What to build:** Kullanıcı tüm Active Raw ajan kökenli Item'ları üyelikten bağımsız sabit görünümde takip edebilsin ve Reviewed olanları görünümden çıkarabilsin.

**Blocked by:** [41 — Ajanla URL ve metin Item oluşturma](../../21-agent-contribute/tickets/41-agent-create-basic.md)

**Status:** done

## Acceptance criteria

- [x] Gezinmeden sabit görünüm açılır; Inbox'taki ve Collection üyeliği olan Active Raw agent Item'lar bulunur.
- [x] Kullanıcı kökenli, Archived/Trashed veya Reviewed Item filtrede görünmez.
- [x] Reviewed yapıldığında Item görünümden çıkar; Raw'a alınınca koşulları sağlıyorsa görünür.

## Implementation and verification

- Library gezinmesindeki **Review**, Inbox’taki ve Collection üyeliği olan Active Raw ajan Item’larını Origin ve Collection yollarıyla listeler. Çoklu üyelik tek sonuç üretir. Sayı sıfır olduğunda **Account** menüsü görünümü açar.
- Yetkili MCP SDK ve Playwright, Owner, Archived, Trashed ve Reviewed kayıtların listede yer almadığını, Reviewed olan kaydın listeden çıktığını ve Raw’a dönünce aynı Item olarak geri geldiğini PostgreSQL 18.7 ile doğruladı.
- Codex CLI 0.177.3 ve Claude Code 2.1.346, izole test Library’sine katkı ekledi. Aynı tarayıcı oturumunda inceleme görünümü yeniden açıldığında yeni Item’lar ve sayı güncellendi. Satırdan inceleme, boş görünüm ve Raw’a dönüş doğrulandı.
- `3cad85a` üzerinde izole PostgreSQL 18.7 ile `bun run verify` geçti. Playwright üretim ve geliştirme sunucularını sınadı.
