# 11B: Ortak Tiptap editörü ve New Item

**Spec:** [Ortak Blok Tabanlı İçerik Editörü ve Sunumu](../spec.md)

**What to build:** New Item ayrı textarea ve teknik form blokları yerine tek bir Tiptap içerik editörü kullanabilsin. Capture ve Detail aynı sürümlü Content şemasını, node/serialization sözleşmesini ve medya akışını kullansın. Ortak editör ileride Edit Item'a yerleştirilebilsin.

**Blocked by:** [11A — Sürümlü ortak Content ve salt okunur sunum](11a-content-contract.md)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] New Item tek ortak Tiptap dokümanında paragraf/heading, biçimlendirme, normal/task liste, blockquote, tablo, inline code, link ve kod bloklarını oluşturabilir. Toolbar ve slash menu ile klavye/pointer üzerinden blok eklenir, düzenlenir, kaldırılır ve sıralanır; undo/redo çalışır. Kod alanında slash menu tetiklenmez, menü Escape ile kapanır ve odak editöre döner.
- [ ] Kod bloğu gerçek düzenlenebilir Tiptap codeblock'tur; Shiki renklendirmesi, dil seçimi, filename/usage ve plaintext fallback vardır. Özgün metin korunur, kod çalıştırılmaz. Markdown kısayolları biçimlendirme için kullanılabilir; paste edilen düz metin/prompt/kod sessizce dönüştürülmez.
- [ ] Görsel ve dosya node'ları paste/drop veya dosya seçme ile dokümanda doğru konuma eklenir; önizleme, alt metin, özgün dosya adı, göreli yol, boyut, kaldırma ve unsupported preview davranışı görünür. Geçici dosyalar ve browser URL'leri doğru yaşam döngüsüyle yönetilir.
- [ ] Tek içerikli paste/drop → Save iki eylemde tamamlanır. Başlık otomatik türetilebilir, metadata zorunlu değildir. Explicit Source ve link blokları tekrar kontrolüne girer; Cancel/Create separate Item/Open existing davranışları ve hedef Collection/Inbox korunur.
- [ ] Save, Form/Query/oRPC ve mevcut asset servisleri üzerinden geçer; özgün byte'lar yalnız private R2'ye yazar, geçici referanslar kalıcılaşmaz. Hata sonrası taslak ve hedefler korunur, atomik olmayan başarı gösterilmez. Tekrar deneme güvenlidir.
- [ ] Rich text + code + görüntü + dosya içeren kayıt açılışta Item Detail'de aynı sıralı içerik ve biçimle görünür; Copy, Download ve görsel inceleme korunur. Source, Notes, Origin ve Membership ayrı kalır.
- [ ] Editör, dar/geniş ekran ve klavye ile erişilebilir; uzun dokümanda Save/Cancel görünür kalır. Ortak editor bileşeni capture'a özgü Form/Mutation veya route bağımlılığı taşımaz; Ticket 18 mevcut Item düzenlemesinde aynı editörü kullanabilir.
- [ ] Eski textarea blok editörü kaldırılır; paralel kalıcı içerik formatı veya ikinci editor state bırakılmaz. Tüm 08–11 ve 05A kabul senaryoları, gerçek route/byte/a11y kontrolleri ve `bun run verify` geçer.
