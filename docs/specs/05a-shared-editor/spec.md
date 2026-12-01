# Ortak Blok Tabanlı İçerik Editörü ve Sunumu

**Status:** done

## Problem Statement

Capture ve Item Detail ilk fazlarda temel içerik kaydetme, saklama ve okuma davranışlarını teslim etti. New Item'da ayrı textarea ve alanlardan oluşan karma içerik formu ise metin, kod, görsel ve dosyalarla doğal bir doküman gibi çalışmayı zorlaştırıyor. Edit Item fazını beklemek ve iki ayrı editör geliştirmek gereksiz tekrar ve içerik sözleşmesi değişikliği riski yaratıyor.

## Solution

New Item'da kullanıcı tek bir blok tabanlı Tiptap editöründe sıralı karma Content oluşturur; klavye, slash menu, toolbar, paste ve drop ile içerik ekler. Kaydedilen aynı sürümlü Content, Item Detail'de salt okunur Tiptap renderer ile gösterilir. Daha sonra Edit Item ekranı aynı editörü ve içerik sözleşmesini yeniden kullanır. Başlık, Source, Notes, Membership ve diğer Item metadata'sı Content'ten ayrı kalır.

## User Stories

1. Kütüphane sahibi olarak bir metin, kod, URL, görsel veya dosyayı doğrudan yapıştırıp kaydedebilmek istiyorum; hızlı kayıt ek adım gerektirmesin.
2. Bir Item'da başlıklar, listeler, tablo, kod, bağlantılar ve görselleri tek bir düzenlenebilir dokümanda bir araya getirmek; metni sınırlı yazı tipi, boyut, renk, vurgu ve hizalama seçenekleriyle biçimlendirmek istiyorum.
3. Slash menu ve toolbar ile blok eklemek, değiştirmek ve sıralamak; kodun dilini, dosya adını ve kullanım bağlamını kaydetmek istiyorum.
4. Dosyaları ve gerçek görselleri kaydetmeden önce görmek, kaldırmak ve özgün yollarını korumak istiyorum.
5. Ayrıntıda oluşturduğum yapıyı aynı sırayla ve okunabilir biçimde görmek, özgün kodu/metni kopyalamak ve dosyaları indirmek istiyorum.
6. Daha önce kaydettiğim Item'ların kimlikleri, içeriği, metadata'sı ve dosyaları aynen korunarak yeni sunuma geçmesini istiyorum.

## Implementation Decisions

