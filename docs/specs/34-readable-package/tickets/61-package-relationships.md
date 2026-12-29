# 61: Pakette ilişkiler ve eski bilgi uyarısı

**Spec:** [Okunabilir Collection Paketi](../spec.md)

**What to build:** Kullanıcı indirdiği paketin Item dosyasında ilişkileri okuyup ilgili dosyaya geçebilsin, yerine yenisi geçen veya Deprecated bilgiyi dosyanın başında görebilsin.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] İki ucu da pakette olan her ilişki iki Item dosyasında da doğru yön adıyla yazılır; ajan kökenli olan belirtilir.
- [ ] Bağlantılar iç içe klasörlerde, çok üyelikli Item'ın her kopyasında ve özel karakterli adlarda var olan kanonik dosyaya gider.
- [ ] Pakette yerine geçeni olan Item bunu dosyanın başında gösterir; birden çoksa hepsini listeler. Deprecated ayrıca belirtilir.
- [ ] Collection `README.md` ve `INDEX.md` listelerinde Deprecated Item ayırt edilir.
- [ ] Diğer ucu pakette olmayan ilişkinin adı, kimliği veya sayısı yazılmaz; kök `README.md` ve `INDEX.md` genel sınırı söyler. Archived seçeneği açılıp kapatılınca kural doğru uygulanır.
- [ ] `manifest.json` biçimi ve Library export'un Markdown çıktısı değişmez.
- [ ] PRD §12.2 ve TECH-STACK yeni bölümleri anlatır.
