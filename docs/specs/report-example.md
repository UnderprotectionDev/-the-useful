# 05 · Bir Kaydı Ayrıntılarıyla İnceleme ve İçeriğini Alma

> **🟡 Uygulandı, doğrulama bekliyor**
>
> Bütün davranışlar uygulandı; veri ve dosya erişimi kontrolleri teslim sürümünde geçti. Ayrıntı sayfasının tarayıcı senaryoları teslim sürümünde atlandı; ticket'ta belgelenen son başarılı çalıştırma daha eski bir sürümde. Kabul için geliştiricinin bu senaryoları test veritabanıyla teslim sürümünde yeniden çalıştırması gerekiyor.
>
> [Spec 05 · Item ayrıntısı](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/docs/specs/05-detail/spec.md) · [Ticket 11 · Karma Item ayrıntısı ve içerik alma](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/docs/specs/05-detail/tickets/11-item-detail.md) · [PR #9](https://github.com/UnderprotectionDev/-the-useful/pull/9)

> [!WARNING]
> **Veritabanına `0006_item_detail` migration'ı uygulanmadan yeni sürüm açılırsa Item kaydetme ve Item ayrıntı sayfası çalışmaz.** Her hedef ortamda önce migration uygulanmalı; adımlar **Açık kalanlar** bölümünde.

---

## Neler yapıldı?

**Bir Item'ı kendi sayfasında açıp asıl içeriğini, kaynağını ve bağlamını inceleyebilir; metni ve kodu kopyalayıp saklanan dosyayı özgün haliyle indirebilirsin.**

Örneğin klavye gezintisi için bir kod parçasını, ekran görüntüsünü ve referans bağlantısını tek Item olarak kaydettiğinde, Item sayfasında hepsi kaydettiğin sırayla gelir. Kodu tek düğmeyle kopyalar, görseli büyütüp yakından inceler, ekli dosyayı özgün haliyle indirirsin. Item'ın hangi Collection'larda durduğunu, kendi notunu ve ne zaman eklendiğini aynı sayfada görürsün.

- **Kayıttan sonra doğrudan açma.** **Item saved** bildirimindeki **Open Item** yeni kaydı açar. Tekrar uyarısındaki **Open existing** seçilen mevcut Item'ın sayfasına gider.
- **İçeriğe göre öne çıkan bilgi.** Görsel veya bağlantı içeren Item'da Source, kod veya dosya içeren Item'da Usage ve Scope üstte durur. Geri kalanı **Other properties** altında açılır.
- **Not ile Agent açıklaması ayrı.** Kayıtlıysa Agent veya AI açıklaması, kimden geldiğini gösteren **Origin** satırıyla kişisel nottan ayrı durur. Harici bağlantı, saklanan dosya gibi değil **External link · Not stored in Library** olarak gösterilir.
- **Hata durumları.** Kopyalama başarısız olursa **Copy failed** bildirimi çıkar ve metin elle seçilebilir kalır. İndirme başarısız olursa **Download failed. Try again.** bildirimi çıkar.
- **Gizli dosyalar korunur.** Görsel ve dosyalar yalnız oturum açmış sahibine sunulur. Sayfada yalnız doğrulanmış görseller gösterilir; diğer dosyalar yalnız indirilir.
- **Kayıt penceresi.** **New Item** penceresi içerik bloklarını türüne göre ayırır, geniş ekranda Destination ve metadata'yı yan sütuna alır ve eklenen görseli kaydetmeden önce önizler. Uzun taslakta **Save** ve **Cancel** görünür kalır.
- **Bu teslimde yok.** Description, Item düzeyindeki Usage ve Scope ile Agent açıklamasını yazan bir arayüz yok; bu alanlar Item düzenleme (Spec 09) ve Agent erişimiyle gelir. İlişkiler, etiket düzenleme ve durum eksenleri de kendi spec'lerinde Item sayfasına eklenir.

---

## Nasıl test edilir?

**Başlamadan önce**

- Geliştiricinin hazırladığı ortamda owner hesabıyla oturum aç; Library'de seçtiğin bir Collection'ın sayfasını aç.
- Library'ye daha önce kaydetmediğin bir web sayfası adresi seç.
- Küçük bir PNG veya JPEG görsel ile bir PDF dosyası hazırla; her biri en fazla 25 MiB.
- Kopyalanan metni yapıştırmak için bir metin düzenleyici aç.

### 1. Karma bir Item kaydet ve aç

1. **New Item** düğmesini seç.
2. **Content** alanına yapıştır:

   ```text
   Toolbar keyboard pattern: keep one Tab stop and move focus with the arrow keys.
   ```

3. **Add code** düğmesini seç ve **Content 2** alanına yapıştır:

   ```ts
   export const nextIndex = (current: number, count: number, step: 1 | -1) =>
     (current + step + count) % count;
   ```

4. **Add link** düğmesini seç ve seçtiğin adresi **Content 3** alanına yapıştır.
5. **Choose file** düğmesini seç; hazırladığın görseli ve PDF'i birlikte seç.
6. **Source and Notes** bölümünü aç ve **Notes** alanına yapıştır:

   ```text
   Use for the editor toolbar.
   ```

7. **Save** düğmesini seç.
8. **Item saved** bildirimindeki **Open Item** düğmesini seç; adres çubuğundaki adresi not et.

   > **Görmelisin**
   >
   > - Başlık, 2. adımda yapıştırdığın metinle aynı
   > - Seçtiğin görsel sayfada

### 2. Metni ve kodu kopyala

İlk denemede açılan Item sayfasıyla devam et.

1. Sayfayı yenile.

   > **Görmelisin**
   >
   > - İlk üç blok sırasıyla **Text 1**, **Code 2**, bağlantı
   > - Bağlantı bloğunda **External link · Not stored in Library**
   > - **Source** altında seçtiğin bağlantı adresi

2. **Code 2** bloğundaki **Copy** düğmesini seç.
3. Kopyaladığını metin düzenleyicine yapıştır.

   > **Görmelisin**
   >
   > - Yapıştırılan kod, ilk denemenin 3. adımındakiyle aynı

4. **Text 1** bloğundaki **Copy** düğmesini seç.
5. Kopyaladığını metin düzenleyicine yapıştır.

   > **Görmelisin**
   >
   > - Yapıştırılan metin, ilk denemenin 2. adımındakiyle aynı

### 3. Görseli ve dosyayı incele

Aynı Item sayfasıyla devam et.

1. Görselin altındaki **Inspect image** düğmesine Tab ile gel ve Enter'a bas.

   > **Görmelisin**
   >
   > - Görselin sağ üstünde iki büyüteç düğmesi

2. Esc tuşuna, ardından Enter'a bas.

   > **Görmelisin**
   >
   > - Aynı görsel yeniden büyük görünümde

3. Esc tuşuna bas.
4. PDF'inin adını taşıyan bloktaki **Download** düğmesini seç.

   > **Görmelisin**
   >
   > - **Download started** bildirimi

5. İnen PDF'i aç.

   > **Görmelisin**
   >
   > - PDF'in içeriği hazırladığın dosyayla aynı

6. **Other properties** düğmesine Tab ile gel ve Enter'a bas.

   > **Görmelisin**
   >
   > - **Membership** altında seçtiğin Collection'ın tam yolu
   > - **Personal notes** altında «Use for the editor toolbar.»
   > - **Created** ve **Updated** aynı, bugünün UTC tarihiyle

### 4. Tekrar uyarısından mevcut Item'ı aç

İlk denemede kaydettiğin Item'ın sayfasıyla ve not ettiğin adresle devam et.

1. **Source** altındaki bağlantıya sağ tıkla ve bağlantı adresini kopyala.
2. Sayfanın başındaki **Library** bağlantısını seç.
3. **New Item** düğmesini seç.
4. Kopyaladığın adresi **Content** alanına yapıştır.
5. **Save** düğmesini seç.

   > **Görmelisin**
   >
   > - **Duplicate source** penceresinde tek eşleşme, ilk Item'ın başlığıyla

6. O eşleşmedeki **Open existing** bağlantısını seç.

   > **Görmelisin**
   >
   > - Adres, not ettiğin adresle aynı

### 5. Oturumsuz erişimi dene

Bu deneme için oturum açılmamış yeni bir gizli pencere gerekir.

1. Yeni bir gizli pencere aç.
2. İlk denemede not ettiğin adresi adres çubuğuna yapıştır ve Enter'a bas.

   > **Görmelisin**
   >
   > - **Sign in with Google** düğmesi, Item başlığı yok

---

## Teknik değişiklikler

### ![](report-icons/orpc.png) oRPC · Item ayrıntısını yalnız sahibine, tek işlemde okuma

Yeni `items.detail` owner işlemi Item'ı, sıralı Content'i, Source'ları ve Collections servisinin public API'sinden güncel Membership yollarını tek veritabanı işleminde okur. Başka sahibin veya olmayan Item için `NOT_FOUND` döner.

- ![](report-icons/tanstack.png) **Router** `/items/$itemId` route'unda kimliği doğrular, veriyi sunucuda önceden yükler ve bulunamayan Item'da **Page not found** sayfasına geçer; kayıt sonrası bildirimdeki **Open Item** de bu route'a gider.
- **Query** aynı oRPC sorgusunu sayfada kullanır; yükleme hatasında **Unable to load Item** ve **Retry** sunulur.

[Ayrıntı işlemi](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/server/detail.server.ts) · [Item route'u](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/routes/_owner/items.$itemId.tsx)

### ![](report-icons/drizzle.png) Drizzle · Item'a açıklama, kullanım, Agent açıklaması ve Updated alanları

`0006_item_detail` migration'ı Item tablosuna Description, Usage, Scope, Agent açıklaması, açıklamanın Origin'i ve Updated sütunlarını ekler. Origin `user`, `agent:<ad>` veya `ai:<ad>` biçiminde tiplidir; yeni kayıtta Updated, Created'a eşitlenir, eski kayıtlarda okurken Created'dan türetilir.

[Item şeması](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/db/schema/items.ts) · [Migration](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/drizzle/0006_item_detail.sql)

### ![](report-icons/cloudflare.png) Cloudflare R2 · Saklanan görseli yetkili adresten satır içi gösterme

Mevcut private asset adresi `?view=inline` ile yalnız boyutları doğrulanmış PNG, JPEG, GIF, WebP, AVIF ve BMP görsellerin özgün baytlarını gösterir; diğer türlere 415 döner. Normal istek her zaman ek olarak indirilir, yanıtlar önbelleğe alınmaz ve sandbox CSP ile sunulur.

[Asset adresi](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/assets/server/download.server.ts)

### ![](report-icons/lightbox.png) Yet Another React Lightbox · Görseli büyütüp inceleme

Yeni bağımlılık `yet-another-react-lightbox` 3.33.1, Zoom eklentisiyle görseli büyük görünümde açar ve kapanınca odağı **Inspect image** düğmesine geri verir. Lightbox yalnız istendiğinde yüklenir; `b6db427` CI'ında istemci JS + CSS 516.747 gzip bayt (bütçe 532.480).

[Görsel inceleyici](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/ui/components/content/image-inspector.tsx)

### ![](report-icons/web-api.png) Web API'leri · Blok blok kopyalama ve bildirimli indirme

- **Clipboard** her metin ve kod bloğunun özgün değerini ayrı kopyalar; karma Item için toplu kopyalama yoktur.
- **Fetch ve Blob** dosyayı önce isteyip sonra indirir; böylece başarısız indirme sessiz kalmaz ve bildirim gösterilir.
- ![](report-icons/shiki.png) **Shiki** kodu yüksek kontrastlı açık/koyu temalarla renklendirir ve yalnız gerektiğinde yüklenir; kopyalanan metin renklendirmeden etkilenmez.

[Kopyalama ve indirme eylemleri](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/ui/components/content/detail-actions.tsx) · [İçerik blokları](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/ui/components/content/detail-content.tsx)

### ![](report-icons/shadcnui.png) shadcn/ui · İçerik türüne göre özellik önceliği

- **Collapsible** öne çıkmayan özellikleri klavyeyle açılan **Other properties** bölümünde toplar; Source veya Usage/Scope, içerik türüne göre bunun üstündeki ayrı bölgede kalır.
- ![](report-icons/javascript.png) **JavaScript Intl** Created ve Updated'ı UTC olarak biçimlendirir; makine okunur değer `datetime` niteliğinde kalır.

[Item özellikleri](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/ui/components/detail-properties.tsx)

### ![](report-icons/react.png) React · Kayıt penceresinin yeniden düzenlenmesi ve yerel görsel önizleme

**New Item** penceresi iki sütunlu düzene geçti; içerik blokları türlerine göre ayrıldı ve eklenen görsel, sunucuya gönderilmeden tarayıcıdaki yerel kopyasıyla önizleniyor. Kayıt akışı ve sınırları değişmedi.

[Kayıt formu](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/ui/forms/quick-capture-form.tsx) · [Yerel görsel önizleme](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/ui/components/capture-image-preview.tsx)

---

## Doğrulama

- ![](report-icons/playwright.png) **Item sayfası tarayıcı senaryoları — teslim sürümünde açık.** Playwright, `b6db427` push CI'ında (Chromium, production ve development) owner oturumu gerektiren testlerden her ortamda 11'ini atladı; ayrıntı sayfası, metin ve kod kopyalama, görsel inceleme, indirme, axe ve **Open existing** ile yalnız test verisiyle üretilen Agent açıklaması ve Origin bunların içinde. Ticket'ta belgelenen son başarılı yerel `bun run verify` `289f6d7` ile kaydedildi; sonraki commit'ler kayıt penceresini, Origin gösterimini ve bu testi değiştirdiği için teslim içeriğini kapsamıyor. [CI koşusu](https://github.com/UnderprotectionDev/-the-useful/actions/runs/46629981355) · [Ticket kaydı](https://github.com/UnderprotectionDev/-the-useful/blob/289f6d7/docs/specs/05-detail/tickets/11-item-detail.md)
- ![](report-icons/bun.png) **Ayrıntı verisi ve özel dosya erişimi.** Bun integration testi `b6db427` push CI'ında PostgreSQL 18.7 ve bellek içi S3 test sunucusuyla geçti. İki oturumda sıralı Content ve Membership, ayrı açıklama ile Usage/Scope, Created/Updated, özgün dosya baytları, 415 ve 401 yanıtları sınandı. [CI koşusu](https://github.com/UnderprotectionDev/-the-useful/actions/runs/46629981396)
- ![](report-icons/drizzle.png) **Migration.** Drizzle geçmiş ve şema kontrolü `b6db427` push CI'ında geçti; Squawk `0006_item_detail.sql` için sıfır sorunu PR koşusunda buldu, bu koşunun sınadığı `11d702c` teslimle aynı Git ağacına sahip. Migration integration koşusunda boş veritabanına uygulandı; hedef ortamlara uygulandığına dair kayıt yok. [Squawk koşusu](https://github.com/UnderprotectionDev/-the-useful/actions/runs/46629519359) · [Drizzle koşusu](https://github.com/UnderprotectionDev/-the-useful/actions/runs/46629981523)
- **Statik kontroller ve paket bütçesi.** Lint, format, TypeScript, Knip, build, route ağacı ve gzip bütçesi `b6db427` CI'ında geçti. Bu oturumda hiçbir kontrol çalıştırılmadı; bütün sonuçlar CI ve ticket kayıtlarından alındı.
- **Test servisleri ve hata durumları.** Belgelenen koşular test veritabanı, S3 test sunucusu ve test oturumları kullandı; canlı R2 ve gerçek Google girişiyle sınama kaydı yok. Kopyalama reddi ve 503 indirme hatası Playwright'ta taklit edilir, atlanan testlerin içindedir.

---

## Açık kalanlar

Her hedef ortamda (development ve production) geliştirici, yeni sürümü açmadan önce migration'ı uygular. Item sayfası açılıyor ve yeni Item kaydedilebiliyorsa işlem tamamdır.

```sh
bun run db:migrate
```

Doğrulama için geliştirici, [README'deki test ortamı](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/README.md#L58) adımlarıyla boş test veritabanını, yeni başlatılmış S3 test sunucusunu ve test değerli auth ayarlarını hazırlar, ardından `b6db427` üzerinde çalıştırır:

```sh
PRIVATE_ACCESS_TEST_DATABASE=1 bun run verify
```

- [x] `bun run verify` geçer; production ve development Playwright koşularında hiçbir test atlanmaz.

Kutu kapandığında durum **✅ Tamamlandı** olur.