- Bu ek faz Spec 04/05'i yeniden açmaz; tamamlanmış davranışların üzerine ortak içerik altyapısı ve kullanıcı deneyimi ekler. Spec 06'dan önce tamamlanır.
- [Tech Stack](../../TECH-STACK.md) birincil seçimleri geçerli: Tiptap 3.35.0 (React, Core, PM, StarterKit, TableKit, TaskList/TaskItem, CodeBlock, Suggestion, Placeholder, TextStyle/Color/FontFamily/FontSize, TextAlign ve Highlight), ortak Shiki 4.6.0 ve prosemirror-highlight 0.16.0, salt okunur `@tiptap/static-renderer`, shadcn/Base UI, Lucide. Dosya paste/drop için mevcut react-dropzone ve Tiptap FileHandler kullanılır. Sürümü belirtilmemiş gerekli paketler uyumlu sürümde pinlenir; bağımlılıklar ihtiyaç halinde eklenir.
- Tiptap dokümanı sürümlü kanonik Content sözleşmesidir. Strict Zod attribute/node doğrulaması ve ProseMirror `nodeFromJSON().check()` uygulanır. Desteklenen node/mark listesi açıkça tanımlanır; bilinmeyen, geçersiz veya izinsiz referans kabul edilmez. Kullanıcı HTML'i ya da kodu çalıştırılmaz. Geçici taslak asset referansları kalıcı dokümana yazılmaz.
- Ortak `items/content/` modülü node şeması, mevcut format dönüşümü, düz metin/kod/Markdown serialization ve asset referanslarını yönetir. Editör ve salt okunur renderer aynı şemayı kullanır. PostgreSQL'de tek kanonik içerik kaynağı bulunur; kalıcı iki ayrı içerik kopyası senkronize edilmez. Asset ilişkileri aynı işlemde tutarlı kalır; domain/route/query sınırları ve owner erişimi korunur.
- Mevcut sıralı Content kayıtları kayıpsız dönüştürülür; düz metin/kodun boşlukları, satır sonları, dil/dosya adı/usage, link URL'leri, asset kimlikleri, özgün adlar/yollar ve baytlar korunur. Item kimliği, Source, Notes, Origin, Membership, bağımsız durum eksenleri ve Created/Updated zamanları dönüşüm nedeniyle değişmez. Dönüşüm ve geçiş eski capture ile uyumlu olmalı; veri silme veya yeniden upload gerekmez. Geçersiz dönüşüm açıkça reddedilir.
- Rich text: paragraf, heading (1–6), bold/italic/underline/strike, inline code, font family/size ve sınırlı renk/highlight paletleri, hizalama, liste (girinti), task list, blockquote, table (satır/sütun, hücre işlemleri), horizontal rule, codeblock, bağlantı ve özel görsel/dosya node'ları. Görünüm zoom'u yalnız editör oturumuna aittir. Blok ekleme/düzenleme toolbar ve slash menu ile yapılır; markdown biçimlendirme kısayolları desteklenir. Düz metin/prompt/kod paste'inde özgün içerik sessizce değiştirilmez. Kod düzenleyicide Shiki renklendirmesi, dil seçimi, filename ve usage alanları, plain text fallback bulunur. Kod hiçbir zaman çalıştırılmaz.
- Yeni rich Content için Spec 04 karma kayıt üst sınırı 20 anlamlı üst düzey blok olarak uygulanır; liste/tablo iç yapısı tek üst düzey bloktur, boş düzenleme paragrafları sayılmaz. En fazla 20 dosya ve mevcut byte limitleri ayrı olarak korunur.
- Tiptap editör, selection, undo/redo ve içerik işlemlerinin sahibidir; Form başlık/metadata taslağını, validation ve submit sürecini; Query oRPC çağrısını yönetir. Editörün tamamı React state'e kopyalanarak ikinci bir editor state oluşturulmaz. Editör gerektiğinde lazy-loaded; salt okunur ekranda düzenleme runtime'ı yüklenmez.
- Kayıt taslağında File/Blob referansları ve geçici browser URL'leri ile gerçek görsel önizlemesi yapılır; kaldırılan/iptal edilen önizleme kaynakları serbest bırakılır. Save sırasında mevcut ortak asset hazırlama servisi ile özgün byte'lar private R2'ye aktarılır, asset kimlikleri geçici node referanslarını değiştirir ve Item/Content/Source/Membership atomik yayımlanır. Hata halinde yarım Item görünmez, taslak ve hedefler korunur, gereksiz hazırlanmış nesneler temizlenir. Disk staging/fallback veya public URL yoktur.
- İki eylemli hızlı capture, otomatik Title, açık Collection/Inbox hedefi, duplicate Source uyarısı, mevcut Item'ı açma, Source/Notes ayrımı korunur. Açıkça eklenen link blokları ve explicit Source URL'leri mevcut tekrar politikasına tabidir; prose içindeki inline link tek başına explicit Source yerine geçmez. Kaydetme başarısı mevcut tek Item detail kimliğini açabilmelidir.
- Item Detail salt okunur doküman yapısını korur; her uygun kod/metin bloğunun özgün kopyalama hedefi, ayrı Source eylemleri, gerçek görsel inceleme ve yetkili özgün dosya indirme sürdürülür. Rich text için seçili metin kopyalama ve ortak serializer sözleşmesi kullanılır, belirsiz toplu kopyalama yoktur.

## Testing Decisions

- Gerçek owner web route'u, oRPC sözleşmesi, izole PostgreSQL ve bellek içi S3-compatible endpoint en yüksek kabul sınırıdır. Schema ve dönüşüm/serialization değişmezleri feature-local bun:test ile doğrulanır. Browser akışları Playwright ve axe ile kontrol edilir.
- Mevcut 08/09/10/11 kabul testleri yeni sözleşmeyle güncellenir; davranış ve byte kontrolleri gevşetilmez. Test ortamında mevcut capture şemasında oluşturulmuş karma kayıt migration sonrası açılır ve korunmuş alan/byte değerleri karşılaştırılır; yeni oluşturulan kayıt reload sonrası aynı yapıyla açılır.
- Testler içerik ekleme, blok değişiklikleri/sırası, undo/redo, slash menu klavye odağı, codeblock dil/değer kopyalama, gerçek medya önizlemesi ve indirme, başarısız Save/retry, duplicate navigation, owner erişimi, iki eylem bütçesi ve responsive Save görünürlüğünü kapsar.
- Zod/ProseMirror geçersiz dokümanı ve geçici/izinsiz asset referansını yayımlamadan reddeder; render kullanıcı metnini kod olarak çalıştırmaz. Yetkisiz medya isteği reddedilir. `bun run verify`, migration tutarlılığı ve lint çalışır.

