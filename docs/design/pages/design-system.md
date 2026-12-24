# Design System

Paper’da iki kanonik sayfa: **DS · Foundations**, **DS · Components**. Önce kararlar verilir, sonra bileşenler çizilir. Patterns ayrı bir Paper sayfası değildir; aşağıdaki desenler [00 · Shared Shell](00-shared-shell.md), [17 · Shared Dialogs & States](17-shared-dialogs-and-states.md) ve feature ekranlarında çizilir. Ürün ekranları bunları yeniden tasarlamaz.

Kaynaklar: [PRD](../../PRD.md), [GLOSSARY](../../../GLOSSARY.md), [TECH-STACK](../../TECH-STACK.md).

Önerilen ürün yönü: sakin, içerik odaklı kişisel çalışma kütüphanesi. Görsel örnekler genişçe incelenebilirken teknik bilgi yoğun ama okunabilir kalır. Kayıt toplamak kolay, değerlendirmek bilinçli, yeniden kullanmak hızlı olmalıdır. Dashboard widget’ları, sahte veri, her içeriği aynı kart biçimine zorlama ve birden fazla bağımsız durumu tek puana indirme yok.

## DS.0 · Decisions

Kanonik Paper kaynağı: [The Useful Parts · Design System](https://app.paper.design/file/01M8EF78P0C03YQ3A55HK4REXC/p-1-0). Uygulama eşlemesi: [src/theme.css](../../../src/theme.css) (`src/styles.css` onu içe aktarır). Storybook (`bun run storybook`) canlı token ve primitive workshop'udur. Paper kanonik tasarım kararlarının kaynağı kalır; uygulamada `/design-system` route'u yoktur.

| Karar | Kapsam | Seçilen değer |
| --- | --- | --- |
| Görsel yön | Mood, marka, logo | Graphite + Riso inks; içerik renk getirir, pink eylem, focus ve seçili kontrol durumu. |
| Renk rolleri | Background, foreground, surface, muted, border, primary, focus, selected | Background `#151515`, sidebar `#0E0E0E`, card `#1E1E1E`, popover `#2F2F2F`, selection `#383838`, highlight `#FFFFFF1A` (menü/popover satırı), foreground `#F0F0F0`, primary `#FF48B0`, link `#FF7AC4`. |
| Semantik renk | Success, warning, danger, info; bağımsız durumlar | Success `#3DBE77`, warning `#FFB511`, destructive `#F65058`, info `#6CB4FF` (yalnız ikon/nokta); sembol/metin ile birlikte. |
| Tema | Light/Dark kapsamı, varsayılan tema | Dark only; OS tema seçiminden bağımsız. |
| Tipografi | UI, okuma, mono; font, boyut, weight, line height | Google Sans Code 7.001; MONO 0 / 1, wght 300–800; caption 11, label 13, body 15, title 17, h2 28, h1 32, display 52. |
| Spacing | Ölçek, kontrol içi, grup ve bölge aralıkları | 4px taban; 2/4/6/8/10/12/16/20/24/32/48/64px. 2 yığılı metin satırları arasında; 6 menü/liste popover iç boşluğu ve küçük kontrollerde ikon aralığı; 10 küçük kontrollerin yatay iç boşluğu. |
| Density | Liste satırı, galeri kartı, kontrol ölçüleri | Kontroller 28/32/40px; sidebar satırı 32px, property 36px, table 40px. |
| Layout | Sidebar, okuma alanı, resizable bölgeler, responsive genişlikler | Sidebar 240px, rail 56px, reading 720px; sm 640, md 900, lg 1200px. |
| Shape | Radius, border, elevation | 4/6/8/12/16/999px; yüzen katmanlarda shadow-popover/menu. |
| Icons | Lucide; boyut ve stroke | Lucide stroke 1.75; kontrol 14/16px, empty 20px. |
| Focus | Görünür klavye odağı, tab order | 2px `focus-ring` (primary) + 2px boşluk; boyalı yüzeyde boşluk `focus-ring-gap` ile yüzey renginde. Gri `ring` yalnız seçim ve hover içindir. Disabled %45. |
| Motion | Süre, easing, reduced motion | 120ms/180ms; cubic-bezier(0.2, 0, 0, 1); reduced motion. |
| Data display | Tarih, saat, dosya boyutu, yollar | İngilizce UI; sayılar, tarihler ve dosya yolları MONO 1. |
| Content rendering | Kod teması, Markdown, görsel aspect ratio ve fit | Code yüzeyi `#090909`, syntax renk rolleri ve diff token'ları; mevcut Shiki/Tiptap/preview stack. |

### Paper → code yorumları

- Spacing token adı Paper'da piksel değerini gösterir; Tailwind'de `--spacing: 4px` olduğundan Paper 16px → `p-4` / `gap-4`. Shadcn renklerini değiştirmek için semantic CSS değişkenlerini kullan; JSX'e hex renk kopyalama.
- Foundations tüm Components/Patterns için önceliklidir: Button, Input, Toggle ve menü satırı radius sm (6px); card/popover radius md (8px); dialog/command radius lg (12px); sheet radius xl (16px); checkbox radius xs (4px). Pill yalnız badge, avatar ve doğal yuvarlak seçim kontrollerine ayrılır. Kontrol yükseklikleri 28/32/40px; sidebar ve diğer navigasyon seçimi neutral selection + ağırlık. Destructive outline, yalnız açık yıkıcı onayda solid Scarlet. Checkbox, Radio, Switch seçili durumu primary pink; Checkbox, Radio, Switch ve Slider thumb'ında pointer hover 4px yumuşak pink halo (nötr hover kuralının tek istisnası), klavye focus'u solid 2px offset ring olarak ayrı kalır. Tüm hover'lar (ghost, link, toggle, liste/tablo satırı, sidebar, menubar) `highlight` kullanır; pressed ve açık durum bir kademe üstteki `pressed`, secondary dinlenme bir kademe alttaki `secondary`. Üçü de yarı saydam beyazdır, böylece rest → hover → pressed her yüzeyde açılır. Menü, Select, Combobox ve liste popover'ları 6px iç boşluk, `shadow-menu` kenarı ve `highlight` satır vurgusu kullanır. Dialog/form footer'ında ikincil eylem (Cancel) outline, birincil eylem solid pink; tüm metin alanları aynı `border-strong` çerçeveyi, hover'da `ring` kenarını kullanır. Kapalı Switch ve Slider rayı `input` (≥3:1). Card ve Dialog iç boşluğu 20px, başlık `title` 600.
- Pink (`primary`) yalnız birincil eylem, focus ring, seçili Checkbox/Radio/Switch, slider dolgusu ve link içindir; hover, ikon, avatar ve metin seçimi nötr kalır. Hata mesajı metni `text-foreground`; kırmızı sinyal alanın `destructive` çerçevesi veya ikonu ile verilir (destructive metin popover yüzeyinde 4.5:1'in altında kalır). Zengin metin renkleri saklanan değeri `data-color`'da korur, koyu temada okunur tonla gösterilir; highlight metni sabit `#151515`. Katmanlar: popover 50, sheet/drawer 60, sheet içinden açılan popover 62, toast 65, dialog 70, dialog içinden açılan popover 75. Toast böylece sıradan ve sheet popover'larının üstünde, modal dialog'un altındadır. Kırmızı yalnız çerçeve ve ikondadır; diff'te silinen satırın "−" işareti ikon sayılır.
- Ürün çerçevesi Rail + Tabs'tir ([Shared Shell](00-shared-shell.md)): solda 60px ikon rail'i, üst satırda pin'ler ve açık sayfa sekmeleri; Collection ağacı paneli yoktur, gezinme breadcrumb ve Collection kartlarıyla yapılır. Space sekmesi küçük ink kare + ad; seçili Space ad ve sayıyı taşıyan dolu ink pill olur, seçim yüzeyi nötr kalır.
- Durum panelleri nötr yüzey + küçük ink nokta kullanır; dolu ink yalnız sayı rozetlerindedir. Amber yalnız sahibin ilgisini bekleyen şeylerdedir: Needs reverification ve Unreviewed agent items sayıları ile Needs reverification / warning ikonu. Bunların dışında amber kullanılmaz; Inbox dahil diğer sayılar subtle gri. Item türü Badge değil, düz muted metindir; Stance outline pill'dir (varsayılan Badge), Rule `foreground` çerçeve ve kalın metinle ayrışır, Unspecified `subtle-foreground` metindir. Alert'ler aynı kutuyu kullanır, info/warning/destructive yalnız ikon rengiyle ayrılır. Grafik ink'leri Space ink'leridir; kategorik grafik Space'e göre bölünür.
- Ajanlar Item'ı doğrudan Raw kaydeder; onay kuyruğu yoktur. İnceleme görünümü "Unreviewed agent items", tek dolu eylemi "Mark as reviewed". Revizyon farkı kanonik diff görünümündedir: `code` yüzeyi, `code-foreground` metin, `diff-added`/`diff-removed` satır zemini, Previous/Current etiketleri.
- Dropdown ve Context Menu aynı Item eylem setini paylaşır: Open, Copy for agent, Download files, Copy link, Manage memberships ›, Edit Stance ›, ayırıcı, Move to Trash. Open'ın liste üzerinde dialog açtığı ekranlarda Open as page de vardır; Add to Collection…, Manage memberships altındadır. Menülerde kısayol harfi gösterilmez. Move to Trash 8 sn'lik Undo toast'u ile geri alınır (aksiyonu olan her toast 8 sn, düz onay toast'ları 4 sn, hata toast'ları kapatılana kadar kalır); Alert Dialog yalnız kalıcı silme içindir.
- Input ve Textarea read-only durumu `card` zemini ve `border-raised` çerçeve kullanır, hover'da değişmez; disabled alan placeholder'ı gösterir. Line Tabs hover'da yalnız metin rengini değiştirir, alt çizgi yalnız seçili sekmededir.
- Patterns yalnız sunumu tarif eder. Örnek veri ve akışlar domain davranışını, ADR'leri, izinleri veya ilgili ticket'ları değiştirmez.
- Workshop, Paper tuvalindeki 6 Foundations ve 17 Components artboard'unu gereksinim bazında eşler; birebir canvas sırası/sahte hover ve focus hücreleri yerine gerçek primitive state'leri. Kapsam matrisi `tests/storybook/design-system.spec.ts` içinde static Storybook index ile doğrulanır. Shared primitive story'leri colocated ve meta'da `component` ile bağlı; `autodocs` her story dosyasına açıklama, props tablosu ve story'lerden oluşan bir Docs sayfası üretir. Foundations MDX `.storybook/` altında; Storybook'ta Patterns bölümü yoktur. Paper metinleri tasarım referansı; keycap ipuçları, renkli yan şeritler veya ikincil solid pink eylemler eklenmez. Kbd primitive'i yalnız yardım metnindeki klavye referansı içindir; satır, menü veya kontrol yanında ipucu olarak gösterilmez.
- Vitest browser play/a11y story başına hata seviyesinde çalışır. Static Storybook üzerinde Playwright gerçek CSS state'leri, tema/font, focus ve responsive/axe screenshot baseline'ları sınar. Üretim/development uygulama E2E'leri ayrıdır.

## Foundations

### DS.1 · Color roles

- [ ] Token swatches: background, foreground, surface, muted, muted-foreground, border, primary, primary-foreground, ring, selection, destructive.
- [ ] Success, warning, danger, info: metin, ikon ve zemin rolleri; anlam yalnız renge bağlı değil.
- [ ] Seçilen temalarda gerçek metin, input, seçili satır ve odak örnekleri; erişilebilir kontrast.

### DS.2 · Typography

- [ ] Page title, section heading, body, label, caption, code/mono.
- [ ] Uzun başlık, çok dilli içerik, URL ve dosya yolu; UI İngilizce.

### DS.3 · Spacing, density & layout

- [ ] Spacing ölçeği; form, sidebar, liste, galeri yoğunluğu; okuma alanı.
- [ ] Desktop referans ve dar görünüm; panel yeniden boyutlandırma, scrollbar, taşma.
- [ ] Keyboard focus, hedef boyutları; dar görünümde kritik eylemler kaybolmaz.

### DS.4 · Shape, icons & motion

- [ ] Radius, border, elevation; dialog/popover/tooltip katmanları.
- [ ] Lucide ikonları, ikonlu/yalnız ikonlu kontrol, erişilebilir ad ve tooltip.
- [ ] Motion örnekleri; reduced motion.

## Components

shadcn/ui + Base UI primitive’leri ve Lucide ile eşleştirilebilir; burada API implementasyonu yapılmaz.

### DS.5 · Actions & forms

- [ ] Button (primary, secondary, subtle, destructive, icon), Input, Textarea, Select, Combobox, Checkbox, Radio, Switch.
- [ ] Default, hover, focus, active/selected, disabled, invalid, pending.
- [ ] Label, help text, validation.

### DS.6 · Navigation & layers

- [ ] Sidebar item/tree node, breadcrumb, tabs, separator, menu, popover, tooltip, dialog, resizable separator.
- [ ] Expanded/collapsed, active path, nested tree, keyboard focus, long path.
- [ ] Command input, result row.

### DS.7 · Feedback & data

- [ ] Badge, Tag chip, alert, toast, skeleton, spinner, progress, empty state.
- [ ] List row, gallery thumbnail, source link, file tree row, code block, copy/download affordance.
- [ ] No preview, image loading, unsupported file, error, success.

### DS.8 · Domain components

- [ ] Space/Collection node; Item gallery card ve list row aynı kimliği temsil eder.
- [ ] Item type: Reference, Recipe, Reusable Part, Principle, Note; boş seçim.
- [ ] Stance: Unspecified, Inspiration, Preference, Rule, Alternative, Avoid.
- [ ] Maturity: Raw, Reviewed.
- [ ] Validity: Unspecified, Verified, Needs reverification, Deprecated.
- [ ] Lifecycle: Active, Archived, Trashed.
- [ ] Origin: owner, Agent connection, AI service; kullanıcı notu ile ajan açıklaması ayrı.
- [ ] Membership path, Relationship type/target, source metadata, verification evidence.
- [ ] Agent connection read/create permission control; credential için yalnız kurgusal placeholder.
- [ ] Region comment marker, template variable field, original file path.

Durum eksenleri bağımsızdır: Reviewed teknik doğrulama değildir; Deprecated Archived değildir; Stance bir rating değildir. Ajan gözlemi kullanıcı doğrulaması olarak çizilmez.

## Patterns

### DS.9 · Shared shell and page header

- [ ] Sayfa başlığı, bağlam yolu, primary action, gezinme ve hesap girişleri.
- [ ] Kanonik kabuk: [00 · Shared Shell](00-shared-shell.md).

### DS.10 · Collection views and search

- [ ] Gallery/List switch, Collection guidance, child Collection, Item row/card, kapsam ve filtreler.
- [ ] Normal/History search, sonuç özeti ve tekil kimlik; boş sonuçta sorgu/kapsam değiştirme.

### DS.11 · Item detail and content

- [ ] Record header, content blocks (text, code, image, link, files), metadata ve ilişkiler.
- [ ] Kaynak ile kişisel not, ajan açıklaması, doğrulama ve geçmiş birbirinden ayrılır.
- [ ] File tree ve original file actions; statik preview; çalıştırma ortamı yok.

### DS.12 · Capture and edit

- [ ] Hızlı capture ile karma içerik, upload/drop/paste ve duplicate source.
- [ ] Paste/drop → Save: URL, metin, kod, tek görsel veya dosya için en fazla iki eylem; duplicate ve klasör/ZIP incelemesi ayrı. Odaktaki editör/dialog ikinci capture açmaz.
- [ ] İçerik editörü toolbar/slash menu, bloklar, kod ve dosya düzenleme; salt okunur görünümle tutarlı.
- [ ] Yeni Item açık Save, mevcut Item sıralı autosave. Hata sonrası içerik korunur.

### DS.13 · Command Palette

- [ ] Initial, search results, focused result, content actions, template filling.
- [ ] Mod+K, klavye odak geçişi, Escape, uygun parametresiz metin odaktayken en fazla iki eylemde Copy.

### DS.14 · Dialog and state patterns

- [ ] Dialog title, hedef, etki, Cancel, primary/destructive action; ayrı kalıcı silme onayı.
- [ ] Loading, Empty, Error, Validation, Saving, Saved, Save failed, Copy/download/upload feedback.
- [ ] Kanonik örnekler: [17 · Shared Dialogs & States](17-shared-dialogs-and-states.md). Feature’a özgü mesajlar ilgili alanda.

### DS.15 · Accessibility and stress cases

- [ ] Klavyeyle gezinme, menü/dialog focus, görünür klavye odağı, odak iadesi.
- [ ] Çok derin Collection ağacı, uzun URL/dosya yolu, uzun kod, büyük görsel, çok Item/Tag/Membership.
- [ ] Dar genişlik ve büyütülmüş yazı; kontrast ve renk dışı durum işaretleri.
