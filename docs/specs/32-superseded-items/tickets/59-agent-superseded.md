# 59: Ajanın yerine geçeni görmesi

**Spec:** [Yerine Yenisi Geçen Item'ı Gösterme](../spec.md)

**What to build:** Yetkili ajan arama yaparken, Collection açarken ve Item okurken yerine yenisinin geçtiğini görüp yeni Item'ı kimliğiyle açabilsin.

**Blocked by:** [58 — Search ve Command Palette'te "Superseded by"](58-superseded-in-search.md)

**Status:** done

## Acceptance criteria

- [x] `search_library` ve `open_collection` Item özetleri en çok 3 kayıtlı `supersededBy` ile `supersededByCount` döndürür.
- [x] `read_item` bütün yerine geçenleri `supersededBy` ile verir; mevcut `relationships` alanı aynı kalır.
- [x] Her kayıt `id`, `title`, en çok 200 karakterlik `scope`, `lifecycle`, `validity` ve ilişki `origin` değerini taşır; yerine geçen yoksa liste boş ve sayı 0'dır.
- [x] Trashed yerine geçen kimliği veya adıyla sızmaz. Sahiplik ve `read` izni her istekte uygulanır.
- [x] Araç açıklamaları ve kullanım rehberi, yerine geçeni okumayı, `scope` karşılaştırmasını ve ajan kökenli ilişkiyi kullanıcı kararı saymamayı söyler.
- [x] MCP istemcisi testi, eski Item'dan yenisine yalnız dönen kimlikle ulaşır.
- [x] PRD §10.3 yeni bilgiyi anlatır.
