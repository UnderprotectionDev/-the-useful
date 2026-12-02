# Spec implementation report

Yalnızca kullanıcının `$implement` veya `$implement-spec` çağrısıyla başlattığı implementasyon çalışmasının tesliminde hem ürün sahibi hem geliştirici için kısa bir Markdown raporu hazırla. Rapor sırasıyla üç soruyu cevaplar: Teslimi kabul edebilir miyim? Ne değişti ve kendim nasıl denerim? Teknik olarak ne yapıldı ve ne açık kaldı? Spec ve ticket'lar kalıcı gereksinim kaynağıdır; rapor bir teslim özetidir.

## Teslim

1. Başlangıç ve teslim SHA'larını kaydet; commit dışı teslim değişikliklerini ayrıca belirt. Spec'i, ticket kabul kriterlerini, bu aralıktaki diff'i ve doğrulama sonuçlarını karşılaştır. Durumu gerçek sonuçlardan belirle.
2. Repo dışında benzersiz bir geçici dizinde (`mktemp -d`) `implementation.md` oluştur. Kullanacağın [teknoloji ikonlarını](report-icons/README.md) aynı dizinin `icons/` alt dizinine kopyala. Raporu ve kopyalanan ikonları Git'e ekleme.
3. `bun run report:check <dizin>/implementation.md` hata vermeyene kadar düzelt; uyarıdaki etiketleri bileşende doğrula. Biçim için [örnek rapor](report-example.md) referanstır (ikon yolları orada repo içi göreli; teslimde mutlak). Tarihsel bir raporu kontrol ederken `--src` ile raporun teslim sürümündeki kaynak dizinini kullan.
4. Son yanıtta teslim durumunu, varsa kullanıcıdan beklenen işlemi ve raporun mutlak dosya bağlantısını paylaş.

Doğrulamayı AGENTS.md'ye göre tamamla. Implementasyon içindeki `$code-review` kendi Standards ve Spec bulgularını kendi formatında üretir; raporu review ve gerekli düzeltmelerden sonra hazırla. Bağımsız `$code-review` veya başka görevler bu sözleşmeyi tetiklemez.

## Format

Köşeli parantezli yer tutucuları teslimin bilgileriyle doldur; Markdown bağlantı, uyarı ve görev kutusu sözdizimini koru. Koşulu olmayan örnek öğeyi tümüyle kaldır (PR yoksa yalnız PR bağlantısını ve önündeki ayırıcıyı); `<!-- -->` notlarını çıkar. Bölüm kuralları aşağıda aynı sırayla verilir.

````markdown
# NN · [Spec adı]

