# 60: Ajanın üst Collection rehberliğini alması

**Spec:** [Üst Collection Rehberliğini Ajana İletme](../spec.md)

**What to build:** Yetkili ajan bir Collection açtığında, üst Collection'ların rehberliğini kaynağı belli ve sınırlı bloklar hâlinde alabilsin.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] `open_collection`, `ancestorGuidance.entries` içinde rehberliği olan üstleri kökten yakına sırayla, kimlik ve adlarıyla döndürür. Boş üstler listelenmez, Space'te liste boştur.
- [ ] Açılan Collection'ın kendi Purpose, Description ve Notes alanları eksiksiz kalır ve bütçeye girmez.
- [ ] Toplam üst metin 8.000 karakteri aşmaz; yer önce en yakın üste verilir. Kesilen blok `truncated`, hiç sığmayanlar `omittedCount` ile belirtilir ve metin bozuk karakterle bitmez.
- [ ] Sonraki Item sayfalarında `ancestorGuidance` null'dır.
- [ ] Taşıma ve not düzenlemesi sonraki çağrıda görünür. Kardeş Collection'ların, başka ağaçların veya başka owner'ın rehberliği gelmez.
- [ ] Araç açıklaması ve kullanım rehberi bağlam, çelişki ve kısaltma davranışını anlatır.
- [ ] Codex ve Claude Code ile birer gerçek denemede ajan, yalnız üst notta yazan bir ilkeyi alt Collection'ı açarak bulur; sonuç ticket'a yazılır.
- [ ] PRD §6.6 ve §10.3 yeni davranışı anlatır.
