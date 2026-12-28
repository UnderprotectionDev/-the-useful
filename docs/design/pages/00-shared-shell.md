# 00 · Shared Shell

Ortak bileşenler: [Design System](design-system.md). Kabuk: [Shared Shell](00-shared-shell.md). Durumlar: [Shared Dialogs & States](17-shared-dialogs-and-states.md).

| Ekran | Ne çizilir |
| --- | --- |
| 00.1 · Library shell | Library, All Items, Inbox, Trash, Search, New Item |
| 00.2 · Collection tree | 10 Space: Design, Engineering, Product, AI & Workflows, Gaming, Writing, Research, Music, Reading, Personal |
| 00.3 · Account navigation | Sign out, Agent connections, Settings, Unreviewed agent items |

**Kabuk: Rail + Tabs.** Solda 60px rail durur; üstten alta Search, All Items, Inbox, Review, New Item, altta Trash ve hesap bulunur. Inbox ve Review sayıları yalnız rail rozetlerindedir; Review rozeti yalnız Unreviewed agent items sayısı 0'dan büyükken görünür. New Item tek pembe öğedir; üzerine gelince ya da odaklanınca kaydedeceği yeri gösterir ("Saves to Research / Examples / Mobile apps"). Collection dışında hedef Inbox'tır. Search, sayfadan ayrılmadan Library kapsamlı [Command Palette](10-command-palette.md) açar; /search sayfasında seçili görünür ve arama alanına odaklanır.

Üst satırda Home düğmesi, pin'ler, açık sayfa sekmeleri ve "N open" menüsü durur. Pin'ler 32px Space renginde harf kareleridir; yalnız seçili pin adıyla genişler. Seçili pin ayrıca sekme açmaz. Açılan Collection ve Item'lar sekme olarak kalır; sekmeler ad ve yol alt yazısı taşır, × ile kapanır. "N open" ve pin simgesinin yanındaki ok aynı sayfa listesini açar: arama kutusu, Open, Pinned ve Recently closed filtreleri, tam yollar. "N open" Open filtresiyle, pin oku Pinned filtresiyle başlar. Sabitlenmiş sayfalar açık sayılır ve listeden kapatılamaz; Close unpinned diğer sekmeleri kapatır. Home'da seçili sekme yoktur.

İçerik başlığındaki breadcrumb gezilebilir. Bir segment o ataya gider, oku o düzeyin kardeş Collection'larını açar. İlk segment Space değiştiricidir; yazmak listeyi bütün Library'deki Collection'lara çevirir ve aynı adlı Collection'ları tam yolla ayırır ("Navigation in Design / Patterns", "Navigation in Engineering / UI"). Home'da breadcrumb yoktur; gezinme Space kartları, pin'ler ve aramayla başlar.

Sayfa dili `00.1 · Library shell · Collection · 1440` ve `00.1 · Library shell · Sub-Collection · 1440` ekranlarıdır: breadcrumb, 28px başlık ve sayı, "N Collections in X" satırı ve New Collection, kompakt Collection kartları (64px, 62×48 küçük resim, ad, sayı), ardından Item kartları (önizleme, başlık, "tür · kaynak"). Seçim beyaz halkayla gösterilir; renkli şerit yok.

**Çizilen ekranlar.** Paper'daki "00 · Shared Shell" sayfasında `00.1 · Library shell · Home · 1440` … `00.3 · Account navigation · Menu open · 1440` üç satırda durur: 00.1 (7), 00.2 (7), 00.3 (1). Yalnız 1440 masaüstü çizildi; dar ekran henüz çizilmedi.

**10 Space.** Library 10 Space'e bölünür. Renkler DS'teki 15 Space mürekkebinden gelir (DS · Foundations › Space inks); 10 Space'in her biri ayrı mürekkep taşır. Atama DS ile aynıdır: Design orchid, Engineering cornflower, Product yellow, AI & Workflows mint, Research moss, Writing apricot, Reading sky, Personal periwinkle, Gaming rose, Music seafoam. Home her Space için kompakt kart gösterir (alfabetik, 5×2): ad, Collection ve Item sayısı. Space değiştirici her Space'in Item sayısını gösterir.

## 00.1 · Library shell

**Artboard’lar**