### Faz kabul senaryoları

- Tek kod, URL, metin, görsel veya dosya paste/drop → Save ile kaydedilir ve ayrıntısı açılır; ek metadata zorunlu değildir.
- Karma doküman slash menu veya toolbar ile oluşturulur; rich text, gerçek kod bloğu, görsel önizlemesi ve dosya node'ları sıra ile düzenlenir. Kaydedildiğinde salt okunur görünüm eşdeğerdir; özgün kod/metin ve dosya içeriği alınabilir.
- Eski karma Item yeni sözleşmeye geçtiğinde aynı URL ile açılır ve asıl içeriğini, kaynak/üyelik bilgilerini ve zamanlarını korur.
- Dosya veya Save hatasında taslak ve hedefler korunur; kullanıcı yeniden deneyebilir. Duplicate Source uyarısı doğru mevcut Item'ı açar.

## Out of Scope

- Mevcut Item'ı kalıcı olarak güncelleme, Revision, autosave, eşzamanlılık, Lifecycle düzenleme ve Item metadata edit işlemleri Spec 09 / Ticket 18 ve takip eden ticket'larda; ortak editör burada yeniden kullanılabilir hale getirilir.
- CodeMirror tabanlı ayrı özgün kaynak dosyası editörü (dosya sekmeleri, undo/redo, encoding ve satır sonu) Ticket 18'de kalır; bu fazın Tiptap codeblock'u doküman içindeki kod içindir.
- Inbox/Collection listeleme, Relationships, durum yönetimi, klasör/ZIP import, dosya ağacı/paket, bölge yorumları, parametreli şablonlar, MCP ve tam export sonraki spec'lerdedir. Bu faz onların ihtiyaç duyduğu ortak serialization ve asset referans sözleşmesini sağlar; yeni ekran veya tool eklemez.
- Tam CommonMark round-trip, kod çalıştırma, terminal, LSP ve genel amaçlı Markdown/HTML editörü kapsam dışıdır; özgün saklanan dosyalar ve codeblock metni kayıpsızdır.

## Further Notes

- Bu ek faz [04 — Capture](../04-capture/spec.md) ve [05 — Detail](../05-detail/spec.md) teslimlerinin kullanıcı deneyimi ve ortak içerik modeli takibidir. [06 — Inbox](../06-inbox/spec.md) başlamadan tamamlanır; [09 — Edit Item](../09-manage/tickets/18-edit-item.md) aynı editörü kullanır.
- PRD izlenebilirliği: FR-05, FR-06, FR-07, FR-09, FR-15, FR-27 · V-01, V-19, V-23; [PRD §6.5](../../PRD.md#65-içerik-ve-medya) · [Tech Stack](../../TECH-STACK.md) · [Structure](../../../structure.md).
- Tasarım: [04.1/04.2 Capture](../../design/pages/04-capture.md), [05.1/05.3 Item Detail](../../design/pages/05-item-detail.md), [Design System](../../design/pages/design-system.md).
- Ticket'lar: [11A — Sürümlü ortak Content ve salt okunur sunum](tickets/11a-content-contract.md), [11B — Ortak Tiptap editörü ve New Item](tickets/11b-shared-editor.md).
- Erken teslim: Mevcut textarea capture formunda yerel görsel önizlemesi, okunabilir dosya boyutu, türe göre ayrılan içerik blokları, geniş ekranda ayrı metadata sütunu ve uzun taslakta görünür Save/Cancel, Spec 05 teslimiyle birlikte bu fazın parçası olarak önceden uygulandı. 11B bu davranışları ortak Tiptap editörüne taşır ve kabulünü 05A senaryolarıyla yeniden doğrular.
- Açık teknik kararlar: kesin custom node attribute şeması, migration ve önceki metnin kayıpsız temsili, paste önceliği ve inline link serialization. Bunları uygulama sırasında doğrulama kanıtlarıyla Tech Stack'te netleştir.
