# 60: Ajanın üst Collection rehberliğini alması

**Spec:** [Üst Collection Rehberliğini Ajana İletme](../spec.md)

**What to build:** Yetkili ajan bir Collection açtığında, üst Collection'ların rehberliğini kaynağı belli ve sınırlı bloklar hâlinde alabilsin.

**Blocked by:** None (can start immediately)

**Status:** done

## Acceptance criteria

- [x] `open_collection`, `ancestorGuidance.entries` içinde rehberliği olan üstleri kökten yakına sırayla, kimlik ve adlarıyla döndürür. Boş üstler listelenmez, Space'te liste boştur.
- [x] Açılan Collection'ın kendi Purpose, Description ve Notes alanları eksiksiz kalır ve bütçeye girmez.
- [x] Toplam üst metin 8.000 karakteri aşmaz; yer önce en yakın üste verilir. Kesilen blok `truncated`, hiç sığmayanlar `omittedCount` ile belirtilir ve metin bozuk karakterle bitmez.
- [x] Sonraki Item sayfalarında `ancestorGuidance` null'dır.
- [x] Taşıma ve not düzenlemesi sonraki çağrıda görünür. Kardeş Collection'ların, başka ağaçların veya başka owner'ın rehberliği gelmez.
- [x] Araç açıklaması ve kullanım rehberi bağlam, çelişki ve kısaltma davranışını anlatır.
- [x] Codex ve Claude Code ile birer gerçek denemede ajan, yalnız üst notta yazan bir ilkeyi alt Collection'ı açarak bulur; sonuç ticket'a yazılır.
- [x] PRD §6.6 ve §10.3 yeni davranışı anlatır.

## Gerçek istemci doğrulaması

29 Aralık 2026'da Codex CLI 0.179.0 ve Claude Code 2.1.358, geçici PostgreSQL verisi ve ayrı Read bağlantılarıyla gerçek MCP araç çağrısı yaptı. Her istemci yalnız Combat için bir `open_collection` çağrısı yaptı. İstekte notların içeriği yer almadı.

İki istemci de Combat'ın kendi notunu `Keep controls readable.` ve `ancestorGuidance` içindeki Kule notunu `Şiddet yok. Keep the sapphire stairway silent.` olarak ayrı bildirdi. Her iki araç yanıtında Kule'nin kimliği ve adı, `truncated: false` ve `omittedCount: 0` vardı.

MCP SDK ile yapılan ikinci denemede Combat, Arena'ya taşındı. Yanıtta Kule'nin yerini Arena'nın notu aldı. Combat Kule'ye geri taşınıp Kule notu uzatılınca yanıt ilk 8.000 Unicode kod noktasını son 🎮 karakteriyle birlikte korudu. Kule `truncated: true` ve Games'in çıkarılması `omittedCount: 1` olarak döndü. İkinci Item sayfasında `ancestorGuidance` değeri `null` döndü.
