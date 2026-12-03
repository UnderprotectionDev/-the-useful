# 00 · Shared Shell

Ortak bileşenler: [Design System](design-system.md). Kabuk: [Shared Shell](00-shared-shell.md). Durumlar: [Shared Dialogs & States](17-shared-dialogs-and-states.md).

| Ekran | Ne çizilir |
| --- | --- |
| 00.1 · Library shell | Library, All Items, Inbox, Trash, Search, New Item |
| 00.2 · Collection tree | 10 Space: Design, Engineering, Product, AI & Workflows, Gaming, Writing, Research, Music, Reading, Personal |
| 00.3 · Account navigation | Sign out, Agent connections, Settings, Unreviewed agent items |

**Kabuk yönü: Atlas + Tabs.** Kalıcı sidebar yok. Üst çubukta Library düğmesi, Search, All Items, Inbox, Unreviewed agent items, Trash, New Item ve hesap durur. Library düğmesi Atlas'ı açar: solda aranabilir Space listesi (10+ Space için), sağda üzerine gelinen Space'in Collection ağacı. Üst çubuğun altındaki sekme şeridi çalışma setini tutar; sekmeler sabitlenebilir ve Space rengini taşır. Dar ekranda alt çubukta Tabs ve Library vardır; ikisi de alttan açılan sayfa olarak gelir. Artboard adları `Atlas+Tabs` ekiyle ayrılır.

**10 Space.** Library yaklaşık 10 Space'e bölünür. Renkler DS'teki 15 Space mürekkebinden gelir (DS · Foundations › Space inks); 10 Space'in her biri ayrı mürekkep taşır. Atama DS ile aynıdır: Design orchid, Engineering cornflower, Product yellow, AI & Workflows mint, Research moss, Writing apricot, Reading sky, Personal periwinkle, Gaming rose, Music seafoam. Atlas listesi her Space'in Item sayısını gösterir; "See all 10" Spaces sayfasını açar. Spaces sayfası her Space için kart gösterir: ikon, ad, Item ve Collection sayısı, son güncelleme ve üç Collection. Dar ekranda Library sayfası Space'leri iki sütunlu karolarla gösterir, böylece 10 Space kaydırmadan görünür.

## 00.1 · Library shell

**Artboard’lar**

- [ ] `00.1 · Library shell · Default · Atlas+Tabs · 1440`
- [ ] `00.1 · Library shell · Spaces · Atlas+Tabs · 1440`
- [ ] `00.1 · Library shell · Item peek · Atlas+Tabs · 1440`
- [ ] `00.1 · Library shell · Narrow · Atlas+Tabs · 390`
- [ ] `00.1 · Library shell · Narrow · Navigation open · Atlas+Tabs · 390`
- [ ] `00.1 · Library shell · Narrow · Navigation open · Space · Atlas+Tabs · 390`
- [ ] `00.1 · Library shell · Narrow · Tabs open · Atlas+Tabs · 390`

### İçerik ve eylemler

Library, All Items, Inbox, Trash, Search, New Item; Space ağacı, aktif Collection yolu; klavye ile gezinme ve odak iadesi.

### Durumlar

- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- Başarı, boş içerik veya validation durumları ilgili eylemin sonucuna göre gösterilir.

**Spec:** [15-navigation](../../specs/15-navigation/spec.md). **Araştırma:** [Kütüphane kabuk desenleri](../../research/library-shell.md) · [Space ağacı ve derinlik](../../research/sidebar-depth.md).

## 00.2 · Collection tree

**Artboard’lar**

- [ ] `00.2 · Collection tree · Expanded · Atlas open · 1440`
- [ ] `00.2 · Collection tree · Space scope · Atlas+Tabs · 1440`

### İçerik ve eylemler

10 Space; iç içe Collection, Create, Rename, Move; aynı adlı farklı Collection için tam yol. Atlas Space'i seçer ve o Space'in Collection ağacını gösterir; Collection menüsünde Open in new tab, New Collection inside, Rename ve Move to bulunur. Daha derin Collection'lar içerik alanındaki COLLECTIONS bölümünden açılır.

### Durumlar

- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- Başarı, boş içerik veya validation durumları ilgili eylemin sonucuna göre gösterilir.

**Spec:** [02-organize](../../specs/02-organize/spec.md) · [15-navigation](../../specs/15-navigation/spec.md). **Araştırma:** [Space ağacı ve derinlik](../../research/sidebar-depth.md).

## 00.3 · Account navigation

**Artboard’lar**

- [ ] `00.3 · Account navigation · Menu open · Atlas+Tabs · 1440`

### İçerik ve eylemler

Sign out, Agent connections, Settings, Unreviewed agent items; her giriş ilgili ticket fazında eklenir.

### Durumlar

- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- Başarı, boş içerik veya validation durumları ilgili eylemin sonucuna göre gösterilir.

**Spec:** [01-private-access](../../specs/01-private-access/spec.md) · [17-agent-connections](../../specs/17-agent-connections/spec.md) · [23-review-agent-items](../../specs/23-review-agent-items/spec.md) · [30-library-export](../../specs/30-library-export/spec.md).