> **[Durum etiketi]**
>
> [Kabul kararını belirleyen gerçek: ne doğrulandı, hangi koşul veya kontrol açık.]
>
> [Spec 05 · Item ayrıntısı](/absolute/path/spec.md) · [Ticket 11 · Item ayrıntı sayfası](/absolute/path/ticket.md) · [PR #NN](https://github.com/owner/repo/pull/NN)
>
> [Diff · base…head](https://github.com/owner/repo/compare/base...head)

> [!WARNING]
> **[Yapılmazsa önemli sonuç doğuran zorunlu işlem veya geriye uyumsuzluk.]** [Etkisi; adımlar **Açık kalanlar** bölümünde.]

---

## Neler yapıldı?

**[Kullanıcının artık yapabildiği ana iş, tek cümle.]**

Örneğin [bu işin günlük kullanımda nasıl göründüğü ve sonucu, 2–3 cümle].

- **[Kısa sonuç].** [İlgili davranış veya sınır.] ![](/absolute/report/directory/icons/orpc.png) oRPC [somut görevi].
- **[Kısa sonuç].** [Bir başka anlamlı değişiklik.] [Son cümlede bunu sağlayan teknoloji.]
- **Spec'ten farklı.** [Varsa değişen yorum, ek değişiklik veya sapma ve gerekçesi.]
- **Bu teslimde yok.** [Kullanıcının bekleyebileceği ama başka spec'e ait davranış.]

---

## Nasıl test edilir?

**Başlamadan önce**

- [Oturum ve başlangıç ekranı.]
- [Önceden hazırlanacak dosya veya kayıt.]
- [Önceki adımlarda seçilecek veya not edilecek değer varsa o.]

### 1. [Kullanıcının amacı, fiille]

1. **[Düğme etiketi]** düğmesini seç.
2. **[Alan etiketi]** alanına yapıştır:

   ```text
   [tek başına kopyalanabilen değer]
   ```

3. **[Düğme etiketi]** düğmesini seç.

   > **Görmelisin**
   >
   > - [Kısa gözlem]
   > - [İkinci kısa gözlem]

### 2. [Önceki denemenin kaydını kullanan amaç]

İlk denemedeki kayıtla devam et.

1. [Tek eylem.]

   > **Görmelisin**
   >
   > - [Kısa gözlem]

---

## Teknik değişiklikler

### [Karar, sorumluluğuyla: ne sağlanıyor]

![](/absolute/report/directory/icons/tiptap.png) Tiptap

[Ne değişti.] [Neden böyle: “böylece…” veya “çünkü…” ile gerekçe ya da sınır.]

[Editör bileşeni](/absolute/path/editor.tsx) · [Salt okunur sunum](/absolute/path/renderer.tsx)

### [İkinci karar]

![](/absolute/report/directory/icons/tanstack.png) TanStack Form ve Query · ![](/absolute/report/directory/icons/orpc.png) oRPC

- **Form** [bu karardaki görevi ve gerekçesi].
- **Query** [bu karardaki görevi ve gerekçesi].

[Kayıt formu](/absolute/path/form.tsx)

---

## Doğrulama

- **[Açık kontrol] · Atlandı.** [Teslim commit'inde atlanma nedeni ve kabule etkisi.]
- **Code review · [Sonuç].** [Standards ve Spec sonucu, varsa açık bulgu ve kapatma koşulu.]
- ![](/absolute/report/directory/icons/playwright.png) **[Doğrulanan davranış] · Geçti.** [Playwright ile hangi ortamda ve commit'te ne çalıştı; bu oturumda mı, kayıttan mı.] [Playwright koşusu](https://github.com/owner/repo/actions/runs/NN)

---

## Açık kalanlar

<!-- Eksik davranış, açık kontrol veya zorunlu teslim işlemi yoksa bölümü ve önceki ayracı tümüyle çıkar. -->

**Dağıtımdan önce.** [Zorunlu işlem varsa kimin, hangi ortamda ne yapacağı ve başarıyı nasıl anlayacağı; komut ayrı kopyalanabilir blokta.]

**Kabul için.** [Açık kutuları kapatmak için kimin ne yapacağı.]

- [ ] [Gözlemlenebilir kapatma koşulu.]

[Kabul kutusu varsa: kapanınca geçerli olacak durum.]
````

## Bölüm kuralları

### Özet kutusu

- **Durum etiketini bu sırayla seç:** teslimi engelleyen başarısızlık veya engel varsa **❌ Engelli**; kapsamdaki bir davranış eksikse **🟡 Kısmi**; bütün davranışlar uygulanmış ve yalnız gerekli doğrulama açıksa **🟡 Uygulandı, doğrulama bekliyor**; bütün kabul kriterleri ve AGENTS.md doğrulaması karşılandıysa **✅ Tamamlandı**. **Açık kalanlar** bölümünde boş kutu varken ✅ kullanma. Her koşunun SHA'sını ve ortamını bil: koşudan sonra teslim içeriği değiştiyse, gerekli ortam farklıysa ya da CI yeşil olsa da kabul senaryosu atlandıysa kontrol açıktır. Farklı SHA'da aynı içeriğin sınandığını (ör. aynı Git ağacı) doğrulayabiliyorsan dayanağını yaz. Ticket farklı bir durum gösteriyorsa farkı açıkla.
- İkinci satır en fazla üç kısa, teknik olmayan cümledir ve ürünü tekrar anlatmaz: teslim kabul edilebilir mi, değilse ne bekleniyor ve kimden. Koşu ayrıntıları Doğrulama'ya aittir. Onay bekleyen kapsam farkı varsa (bkz. **Spec'ten farklı.**) burada bir cümleyle söyle. Yerel başarıyı production teslimi olarak niteleme.
- Bağlantıları açacakları içerikle adlandır (ör. `Spec 05 · Item ayrıntısı`). PR bağlantısını yalnız PR varsa ekle. Özetin son satırında başlangıç ve teslim kısa SHA'larını göster; iki sürüm uzak repoda mevcutsa `Diff · <base>…<head>` metniyle tam SHA'lı karşılaştırmaya bağla. Değilse SHA'ları düz metin yaz. Commit dışı teslim değişikliklerini ayrıca `çalışma ağacı dahil` ifadesiyle belirt; commit karşılaştırmasını tüm teslimmiş gibi sunma.
- `[!WARNING]` kutusunu yalnız yapılmadığında veri kaybı, çalışmayan ekran veya erişim kaybı doğuran zorunlu işlem ya da geriye uyumsuzluk için ekle; en fazla bir tane. `> [!WARNING]` işareti kendi satırında durmazsa kutu oluşmaz.

### Neler yapıldı?

- Kalın tek cümleyle kullanıcının artık yapabildiği ana işi söyle. “Örneğin…” paragrafında bu işin günlük kullanımdaki görünümünü ve sonucunu anlat; dosya adı, örnek veri ve tıklama sırası test rehberine aittir. Teslim yalnız altyapıysa paragrafı atla ve kalın cümlede hazır olan sorumluluğu ve bugünkü kullanım sınırını yaz.
- Örneğin kapsamadığı değişiklikleri kalın kısa başlıklı maddelerle ver (ör. **Hızlı kayıt.**, **Blok düzenleme.**). Her madde kullanıcı sonucuyla başlar; varsa bunu sağlayan bir veya iki anlamlı teknolojinin somut görevi bir fiille maddenin son cümlesinde yer alır (ör. “TanStack Query etkilenen listeleri yeniler”). Yalnız teknoloji anlatan veya “Örneğin…” paragrafını tekrar eden madde yazma; o bilgi Teknik değişiklikler'e aittir. Her madde tek konudur. Gerçek kod yoluna dayan; genel runtime, stil araçları ve transitif bağımlılıkları sırf kullanıldığı için ekleme. Ana kalın cümle ve günlük kullanım örneği teknolojisiz kalır. Maddelerde adı geçen teknolojinin [katalogdaki ikonunu](report-icons/README.md) adın hemen önüne satır içi koy (alternatif metin boş); aynı aileyi bir maddede bir kez göster. Eşleşme yoksa yalnız adı yaz. Kaldırılan veya değişen eski davranışı da belirt. Kullanıcı bir davranışı bu teslimde kendi kayıtlarında göremiyorsa (ör. veriyi yazan arayüz sonraki spec'te) bunu aynı maddede söyle; mevcutmuş gibi anlatma. Bu bölümde alt başlık açma.
- **Spec'ten farklı.** maddesini yalnız teslimde spec/ticket yorumunun veya kapsamının değiştiği durumda ekle; neyin farklı olduğunu ve nedenini söyle, kabul durumunu buna göre belirle. Gerekçe kayıtlı değilse uydurma: “gerekçesi kayıtlı değil” de, özet kutusunda bir cümleyle belirt ve **Açık kalanlar**'a ürün sahibinin onayını bekleyen bir kutu ekle. Kapsam dışı değişikliği rapora yazmak, uygulamak için yetki vermez.
- **Bu teslimde yok.** maddesini yalnız kullanıcının bu ekranda bekleyebileceği ama başka spec'e ait bir davranış varsa ekle; o davranışı eksik iş olarak sunma.
- Yazmadan önce her kabul kriteri için neyin sınandığını ve neyin açık kaldığını belirle: kullanıcının görebildiği farkı test adımında, teknik kanıtı Doğrulama'da ver. Davranışı anlatmak veya test kodunu bulmak geçiş kanıtı sayılmaz. Okuyucuya kriter matrisi gösterme.

### Nasıl test edilir?

Bu zorunlu bölüm, ürün sahibinin teslimi kendi tarayıcısında yorulmadan sınayacağı kısa kılavuzdur.

- **Başlamadan önce:** Kısa maddelerle kullanıcının açacağı test ortamını, oturumu, başlangıç ekranını (varsa doğrulanmış doğrudan bağlantıyı) ve gereken dosya veya kaydı (tür, sayı, boyut sınırı) ver. Ortamı geliştirici teslim sürümüyle hazırlar; manuel adımlarda commit SHA'sını tekrar etme. Ürün sahibine terminal komutu verme, kurulum **Açık kalanlar**'a aittir. Ana deneme “Neler yapıldı?” bölümündeki “Örneğin…” işinin kendisi olsun ve hem boş hem önceden kullanılmış Library'de sınanabilsin (ör. daha önce kaydedilmemiş bir değer seçtir). Kullanıcı kendi kaydını veya seçeneğini seçebiliyorsa sonraki adımlarda “seçtiğin Collection” gibi aynı seçimden söz et; adı uydurma.
- **Etiketler:** Ekranda görünen İngilizce metni kalın yaz; bölgeyi görünen başlığıyla, yalnız ikonu olan düğmeyi görünümü ve konumuyla tarif et. Locator'daki ad görünen metinden uzunsa (ekranda **Copy**, testte `Copy code 2`) görünen metni bileşende doğrula ve hedefi bağlamıyla ayır: “`roving-tabindex.ts` bloğundaki **Copy**”. Doğrulamadığın etiketi veya mesajı tahmin etme.
- **Sıra:** Denemeleri `### N.` ile, ihtiyaç duydukları kaydın oluşma sırasıyla numaralandır. Önceki denemeden gereken kaydı veya değeri ilk cümlede söyle; cümleyi rakam ve noktayla başlatma (“İkinci denemedeki”). Sonradan karşılaştırılacak değeri (ör. kayıt adresi) ilk göründüğü adımda not ettir. Geçici bildirimle açılan sayfaya aynı denemede geç; deneme kalıcı bir ekrana ulaşınca bölünebilir. Özel koşullu denemeyi sona koy ve koşulu ilk cümlede söyle.
- **Adımlar:** Her deneme bir numaralı listedir. Her madde tek eylemdir (birbirine bağlı en fazla iki), kısa emir kipindedir: “**Save** düğmesini seç”, “Sayfayı yenile”. İngilizce etikete Türkçe ek getirme; “düğmesini”, “alanına” gibi sözcükle bağla. Konum tarifini yalnız kontrol başka türlü bulunamıyorsa ekle; gerekçe yazma. Yalnız sonucu sınamak için gereken alanları doldurt. Sekiz adımı geçen denemeyi kalıcı bir ekranda böl; `####` alt başlık kullanma, görüntüleyicide gövde metniyle aynı boyda görünür. Kod ve sonuç bloklarını boş satırdan sonra madde metniyle aynı hizaya (üç boşluk) getir.
- **Sonuç (`Görmelisin`):** Kabulü belirleyen adımın altına, boş satırdan sonra girintili bir `> **Görmelisin**` bloğu koy; hazırlık adımlarına koyma. Her madde tek gözlemdir, en fazla on kelime, ve doğru sonucu olası yanlış sonuçtan ayırır: önce gözlenen şey, sonra karşılaştırma (“Yapıştırılan kod 2. adımdakiyle aynı”, “Adres, not ettiğin adresle aynı”, “**Created** ve **Updated** aynı”). Bildirimin varlığı tek başına yetmez; bildirim ölçütse metnini ver. Kalıcılık için sayfayı yenilet. Gerekçe, açıklama ve “görünür / olur” dolgusu yazma. En fazla üç madde. Ekranda sınanamayan kısmı (ör. bayt eşitliği) Doğrulama'ya bırak. Sonraki spec'e bağlı görünümü mevcutmuş gibi sunma.
- **Kopyalanabilir girdi zorunlu:** Rapordan alınıp yazılacak veya yapıştırılacak her sabit değer, tek kelime veya URL olsa da, hedefi (görünen alan etiketi, sayfa, adres çubuğu veya terminal) söyleyen adımın içinde ayrı bir fenced code block'tur. Düz değerde `text`, kod ve komutta uygun dil kullan. Bloğa yalnız değeri koy; tırnak, prompt veya başka alanın değerini ekleme. Inline code, tablo hücresi veya virgülle birleştirme kullanma; aynı değer başka adımda gerekiyorsa orada da blok ver. Uygulamada oluşan değer (ör. kayıt adresi) için nereden kopyalanıp nereye yapıştırılacağını söyle. Dropdown, checkbox gibi yapıştırılmayan seçimler yalnız kalın etiketle yazılır.
- **Hata durumları:** Arayüzden güvenle üretilebilen hatayı (ör. geçersiz girdi) gerçek girdiyle sınat. Tarayıcı ayarı gerekiyorsa (ör. **Network → Offline**) denemeyi sona al, ayarı ve geri alma adımını ver. Yalnız test düzeneğiyle üretilen durumu (ör. sunucunun 503 dönmesi) manuel adım gibi sunma; Doğrulama'da belirt.
- Kullanıcı giriş noktası yoksa bölümde yalnız ilgili Doğrulama maddesine yönlendiren bir cümle yaz. Yalnız test verisiyle üretilebilen alt durumun nerede sınandığını Doğrulama'da bir kez belirt. Manuel kılavuzu çalıştırılmış test sonucu gibi sunma.

### Teknik değişiklikler

- Her önemli teknik karar için bir alt başlık aç; aynı sonucu birlikte sağlayan araçları tek kararda topla, kütüphane başına başlık açma. Başlık kararın kendisidir, teknoloji adıyla veya ikonla başlamaz; mümkünse Neler yapıldı? maddesinin kelimelerini kullan. Başlığın hemen altındaki satır kararı taşıyan teknolojileri ikonlu adlarıyla, ` · ` ile ayırarak verir. Bir aracı yalnız görev aldığı kararın altına koy; başlıkla ilgisi olmayan aracı (ör. dosya sunumu kararında görsel büyütme) kendi kararına ayır. Yetki, veri bütünlüğü ve eşzamanlılık gibi önemli kararları öne al. Kaldırılan veya değiştirilen yapıları da kapsa; dosya veya bağımlılık listesi dökme.
- Ürün anlatımını tekrar etmek yerine kararı, gerekçesini ve önemli sınırını yaz. Her kararda en az bir “böylece…” veya “çünkü…” cümlesi olsun; gerekçeyi koddan, yorumdan, spec'ten veya ticket'tan doğrula, tahmin etme. Gerekçesi yazılamayan madde karar değil envanterdir, çıkar; farklı araçların ayrı görevleri varsa görev başına kısa madde kullan. Yeni bağımlılığı **Yeni bağımlılık:** olarak ayır; mevcut teknolojinin yeni kullanımını bu şekilde etiketleme. Ölçülen değeri (ör. paket boyutu) alındığı commit'le ver. Sürümü yalnız yeni bağımlılık, yükseltme veya uyumluluk kararında yaz.
- [Tech Stack](../TECH-STACK.md) yeni teknolojiyle genişlediyse veya belgelenmiş koşullu alternatif kullanıldıysa ilgili karara bağlantı ver; yeni teknolojinin sorumluluğunu veya alternatifin tetikleyici koşulunu ve kanıtını yaz. Normal uyumu ayrı madde yapma.
- İkonları [ikon kataloğundan](report-icons/README.md) paket adına veya ailesine göre seç. İkonlar başlık altındaki teknoloji satırında durur; her aile bölümde bir kez yer alır, maddelerde ad ikonsuz kalın yazılır. Alternatif metni boş bırak; anlamı bitişik ad taşır. Eşleşme yoksa ikonsuz yaz.
- Kanıt gerekiyorsa açıklamanın altına, açtığı içerikle adlandırılmış bir veya iki bağlantı koy.

### Doğrulama

- Yalnız teslim kararını etkileyen kontrolleri yaz; açık sonuçları (Başarısız, Atlandı, Sınanmadı, Kayıt yok) Geçti'lerden önce sırala. Her madde tek davranış grubudur; kalın başlıkta grup ve sonuç birlikte yer alır: `**Item ayrıntısı · Geçti.**` (Geçti / Başarısız / Atlandı / Sınanmadı / Kayıt yok). Ardından neyin sınandığını en fazla iki kısa cümleyle açıkla; yaklaşık 50 kelimeyi hedefle. Ortak ortam, SHA ve kanıt kaynağını gerekirse bir kez girişte ver. PR varsa CI'daki atlanan kabul senaryolarını kontrol et; koşu veya ticket kaydına bağlan. Aynı kabul kriterinin farklı parçaları farklı sonuç aldıysa ayrımı açık yaz.
- Başarısız kontrolde gözlenen sapmayı, çalıştırılmayan kontrolde nedenini yaz; gizleme. Yalnız test verisi veya test düzeneğiyle üretilebilen ve sınanmamış durumları sondaki bir paragrafa değil, kendi `· Sınanmadı.` maddesine yaz. Aynı maddede veya bölümde farklı koşuları aynı adla bağlama: “Playwright koşusu”, “Integration koşusu”. Rutin test sayısı, ham log ve test envanteri ekleme.
- Maddeyi doğrulayan aracın ikonu kalın addan önce gelebilir; araç adı aynı maddenin ilk cümlesinde geçer.
- **Code review** maddesi de sonuç etiketi taşır: açık bulgu yoksa Geçti, kapanmamış bulgu varsa Başarısız, inceleme kaydı yoksa Kayıt yok. Standards ve Spec incelemesinin sonucunu tek maddede, varsa kapanmamış bulguyu ve kabule etkisini belirt. Ayrı bulgu dökümü oluşturma; kayıttan bilinmeyen sonucu iddia etme.

### Açık kalanlar

- Yalnız bu spec'in kapsamındaki eksik implementasyonu ve yapılmamış doğrulamayı görev kutusu (`- [ ]`) olarak, gözlemlenebilir kapatma koşuluyla yaz. Tamamlanmış kutuları çıkar; doğrulama bekleyen teslimde en az bir açık kutu olmalı. Kabul kriteri başka spec'in uygulanmasına bağlıysa bunu kısa bir notla belirt ve kriterin gerçek durumunu koru.
- Hedef ortama migration uygulamak gibi dağıtım işlemleri kabul kutusu değildir: kutulardan önce, **Dağıtımdan önce.** etiketiyle, sorumlusu ve ortamıyla adım olarak ver. Kutuları kapatmak için gereken işi **Kabul için.** etiketiyle ayır; yalnız biri varsa diğer etiketi yazma. Migration varsa mevcut kayıtlara etkisini, geri alma olanağını ve gerekiyorsa güvenli geri dönüş şartını gerçek migration içeriğine dayanarak belirt. Doğrulama ortamını (ör. boş test veritabanı) hedef ortamdan ayır. Komut gerekiyorsa ayrı kopyalanabilir blokta; salt arayüz işlemi için komut uydurma.
- Kabul kutusu varsa son cümle, kutular kapandığında durum etiketinin ne olacağını söyler.

## İçeriği diff'ten çıkar

Spec ve ticket'lar beklenen davranışı tanımlar; Git diff teslim edilen değişikliği bulmak içindir.

1. `git diff --name-status <base-sha> <teslim-sha>` ve `git diff --stat <base-sha> <teslim-sha>` ile değişiklik alanlarını bul; commit'lenmemiş teslimde çalışma ağacını ve `git ls-files --others --exclude-standard` çıktısını da incele. Önceki spec'leri, süreç ve rapor dokümanı değişikliklerini, konu dışı commit'leri bu teslimin parçası sayma. SHA yoksa ticket'la ilişkili commit aralığını kullan; main'den beri her şeyi alma.
2. Anlamlı dosyaların diff'ini ve son halini incele; silinen dosyalardan kaldırılan eski davranışı yakala. Türetilmiş çıktıları (route ağacı, migration metadata) madde yapma. Bir ayrıntıyı ancak kabul kriteri, kullanıcı eylemi, önemli sınırlama veya adlandırmaya değer teknik kararla ilgiliyse al.

| Diff sinyali | Raporda çıkarılacak bilgi |
| --- | --- |
| Manifest, bağımlılıklar | Yeni veya güncellenen önemli teknoloji, gerekçesi ve kullanım alanı. Transitif paketleri listeleme. |
| DB şeması, migration | Yeni veri modeli, ilişki veya değişmez; migration'ın yalnız eklendiğini mi uygulandığını mı ayırt et. |
| UI, route, feature view | Hangi ekrandan hangi eylem; önemli boş, hata ve erişim durumları. |
| API, RPC, server | Yeni işlemin ne yaptığı, izinleri, önemli sınırları veya sözleşme değişikliği. |
| Env, config, README, scripts | Yeni entegrasyon veya çalışma gereksinimi; kullanıcı işlemi gerekiyor mu? |
| Testler | Gerçekte doğrulanan davranış; test rehberi için route, etiket ve girdiler. |

## Genel kurallar

- Kullanılan bölümlerin sırası sabittir: özet kutusu, Neler yapıldı?, Nasıl test edilir?, Teknik değişiklikler, Doğrulama, Açık kalanlar. Özet kutusundan (ve varsa uyarı kutusundan) sonra ve ana bölümler arasında, boş satırlarla çevrili `---` kullan; bölüm içinde kullanma.
- Açıklamayı günlük Türkçeyle, kısa cümlelerle yaz. Üründeki İngilizce etiketleri ve [Glossary](../../GLOSSARY.md) terimlerini çevirme.
- Kod ve doküman bağlantıları teslim anında açılmalı: kaldırılacak worktree'de veya birleştirmeden sonra push edilmiş commit'e sabit GitHub bağlantısı (`/blob/<sha>/path`), aksi halde mutlak yerel yol. Rapor T3 Code'da açılır: yerel bağlantı metninin ardından dosya adı çipi eklendiği için metin dosya adını değil içeriği adlandırır. İkon görselleri rapor dizinindeki mutlak yoldur; göreli yol sohbette açılmaz. Tablo sütun hizalaması uygulanmaz.
- Ek blok olmadan da rapor tamdır. İlgili bölümün içine yalnız şunları ekle: birkaç durum arasında karşılaştırma için kısa tablo (ör. oturum açık/kapalı × izin verilen eylem); metinle izlenmesi zor durum geçişi için küçük Mermaid diyagramı; yeni entegrasyon için ayar adları ve kurulum bağlantısı; mevcut ve doğrulanmış ekran görüntüsü.
- Commit geçmişi, sonraki faz planı, gizli değerler ve kişisel içerik rapora girmez.

## Teslimden önce kontrol et

- [ ] Durum etiketi öncelik sırasına uyuyor; ikinci satır ürünü tekrar etmiyor, kabul kararını veriyor; onay bekleyen kapsam farkı özet kutusunda ve açık kutuda.
- [ ] Her kabul kriterinin raporda karşılığı var; başka spec'e ait davranış eksik iş gibi görünmüyor. Teknoloji atıfları gerçek sorumlulukları gösteriyor; teknik başlıklar kararla başlıyor ve her kararın doğrulanmış gerekçesi var. Bu teslimde görülemeyen davranış mevcutmuş gibi anlatılmıyor.
- [ ] Her etiket ekranda görünen metin; her sabit girdi kendi kod bloğunda; her sonuç maddesi doğru sonucu yanlıştan ayırıyor.
- [ ] Her geçiş iddiasında koşu, sınanan SHA ve ortam belli; bu oturumda çalışan kayıttan alınandan ayrı; başarısız, atlanan veya doğrulanamayan kısım açık.
- [ ] Her bağlantı doğru içeriği açıyor; başlıklar ikonlar yüklenmeden de anlamlı.
- [ ] `bun run report:check` hatasız.

## Tasarım dayanağı

[Derin araştırma](../research/spec-delivery-report.md): ürün anlatımı, kabul izlenebilirliği, teknik değişikliklerin açıklanması, tamamlanma durumunun doğru gösterilmesi ve bu sözleşmenin yazım kurallarının kaynakları.