- [x] `00.1 · Library shell · Home · 1440`: Library kökü; 10 Space kartı, Inbox'taki Item'lar, Space'lere son eklenenler
- [x] `00.1 · Library shell · Collection · 1440`: Examples; alt Collection'lar ve kendi Item'ları
- [x] `00.1 · Library shell · Sub-Collection · 1440`: Mobile apps; uzayan yol, seçili pin
- [x] `00.1 · Library shell · Item opened · 1440`: Collection üstünde Item modalı, üyelikler tek listede
- [x] `00.1 · Library shell · Item as page · 1440`: tam sayfa Item, "1 of 58 in Mobile apps"
- [x] `00.1 · Library shell · Many open · 1440`: "6 open" menüsü ve "already open" bildirimi
- [x] `00.1 · Library shell · New Item target · 1440`: "Saves to" ipucu

### İçerik ve eylemler

Rail'de Search, All Items, Inbox, Review, New Item, Archive, Trash ve hesap; üst satırda Home, pin'ler, açık sayfalar ve "N open"; aktif Collection yolu; klavye ile gezinme ve odak iadesi. Search ve Trash'in kendi ekranları [09 · Search](09-search.md) ve [08 · Archive & Trash](08-lifecycle.md) sayfalarındadır.

### Durumlar

- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- Library başlığında New Item görünür. Bu sekmede devam edilebilen taslak varsa eylem Resume draft olur ve rail'de kalem simgesi gösterilir.
- Başarı, boş içerik veya validation durumları ilgili eylemin sonucuna göre gösterilir.

**Spec:** [15-navigation](../../specs/15-navigation/spec.md). **İlgili kararlar:** [Library görünümü](03-library-browse.md) · [Space ve Collection hiyerarşisi](../../adr/0001-space-kok-koleksiyondur.md).

## 00.2 · Collection tree

**Artboard’lar**

- [x] `00.2 · Collection tree · Siblings · 1440`: segment oku kardeş Collection'ları açar
- [x] `00.2 · Collection tree · Space switch · 1440`: ilk segment Space değiştirici
- [x] `00.2 · Collection tree · Jump to Collection · 1440`: Library genelinde Collection araması, tam yol
- [x] `00.2 · Collection tree · Collection menu · 1440`: Open in new tab, New Collection inside, Rename, Move to, Delete Collection
- [x] `00.2 · Collection tree · Multi-select · 1440`: Move to, Add to Collection, Tag, Move to Trash
- [x] `00.2 · Collection tree · Drag to move · 1440`: yol, alt Collection ve pin'ler bırakma hedefi
- [x] `00.2 · Collection tree · Item menu · 1440`: Move to ve Add to Collection üyelik seçicisi. Mevcut Membership satırları Added olarak görünür ve seçilemez.

### İçerik ve eylemler

10 Space; iç içe Collection, Create, Rename, Move; aynı adlı farklı Collection için tam yol. Gezinme Collection sayfasındaki alt Collection kartları ve breadcrumb'la yapılır: segment oku kardeşleri, ilk segment Space'leri açar; derin yolda ortadaki segmentler … menüsüne katlanır. Collection menüsünde Open, Open in new tab, Pin as tab, New Collection inside, Rename, Move to, Copy link, Delete Collection ve tam yol bulunur. Breadcrumb araması Collection'ları bütün Space'lerde tam yolla bulur; son satır yazılan metni Library kapsamlı Command Palette'e devreder.

### Durumlar

- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- Başarı, boş içerik veya validation durumları ilgili eylemin sonucuna göre gösterilir.

**Spec:** [02-organize](../../specs/02-organize/spec.md) · [15-navigation](../../specs/15-navigation/spec.md). **İlgili karar:** [Space ve Collection hiyerarşisi](../../adr/0001-space-kok-koleksiyondur.md).

## 00.3 · Account navigation

**Artboard’lar**

- [x] `00.3 · Account navigation · Menu open · 1440`: Unreviewed agent items, Agent connections, Settings, Sign out

### İçerik ve eylemler

Sign out, Agent connections, Settings, Unreviewed agent items; her giriş ilgili ticket fazında eklenir. Archive da bu menüdedir; rail'de Archive ve Agent connections yer almaz. Import folder or ZIP düğmesi rail'de New Item'ın altında, üzerine gelince veya odaklanınca görünür. Menü rail'in altındaki avatardan açılır; üstte Library özeti durur. Export Settings'in içindedir. Unreviewed agent items sayısı 0 iken "All reviewed" gösterir; rail'deki Review girişi bu durumda gizlidir.

### Durumlar

- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- Başarı, boş içerik veya validation durumları ilgili eylemin sonucuna göre gösterilir.

**Spec:** [01-private-access](../../specs/01-private-access/spec.md) · [17-agent-connections](../../specs/17-agent-connections/spec.md) · [23-review-agent-items](../../specs/23-review-agent-items/spec.md) · [30-library-export](../../specs/30-library-export/spec.md).
