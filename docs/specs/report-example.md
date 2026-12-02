# 05 · Bir Kaydı Ayrıntılarıyla İnceleme ve İçeriğini Alma

> **🟡 Uygulandı, doğrulama bekliyor**
>
> Ticket tamamlandı olarak işaretli; ancak teslim sürümünde ayrıntı sayfasının tarayıcı senaryoları atlandı. Kabul için geliştiricinin bu senaryoları test veritabanıyla yeniden çalıştırması, ürün sahibinin de spec dışı **New Item** penceresi değişikliğini onaylaması gerekiyor.
>
> [Spec 05 · Item ayrıntısı](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/docs/specs/05-detail/spec.md) · [Ticket 11 · Karma Item ayrıntısı ve içerik alma](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/docs/specs/05-detail/tickets/11-item-detail.md) · [PR #9](https://github.com/UnderprotectionDev/-the-useful/pull/9)
>
> [Diff · 7c79311…b6db427](https://github.com/UnderprotectionDev/-the-useful/compare/7c79311e08012d986a9a2e326bbb9a61059725c9...b6db4272bf28d07f7a7619f35523bcc9dfd46ef8)

> [!WARNING]
> **Veritabanına `0006_item_detail` migration'ı uygulanmadan yeni sürüm açılırsa Item kaydetme ve Item ayrıntı sayfası çalışmaz.** Her hedef ortamda önce migration uygulanmalı; adımlar **Açık kalanlar** bölümünde.

---

## Neler yapıldı?

**Bir Item'ı kendi sayfasında açıp asıl içeriğini, kaynağını ve bağlamını inceleyebilir; metni ve kodu kopyalayıp saklanan dosyayı özgün haliyle indirebilirsin.**

Örneğin klavye gezintisi için bir kod parçasını, ekran görüntüsünü ve referans bağlantısını tek Item olarak kaydettiğinde, Item sayfasında hepsi kaydettiğin sırayla gelir. Kodu tek düğmeyle kopyalar, görseli büyütüp yakından inceler, ekli dosyayı özgün haliyle indirirsin. Item'ın hangi Collection'larda durduğunu, kendi notunu ve ne zaman eklendiğini aynı sayfada görürsün.

- **Kayıttan sonra doğrudan açma.** **Open Item** yeni kaydı, tekrar uyarısındaki **Open existing** mevcut kaydı açar. ![](report-icons/tanstack.png) TanStack Router Item kimliğiyle doğru sayfaya gider; ![](report-icons/orpc.png) oRPC ayrıntı verisini yalnız sahibine sunar.
- **İçeriğe göre öne çıkan bilgi.** Görsel veya bağlantıda kayıtlı Source, kod veya dosyada kayıtlı Usage ve Scope öne çıkar; gerisi **Other properties** altında durur. Usage ve Scope bu teslimde arayüzden girilemediği için bu öncelik yalnız test verisiyle sınanır. ![](report-icons/shadcnui.png) shadcn/ui Collapsible diğer özellikleri klavyeyle açar.
- **Not ile Agent açıklaması ayrı.** Kayıtlı Agent veya AI açıklaması, **Origin** bilgisiyle kişisel nottan ayrı durur. Açıklamayı yazan bir arayüz bu teslimde olmadığı için kendi kayıtlarında henüz görünmez. ![](report-icons/drizzle.png) Drizzle açıklamayı ve Origin'ini Item'da ayrı sütunlarda saklar.
- **Harici bağlantı dosya gibi sunulmaz.** Bağlantı **External link · Not stored in Library** olarak, saklanan dosyalardan ayrı durur.
- **Hatalı kopyalama ve indirme sessiz kalmaz.** **Copy failed** veya **Download failed. Try again.** bildirimi çıkar; metin elle seçilebilir kalır. Karma Item'da toplu kopyalama yoktur, her blok ayrı kopyalanır. ![](report-icons/web-api.png) Fetch dosyayı indirmeden önce yanıtı kontrol eder.
- **Gizli dosyalar korunur.** Dosyalar yalnız oturumu açık sahibine açılır; yalnız doğrulanmış görseller sayfada gösterilir, diğer dosyalar indirilir. ![](report-icons/cloudflare.png) Cloudflare R2 özgün baytları saklar; erişim kararını uygulamanın asset endpoint'i verir.
- **Spec'ten farklı.** Mevcut kaydı inceleme kapsamına ek olarak **New Item** penceresi iki sütunlu düzene geçti ve eklenen görseli kaydetmeden önce önizliyor. Gerekçesi teslim kaydında yok; onayı **Açık kalanlar** bölümünde bekliyor.
- **Bu teslimde yok.** Description, Item düzeyindeki Usage ve Scope ile Agent açıklamasını yazan bir arayüz yok; bu alanlar Item düzenleme (Spec 09) ve Agent erişimiyle gelir. İlişkiler, etiket düzenleme ve durum eksenleri de kendi spec'lerinde Item sayfasına eklenir.

---

## Nasıl test edilir?

**Başlamadan önce**

- Geliştiricinin hazırladığı test ortamında owner hesabıyla oturum aç; Library'de seçtiğin bir Collection'ın sayfasını aç.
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

### 5. Oturumsuz Item sayfasını aç

Bu deneme için oturum açılmamış yeni bir gizli pencere gerekir.

1. Yeni bir gizli pencere aç.
2. İlk denemede not ettiğin adresi adres çubuğuna yapıştır ve Enter'a bas.

   > **Görmelisin**
   >
   > - **Sign in with Google** düğmesi, Item başlığı yok

---

## Teknik değişiklikler

### Item ayrıntısını yalnız sahibine sunma

![](report-icons/orpc.png) oRPC · ![](report-icons/tanstack.png) TanStack Router ve Query

Yeni `items.detail` owner işlemi Item'ı, sıralı Content'i, Source'ları ve güncel Membership yollarını tek veritabanı işleminde okur. Başka sahibin Item'ı da olmayan Item da aynı `NOT_FOUND` yanıtını alır; böylece kimlik deneyerek bir kaydın varlığı öğrenilemez. Membership yolları Collections servisinin public API'sinden gelir; böylece yol hesabı tek yerde kalır.

- **Router** `/items/$itemId` route'unda kimliği doğrular, veriyi sunucuda önceden yükler ve bulunamayan Item'da **Page not found** sayfasına geçer; kayıt sonrası bildirimdeki **Open Item** de bu route'a gider.
- **Query** aynı oRPC sorgusunu sayfada kullanır; yükleme hatasında **Unable to load Item** ve **Retry** sunulur.

[Ayrıntı işlemi](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/server/detail.server.ts) · [Item route'u](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/routes/_owner/items.$itemId.tsx)

### Mevcut satırlara dokunmayan metadata sütunları

![](report-icons/drizzle.png) Drizzle

`0006_item_detail` migration'ı Item tablosuna Description, Usage, Scope, Agent açıklaması, açıklamanın Origin'i ve Updated sütunlarını boş olarak ekler. Eski kayıtlar güncellenmez, Updated okunurken Created'dan türetilir; böylece migration mevcut satırları yeniden yazmaz ve kısa kilitle uygulanır. Yeni kayıtta Updated, Created'a eşitlenir; Origin `user`, `agent:<ad>` veya `ai:<ad>` biçiminde tiplidir.

[Item şeması](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/db/schema/items.ts) · [Migration](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/drizzle/0006_item_detail.sql)

### Gizli dosyaları yalnız sahibine sunma

![](report-icons/cloudflare.png) Cloudflare R2

R2 saklanan özgün baytları sağlar; erişim ve gösterim kararını uygulamanın asset endpoint'i verir. `?view=inline` yalnız boyutları doğrulanmış PNG, JPEG, GIF, WebP, AVIF ve BMP için geçerlidir, diğer türlere 415 döner; çünkü güvenilmeyen belge ve etkin içerik uygulamanın adresinde açılmamalı, yalnız indirilmelidir. Yanıtlar gizli içerik taşıdığı için önbelleğe alınmaz.

[Asset adresi](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/assets/server/download.server.ts)

### Görseli büyütme

![](report-icons/lightbox.png) Yet Another React Lightbox

**Yeni bağımlılık:** `yet-another-react-lightbox` 3.33.1, Zoom eklentisiyle görseli açar ve kapanınca odağı **Inspect image** düğmesine geri verir; [Tech Stack'teki görsel inceleme seçimini](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/docs/TECH-STACK.md#L55) uygular. Lightbox yalnız istendiğinde yüklenir; böylece ilk sayfa yükü bütçede kalır: `b6db427` CI'ında istemci JS + CSS 516.747 gzip bayt (bütçe 532.480).

[Görsel inceleyici](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/ui/components/content/image-inspector.tsx)

### Blok blok kopyalama ve bildirimli indirme

![](report-icons/web-api.png) Web API'leri · ![](report-icons/shiki.png) Shiki

- **Clipboard** her metin ve kod bloğunun özgün değerini ayrı kopyalar. Spec karma Item için varsayılan kopyalama hedefini açık bıraktığından toplu kopyalama yoktur.
- **Fetch ve Blob** dosyayı önce isteyip sonra indirir; böylece başarısız indirme sessiz kalmaz ve bildirim gösterilir.
- **Shiki** kodu yüksek kontrastlı açık/koyu temalarla renklendirir ve yalnız gerektiğinde yüklenir. Renklendirme yalnız görünüme uygulanır; böylece kopyalanan metin özgün kalır.

[Kopyalama ve indirme eylemleri](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/ui/components/content/detail-actions.tsx) · [İçerik blokları](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/ui/components/content/detail-content.tsx)

### İçeriğe göre öne çıkan bilgi

![](report-icons/shadcnui.png) shadcn/ui · ![](report-icons/javascript.png) JavaScript Intl

- **Collapsible** klavye ve açılma davranışını hazır sağlar; böylece özel klavye mantığı gerekmez. Source ve Usage/Scope önceliğini, kayıtlı değerleri ve içerik türünü birlikte kontrol eden bileşen belirler.
- **Intl** Created ve Updated'ı sabit dil ve UTC ile biçimlendirir; böylece sunucu ve tarayıcı aynı metni üretir. Makine okunur değer `datetime` niteliğinde kalır.

[Item özellikleri](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/ui/components/detail-properties.tsx)

### Kayıt penceresinin yeniden düzenlenmesi (spec dışı)

![](report-icons/react.png) React

**New Item** penceresi iki sütunlu düzene geçti; içerik blokları türlerine göre ayrıldı ve eklenen görsel, sunucuya gönderilmeden tarayıcıdaki yerel kopyasıyla önizleniyor. Kayıt akışı ve sınırları değişmedi. Gerekçesi teslim kaydında yok; onayı açık.

[Kayıt formu](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/ui/forms/quick-capture-form.tsx) · [Yerel görsel önizleme](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/src/features/items/ui/components/capture-image-preview.tsx)

---

## Doğrulama

Bu rapordaki sonuçlar `b6db427` teslim sürümünün push CI koşularından ve ticket kayıtlarından alındı; bu oturumda kontrol çalıştırılmadı. CI test oturumları, izole PostgreSQL 18.7 ve bellek içi S3 test sunucusu kullanıldı.

- ![](report-icons/playwright.png) **Item sayfası tarayıcı senaryoları · Atlandı.** Playwright, Chromium production ve development koşularında owner gerektiren ayrıntı, kopyalama, görsel inceleme, indirme, klavye, axe ve **Open existing** senaryolarını atladı. Ticket'taki son başarılı yerel doğrulama `289f6d7`; sonraki değişiklikleri kapsamıyor. [Playwright koşusu](https://github.com/UnderprotectionDev/-the-useful/actions/runs/46629981355) · [Ticket'ın `289f6d7` kaydı](https://github.com/UnderprotectionDev/-the-useful/blob/289f6d7/docs/specs/05-detail/tickets/11-item-detail.md)
- **Agent açıklaması ve Usage/Scope görünümü, Clipboard reddi, 503 indirme hatası · Sınanmadı.** Bu durumlar yalnız test verisi veya test düzeneğiyle üretilir ve atlanan Playwright senaryolarında yer alır; manuel rehber bunları üretmez.
- **Canlı R2 ve gerçek Google girişi · Kayıt yok.** Belgelenen otomatik koşular gerçek servislerin yerine test servislerini ve test oturumlarını kullandı.
- **Code review · Kayıt yok.** Ticket, iki eksenli inceleme sonrası akışın test edildiğini kaydediyor; teslimde kalan bulguların ayrı bir kaydı yok. [Ticket'taki inceleme kaydı](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/docs/specs/05-detail/tickets/11-item-detail.md#implementation-and-verification)
- ![](report-icons/bun.png) **Ayrıntı verisi ve özel dosya erişimi · Geçti.** Bun integration testinde sıralı Content ve Membership, açıklama, Usage/Scope, tarihler, özgün baytlar ve 415/401 yanıtları sınandı. Ticket'ın son kriterinde yetkisiz dosya erişimi bu koşuda reddedildi; **Open existing** doğrulaması ise açık. [Integration koşusu](https://github.com/UnderprotectionDev/-the-useful/actions/runs/46629981396)
- ![](report-icons/drizzle.png) **Migration · Geçti.** Drizzle geçmiş ve şema kontrolü geçti; Squawk, teslimle aynı Git ağacına sahip `11d702c` PR koşusunda migration'ı hatasız buldu. Boş test veritabanına uygulandı; hedef ortamlar için uygulama kaydı yok. [Squawk koşusu](https://github.com/UnderprotectionDev/-the-useful/actions/runs/46629519359) · [Drizzle koşusu](https://github.com/UnderprotectionDev/-the-useful/actions/runs/46629981523)
- **Statik kontroller ve paket bütçesi · Geçti.** Lint, format, TypeScript, Knip, build, route ağacı ve gzip bütçesi push CI'da geçti. [Statik kontrol koşusu](https://github.com/UnderprotectionDev/-the-useful/actions/runs/46629981355)

---

## Açık kalanlar

**Dağıtımdan önce.** Her hedef ortamda (development ve production) geliştirici, yeni sürümü açmadan önce migration'ı uygular. Migration mevcut satırları dönüştürmeden boş metadata sütunları ekler; geri alma migration'ı yok, sütunları kaldırmak yeni metadata'yı kaybettirir. Hedef ortamın yedeğini al; Item sayfası açılıyor ve yeni Item kaydedilebiliyorsa işlem tamamdır.

```sh
bun run db:migrate
```

**Kabul için.** Geliştirici, [README'deki test ortamı](https://github.com/UnderprotectionDev/-the-useful/blob/b6db4272bf28d07f7a7619f35523bcc9dfd46ef8/README.md#L58) adımlarıyla boş test veritabanını, yeni başlatılmış S3 test sunucusunu ve test değerli auth ayarlarını hazırlar, ardından `b6db427` üzerinde çalıştırır:

```sh
PRIVATE_ACCESS_TEST_DATABASE=1 bun run verify
```

- [ ] `bun run verify` geçer; production ve development Playwright koşularında hiçbir test atlanmaz.
- [ ] Ürün sahibi, spec dışı **New Item** penceresi değişikliğini onaylar veya geri alınmasını ister.

Kutular kapandığında durum **✅ Tamamlandı** olur.
