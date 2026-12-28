# 10 · Command Palette

Ortak bileşenler: [Design System](design-system.md). Kabuk: [Shared Shell](00-shared-shell.md). Durumlar: [Shared Dialogs & States](17-shared-dialogs-and-states.md).

| Ekran | Ne çizilir |
| --- | --- |
| 10.1 · Command Palette | Mod+K, rail Search, Search in {Collection}, breadcrumb araması |
| 10.2 · Content actions | Copy, Open image, Download file, Open Item |
| 10.3 · Template in Palette | Değişken alanları, varsayılanlar, doldurulmuş metin, Copy, Back |

## 10.1 · Command Palette

**Artboard’lar**

- [ ] `10.1 · Command Palette · Initial · 1440`
- [ ] `10.1 · Command Palette · Search results · 1440`

### İçerik ve eylemler

Mod+K, rail'deki Search, "Search in {Collection}" ve breadcrumb araması aynı Palette'i açar. Mod+K ve rail boş sorgu ve Library kapsamıyla, Collection girişi o Collection ve alt Collection'larıyla, breadcrumb yazılan metinle başlar; boş sorgulu Collection kapsamı içeriğini listeler. Search Items and Collections, Open, Copy, New Item; sonuç listesinin sonundaki View all results aynı aramayı tam sayfa [Search](09-search.md)'te açar, Palette sayfalanmaz; odaktaki uygun parametresiz metin en fazla iki klavye eyleminde kopyalanır; Escape ve odak iadesi.

### Durumlar

- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- Başarı, boş içerik veya validation durumları ilgili eylemin sonucuna göre gösterilir.
- Birden çok kelime başlık, içerik, Tag ve Collection yolunda birlikte aranır; adı sorguyla aynı olan Collection önce, sonra başlığı eşleşen Item'lar gelir. Sonuç yoksa yakın bir yazım önerilir. Sonuç beklenirken Enter ilk sonucu geldiğinde açar; yazmaya devam etmek bunu iptal eder.
- 640px altında yalnız sonuç listesi görünür; önizleme ve Content eylemleri gizlenir, sonuca dokunmak onu açar. Searching…, hata ve Retry, geçersiz sorgu ve No results listenin yerinde gösterilir.

**Spec:** [16-palette](../../specs/16-palette/spec.md).

## 10.2 · Content actions

**Artboard’lar**

- [ ] `10.2 · Content actions · Text actions · 1440`
- [ ] `10.2 · Content actions · File actions · 1440`

### İçerik ve eylemler

Copy, Open image, Download file, Open Item; yalnız uygun eylemler; Collection açma.

### Durumlar

- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- Başarı, boş içerik veya validation durumları ilgili eylemin sonucuna göre gösterilir.

**Spec:** [16-palette](../../specs/16-palette/spec.md).

## 10.3 · Template in Palette

**Artboard’lar**

- [ ] `10.3 · Template in Palette · Fill variables · 1440`

### İçerik ve eylemler

Değişken alanları, varsayılanlar, doldurulmuş metin, Copy, Back; detail açılmaz; özgün metin değişmez.

### Durumlar

- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- Başarı, boş içerik veya validation durumları ilgili eylemin sonucuna göre gösterilir.

**Spec:** [29-templates](../../specs/29-templates/spec.md).
