# 45: Ajan kullanım rehberi ve hata yorumlama

**Spec:** [Ajan Kullanım Rehberliği](../spec.md)

**What to build:** Kullanıcı bağlantı rehberinde kütüphanenin açık istekle kullanımını, bağlamlı keşfi, metadata yorumunu, çelişki ve hata durumlarında doğru ajan davranışını bulabilsin.

**Blocked by:** [40 — Ajanla izinli alt Collection açma](../../20-agent-subcollection/tickets/40-agent-subcollection.md), [43 — Ajanın el değmemiş kendi Item'ını atomik düzeltmesi](../../22-agent-revise/tickets/43-agent-revise.md)

**Status:** done

## Acceptance criteria

- [x] Kurulumdan erişilen rehber açık talep, bilinen koleksiyonu açma, kapsamlı arama, seçili tam kaydı okuma ve ilgili dosya seçimini anlatır.
- [x] Tutum/olgunluk/geçerlilik, kapsamlı doğrulama, eski ve olumsuz örnekler, proje çelişkisi ve kullanılan kayıtları bildirme açıklanır.
- [x] Boş sonuç, izin/geçici sunucu hatası, eksik dosya, belirsiz ad, tekrar ve başarısız güncelleme/oluşturma farklı ele alınır.
- [x] İki hedef istemcide örnek görevle rehberliğin davranışı gözlenir; sistem yetki denetimi sürer.

## Implementation and verification

- **Agent usage guide** kurulum penceresinden ve Agent connections ekranından açılır. MCP SDK, kimliği doğrulanan istemcilere aynı metni başlangıç yanıtında iletir. Tarayıcı testi klavye odağını, kurulumdan sonra yeniden açmayı ve dar ekranda kaydırırken görünen kapatma düğmesini doğruladı.
- Codex CLI 0.177.3 ve Claude Code 2.1.346, `c0d8baf` uygulama kodunda örnek Collection yolunu çözerek seçilen Item’ları okudu. İki istemci de proje çelişkisini, doğrulama kapsamını, Avoid örneğini ve boş arama sonucunu açıkça bildirdi. Library istenmeyen örnekte MCP araçlarını çağırmadılar. Salt okunur bağlantılarla yapılan oluşturma denemeleri `FORBIDDEN` döndürdü ve Owner aramasında yeni Item bulunmadı.
- `788ac25` üzerinde izole PostgreSQL 16.15 ve bellek içi S3 uyumlu test servisiyle `bun run verify` geçti. Production ve development tarayıcı koşuları aynı başlangıç verisinin ayrı kopyalarını kullandı. Önceki koşularda zaman aşımına uğrayan klavye gezinmesi, development için iki işçi ve test başına 60 saniye sınırıyla geçti. Her iki modda 91 tarayıcı senaryosu geçti. Client paketi 943.284 gzip bayt ölçüldü ve 922 KiB sınırı içinde kaldı.
- Standards incelemesinde başlık sırası ve kapatma düğmesinin görünürlüğü düzeltildi. Spec incelemesinde mükerrer Source için kullanıcı kararı ve görsel hata durumları açıklandı.
