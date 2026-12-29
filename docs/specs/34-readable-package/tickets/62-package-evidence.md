# 62: Pakette Source ve doğrulama ayrıntıları

**Spec:** [Okunabilir Collection Paketi](../spec.md)

**What to build:** Kullanıcı Item dosyasında bilginin nereden geldiğini ve hangi koşulda doğrulandığını okuyabilsin.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Her Source'un dolu URL, project, commit ve document alanları birlikte yazılır; URL iki yerde tekrarlanmaz.
- [ ] Güncel doğrulama scope, version, conditions, date, notes ve kökeniyle yazılır.
- [ ] Geçmiş doğrulamalar ayrı başlıkta ve geçmişe taşınma tarihiyle yer alır; Needs reverification durumundaki Item doğrulanmış görünmez.
- [ ] Çok satırlı veya Markdown işareti içeren değerler dosyanın yapısını bozmaz; boş bölüm yazılmaz.
- [ ] `manifest.json` biçimi ve Library export'un Markdown çıktısı değişmez.
- [ ] PRD §12.2 ve TECH-STACK yeni bölümleri anlatır.
