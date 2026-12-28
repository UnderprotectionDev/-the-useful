# 04 · Capture

Ortak bileşenler: [Design System](design-system.md). Kabuk: [Shared Shell](00-shared-shell.md). Durumlar: [Shared Dialogs & States](17-shared-dialogs-and-states.md).

| Ekran | Ne çizilir |
| --- | --- |
| 04.1 · Quick capture | New Item |
| 04.2 · Mixed capture | Metin, kod (language, filename, usage), görsel ve dosyalar |
| 04.3 · Duplicate source | Mevcut eşleşen Item, Open existing, Create separate Item, Cancel |
| 04.4 · Folder or ZIP capture | Özgün göreli yollar, dahil ve atlanan dosyalar |

## 04.1 · Quick capture

**Artboard’lar**

- [ ] `04.1 · Quick capture · URL · 1440`
- [ ] `04.1 · Quick capture · Text · 1440`
- [ ] `04.1 · Quick capture · Code · 1440`
- [ ] `04.1 · Quick capture · Single image or file · 1440`

### İçerik ve eylemler

New Item; URL veya metin, türetilen düzenlenebilir Title, hedef Collection veya Inbox; isteğe bağlı Item type, Tags, Stance; Save.

### Durumlar

- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- URL, metin, kod, tek görsel ve tek dosya: paste/drop → Save, en fazla iki eylem. Açık Space/Collection varsayılan hedef; diğer ekranlarda Inbox. Hedefler değiştirilebilir, tür/tutum/etiket zorunlu değildir.
- Görsel seçildiğinde veya yapıştırıldığında taslakta özgün dosyanın yerel önizlemesi, adı ve okunabilir boyutu gösterilir. Önizleme yükleme gerektirmez; desteklenemeyen önizlemeler dosya kaydetmeyi engellemez. ([05A](../../specs/05a-shared-editor/spec.md))
- Etkin editör veya dialog paste/drop işlemini kendi alır; ikinci capture açılmaz. Link metadata başarısız olsa da kayıt mümkün; kullanıcı alanları üzerine yazılmaz.
- Save failed: içerik ve hedefler korunur; Retry.
- Escape, dış tıklama ve X taslağı saklar. Bildirim taslağın bu sekmede kaldığını söyler. Taslak beklerken New Item girişleri Resume draft olarak adlandırılır ve taslağı mevcut hedefiyle açar. Cancel taslağı atar ve bildirim Undo sunar. Taslak varken sayfayı yenilemek veya kapatmak tarayıcının uyarısını gösterir. Oturum bittiyse kayıt hatası yeniden giriş yapmayı söyler ve taslağı korur.

**Spec:** [04-capture](../../specs/04-capture/spec.md).

## 04.2 · Mixed capture

**Artboard’lar**

- [ ] `04.2 · Mixed capture · Mixed content · 1440`
- [ ] `04.2 · Mixed capture · Uploading · 1440`

### İçerik ve eylemler

Metin, kod (language, filename, usage), görsel ve dosyalar; Source, Notes ayrı; Membership; klavye/drop/paste; hata sonrası içerik korunur. [05A](../../specs/05a-shared-editor/spec.md) ile New Item, toolbar/slash menu ve görsel/dosya node’ları olan ortak Tiptap blok editörünü kullanır; [05.3](05-item-detail.md) ile aynı editör bileşeni ve Content şeması.

### Durumlar

- Ortak editör toolbar: iki kademeli; blok tipi (Heading 1–6), font, boyut, hizalama, renk/highlight paletleri ve yerel zoom üstte; kompakt Lucide biçimlendirme, liste, ekleme ve blok araçları altta. Seçimden türetilen etkin durum, klavye odağı ve tooltip. Tablo seçildiğinde satır/sütun ve hücre işlemleri açılır. Dar ekranda gruplar sarılır. Inline link URL alanı yalnız link popover açıldığında gösterilir; slash menü ikon ve metinle blokları açıkça adlandırır.
- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- Source: URL, Project, Commit, Document; özgün dosya adı, göreli yol ve kod bağlamı görünür. Upload başarısızsa kısmi başarı gösterilmez.
- Kaldırılan görsel veya dosya diyaloğun içinde Undo sunar; peş peşe kaldırılanlar tek bildirimde toplanır. Bırakılan dosya, satırın üst yarısında satırdan önceye, alt yarısında sonraya, içeriğin altındaki boşlukta sona eklenir; çizgi yeri önceden gösterir. Yalnız bir çitli kod bloğu yapıştırılırsa çitler çıkar, dil Language alanına yazılır; çit satırında dilden başka bilgi varsa metin olduğu gibi kalır.
- İçerik blokları türlerine göre ayırt edilir; geniş ekranda Destination ve isteğe bağlı metadata ayrı sütunda, dar ekranda içerik altında bulunur. Dar ekranda ekleme eylemleri gerektiğinde alt satıra geçer ve uzun başlık düzenleme odağındayken genişler. Uzun taslaklarda Save ve Cancel görünür kalır. ([05A](../../specs/05a-shared-editor/spec.md))

**Spec:** [04-capture](../../specs/04-capture/spec.md).

## 04.3 · Duplicate source

**Artboard’lar**

- [ ] `04.3 · Duplicate source · Duplicate URL · 1440`
- [ ] `04.3 · Duplicate source · Archived match · 1440`

### İçerik ve eylemler

Mevcut eşleşen Item, Open existing, Create separate Item, Cancel; otomatik üzerine yazma yok.

### Durumlar

- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- Active veya Archived eşleşmenin başlığı, Source, Lifecycle ve ayırt edici Collection yolu; Trash eşleşmeye dahil edilmez. Open existing doğru kimlikle 05.1 açar.

**Spec:** [04-capture](../../specs/04-capture/spec.md).

## 04.4 · Folder or ZIP capture

**Artboard’lar**

- [ ] `04.4 · Folder or ZIP capture · Import preview · 1440`

### İçerik ve eylemler

Özgün göreli yollar, dahil ve atlanan dosyalar; Save, Cancel; hata halinde yarım kayıt yok.

### Durumlar

- Loading, Error ve uzun içerik: ortak 17/DS desenleri.
- Atlanan .git/, node_modules/ ve .DS_Store gibi dosyalar ayrı liste; dosya aktarımı başarısızsa hiçbir yarım Item gösterilmez.

**Spec:** [25-files](../../specs/25-files/spec.md).
