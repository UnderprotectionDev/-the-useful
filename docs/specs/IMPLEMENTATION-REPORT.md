# Spec implementation report

Yalnızca kullanıcının `$implement` veya `$implement-spec` çağrısıyla başlattığı implementasyon çalışmasının tesliminde ürün sahibine neyin eklendiğini, nasıl çalıştığını, hangi teknik değişikliklerin yapıldığını, nasıl test edileceğini ve neyin eksik kaldığını anlatan kısa bir Markdown raporu hazırla. Spec ve ticket'lar kalıcı gereksinim kaynağıdır; rapor bir teslim özetidir.

## Teslim

1. Implementasyon başlangıç referansını (mevcut branch veya integration branch) kaydet. Teslimde son kodu, spec’i, ticket kabul kriterlerini, bu aralıktaki diff’i ve doğrulama sonuçlarını karşılaştır. Durumu gerçek sonuçlardan belirle.
2. Repo dışında benzersiz bir geçici dizinde (`mktemp -d`) `implementation.md` oluştur. Git'e ekleme.
3. Son yanıtta önemli sonucu ve raporun mutlak dosya bağlantısını paylaş.

Doğrulamayı AGENTS.md'ye göre tamamla. Rapor yalnız karar vermeyi etkileyen doğrulama sonuçlarını içerir. Implementasyon içindeki `$code-review` kendi Standards ve Spec bulgularını kendi formatında üretir; raporu review ve gerekli düzeltmelerden sonra hazırla. Bağımsız `$code-review` veya başka görevler bu sözleşmeyi tetiklemez.

## Format

```markdown
# NN · [Spec adı]

> **[✅ Tamamlandı / 🟡 Uygulandı, doğrulama bekliyor / 🟡 Kısmi / ❌ Engelli]** — [Ne teslim edildi ve varsa temel eksiklik.]
>
> [Spec](/absolute/path/spec.md) · [Ticket NN](/absolute/path/ticket.md)

## Neler yapıldı?

| İşlev | Durum | Nasıl çalışır? |
| --- | :---: | --- |
| [Anlaşılır ürün işlevi] | ✅ | [Kullanıcının gördüğü davranış, önemli iş kuralı.] |
| [Başka bir işlev] | 🟡 | [Uygulanan davranış ve kısa sınırlaması.] |

## Nasıl test edilir?

[Başlangıç ekranı veya gerekli oturum; tek kısa cümle.]

### 1. [Test edilecek işlev]

- [Kısa tarayıcı eylemi.]
- [Sonraki eylem ve gerekirse örnek girdi.]

**Beklenen:** [Gözlemlenebilir başarılı/hatalı sonuç.]

## Teknik olarak neler eklendi?

- **[Teknoloji / modül / yapısal değişiklik]:** [Somut olarak ne eklendi veya değiştirildi, ne için kullanılıyor.] [Kod veya belge](/absolute/path/file)
- **[Veri, API, entegrasyon, UI veya başka önemli değişiklik]:** [Ne yapıldı, neden.]

## Açık kalanlar

- **[Eksik veya doğrulanmamış davranış]:** [Neden açık, ne zaman kapanır.]

[Gerçekten gerekli ise ürün sahibinden beklenen eylem.]
```

## İçeriği diff'ten çıkar

Spec ve ticket'lar beklenen davranışı tanımlar; Git diff teslim edilen değişiklikleri bulmak içindir. Rapor yazmadan önce:

1. Integration başlangıcından son koda kadar `git diff --name-status <base>...HEAD` ve `git diff --stat <base>...HEAD` ile değişiklik alanlarını bul; ilgili commit veya ticket kapsamını kullan. Önceki spec'leri, süreç/rapor dokümanı değişikliklerini veya konu dışı commit'leri bu teslimin parçası sayma. Başlangıç referansı yoksa ticket ile ilişkili commit aralığını belirle; otomatik olarak main'den beri her şeyi alma.
2. Sadece anlamlı dosyaların diff'ini ve son halini incele. Eklenen, değişen ve silinen dosyaları ayrı değerlendir; kaldırılan eski kullanıcı davranışlarını da yakala. Üretilmiş route ağacı, migration metadata ve benzeri türetilmiş çıktıları ayrı teslim maddesi yapma. Dosya adı ipucudur, kullanıcı davranışının kanıtı değildir. Örneğin route eklemek tek başına işlevin çalıştığını göstermez.
3. Aşağıdaki sinyallerden gerçek değişikliklere karşılık gelen içeriği çıkar. Gerekirse aynı bilgiyi tek teknik maddede birleştir. Bir ayrıntıyı ancak kabul kriteri/iş kuralı, kullanıcı eylemi, önemli sınırlama veya isimlendirmeye değer teknik karar ile ilgiliyse al.

| Diff sinyali | Raporda çıkarılacak anlamlı bilgi |
| --- | --- |
| Manifest, bağımlılıklar | Yeni veya güncellenen önemli teknoloji, gerekçesi ve kullanım alanı. Lockfile'daki transitif paketleri listeleme. |
| DB şeması, migration | Yeni veri modeli/ilişki, kalıcılık veya önemli değişmez; uygulanmış migration ile yalnız eklenen migration'ı ayırt et. |
| UI, route, feature view | Kullanıcı hangi ekrandan hangi eylemi yapabiliyor; önemli boş, hata veya erişim durumları. |
| API, RPC, server | Yeni işlemin ne yaptığı, izinleri, önemli sınırları veya sözleşme değişikliği. |
| Env example, config, README, scripts | Yeni entegrasyon, yapılandırma veya çalışma gereksinimi; kullanıcıdan aksiyon gerekiyor mu? |
| Testler | Hangi davranışlar gerçekten doğrulandı, hangi önemli kontrol açık? Kullanıcının aynı davranışı yeniden sınayabileceği adımları gerçek route, işlem ve testlerden çıkar. Ticket işaretini tek başına doğrulama sayma; diff de yalnız uygulamanın varlığına işaret eder. Rutin test envanteri çıkarma. |

## Nasıl test edilir? — içerik kuralı

Bu zorunlu bölüm, ürün sahibinin yorulmadan teslim edilen davranışları kendi tarayıcısında sınayabileceği kısa bir kullanım kılavuzudur. Gerçek route, UI etiketleri ve kabul testlerinden hareket et.

- Başlangıç ekranına nasıl ulaşılacağını ve gerekli oturumu bir cümlede belirt. Tekrarlanan kısayolları veya hazırlığı bir kez açıkla.
- Her işlev için kısa, numaralı bir senaryo yaz; çoğu senaryo 2–4 işlem grubunda tamamlanabilmeli. Tıklanacak gerçek kontrolü, gerekli tuşu ve girilecek örnek değerin etiketini belirt. Birbiriyle ilişkili alanları aynı işlem grubunda ver, sonraki işlemleri ayrı tut.
- **Kopyalanabilir test girdileri zorunludur:** Kullanıcının bir alana yazacağı/yapıştıracağı her değer — tek kelime olsa bile başlık, isim, URL, dosya adı, dil, açıklama, not, metin, kod, JSON, komut — ayrı, girintisiz fenced code block içinde verilir. Kod bloğunun hemen üstünde gerçek alan etiketi ve gerekirse tıklanacak kontrol yer alır. Düz değerlerde `text`, kod/komutta uygun dil kullanılır. Bir alana yapıştırılacak bloğa yalnız değer konur; etiket, tırnak, prompt, açıklama veya başka alanın değeri eklenmez. Inline code, tablo hücresi, Markdown linki veya virgülle birleştirilmiş değerler bu kuralın yerine geçmez. Aynı değeri başka bir adımda tekrar yapıştırmak gerekiyorsa orada da kopyalanabilir blok olarak sun.
- Görsel veya gerçek dosya gerektiğinde kullanıcının kendi uygun dosyasını seçmesini söyle. Dropdown/checkbox seçeneği gibi yapıştırılmayan kontrollerin gerçek UI etiketleri kalın yazılır; bunlar için ayrı kopyalama bloğu gerekmez.
- Okunabilirlik: kısa başlıklar, boş satırlarla ayrılmış işlem grupları, gerçek UI etiketleri için kalın yazı; kopyalama bloğu için ayrı satırlar. Uzun paragraflara, tek maddede çok sayıda kontrol/değer sıkıştırmaya ve yan yana kopyalanamayan örnek değer tablolarına başvurma. Test girdisi dışındaki kısa değer referansları (örneğin Beklenen satırında) inline code olabilir.
- Her senaryonun sonunda tek **Beklenen:** satırıyla ekranda görülecek başarı, hata, seçili değer veya bildirim sonucunu belirt. Sonraki spec'e bağlı görünümü henüz mevcutmuş gibi sunma; bu fazda başarıyı nasıl anlayacağını açıkla.
- Başarı, validation, iptal, tekrar deneme ve kalıcılık dahil teslim edilen ilgili kullanıcı davranışlarını kapsa; aynı örnek veriyi sonraki senaryolarda kullan. Teknik kurulum, otomatik test komutları ve görünmeyen değişmezlerin doğrulaması teknik bölümde kalır. UI'sız özelliklerde gerçek istemci/API/CLI kullanımını göster. Manuel kılavuzu çalıştırılmış test sonucu gibi sunma.

**Örnek test adımı biçimi:**

````markdown
### 1. Yeni Item oluştur

**New Item** düğmesine bas.

**Title** alanı:

```text
Detail demo
```

**Add link** düğmesine bas ve açılan URL alanına yapıştır:

```text
https://example.com/detail-demo
```

**Save** düğmesine bas.

**Beklenen:** Item kaydedilir ve başarı bildirimi görünür.
````

**Teslim kontrolü:** Her adım kullanıcıya nerede, neye basacağını ve ne gireceğini açıkça gösteriyor mu? Her yazılacak/yapıştırılacak değer tek başına bir code fence'ten kopyalanabiliyor mu (tek kelimeler ve URL dahil)? Beklenen sonuç gerçekten bu fazda gözlemlenebiliyor mu? Tekrarlanan açıklamaları ve gereksiz ayrıntıyı çıkar; açıklık pahasına kısaltma.

## Gerekirse ekle

Ana formatı koru. Aşağıdaki küçük bölümleri yalnız diff/spec'teki somut değişiklik okuyucunun işlevi anlamasını veya kullanmasını kolaylaştırıyorsa ekle; hepsini her raporda kullanma.

| Durum | Opsiyonel içerik |
| --- | --- |
| Yeni veya değişen ekran | Ekran adı ve erişim yolu; önemli eylemler ve durumlar. Önceki davranış kaldırıldıysa önce/sonra farkını açıkla. |
| Birden fazla eylem veya durum geçişi | Kısa kullanıcı akışı, örnek senaryo veya küçük Mermaid diyagramı. |
| Yeni veri ilişkisi veya domain kuralı | Küçük ilişki tablosu/diyagramı ya da örnek; veri modeli envanteri değil. |
| Erişim, paylaşım, izin veya güvenlik sınırı | Kullanıcının hangi işlevlere hangi koşulla erişebildiği, reddedilen durumlar, henüz bulunmayan yüzeyler. |
| Arama, filtre, editör veya komut davranışı | Gerçekte uygulanan kısa kullanım örneği; desteklenmeyen davranışları söyle. |
| Harici entegrasyon veya yeni ayar | Servis ve amacı; gerekli ayarların sadece adı, kurulum bağlantısı ve gereken kullanıcı işlemi. |
| Geriye uyumsuz değişiklik veya zorunlu kullanıcı işlemi | Teslim durumunun hemen altında kısa uyarı ve etkisi. |

Ek bloklar olmadan da rapor tamdır. Normal ürün tablosu ve teknik maddeler yeterliyse ayrı bölüm açma; önemli bilgiyi tek yerde anlat. Gerçek ekran görüntüsü sadece mevcut ve doğrulanmış bir görsel varsa eklenir; olmayan ekran veya çıktı uydurma.

## Raporlama kuralları

- **İşlev odaklı:** Tabloda somut, anlaşılır ürün davranışları kullan; bir kabul kriteri birden fazla işlev içeriyorsa ayrı satırlara böl. Ticket/kriter numaralarını her satıra zorunlu ekleme. Karmaşık veya çok ticket'lı spec'lerde anlamlı başlıklarla grupla ve gerekli yerlerde ticket bağlantısı ver. Yazmadan önce her kabul kriterinin raporda karşılık bulduğunu kontrol et.
- **Durum:** ✅ tamamlandı ve doğrulandı; 🟡 kısmi veya doğrulama bekliyor; ⏳ bağımlılık nedeniyle açık; ❌ eksik/başarısız. Satırdaki açıklama sarı/kum saati durumunun nedenini belirtir. Genel durum ticket'larla tutarlı olmalı; implementasyon tamamlanmış ancak kabul kontrolleri açıksa bunu açıkça adlandır.
- **Teknik değişiklikler:** Eklenen veya değiştirilen önemli kütüphane, teknoloji, bileşen, route/API, şema/migration, entegrasyon ve yapılandırmayı açıkça isimlendir. Ne yapıldığını ve hangi amaçla kullanıldığını anlat; önemli kararın gerekçesini gerektiğinde ekle. Teknoloji ismini gizleme, tüm dosya/dependency listesini de dökme. Birkaç anlamlı kod bağlantısı kullan.
- **Kapsam:** Kullanıcıya açık işlev ile teknik altyapıyı ayır; mevcut olmayan özelliği tamamlandı olarak gösterme. Yerel çalışma ortamındaki başarıyı production teslimi olarak niteleme.
- **Açık iş:** Yalnız bu spec'in kapsamındaki eksik implementasyonu ve henüz yapılmamış doğrulamayı listele; kapatma koşulunu açıkla. Başka spec'e ait ürün davranışını burada eksik iş olarak gösterme. Kabul kriteri başka spec'in uygulanmasına bağlı bir kontrol içeriyorsa bunu ayrı kısa kapsam/kabul kriteri notunda belirt; kriterin/ticket'ın gerçek durumunu koru. Kullanıcıdan gerekli aksiyonu ancak gerçekten varsa belirt. Bu spec'e ait açık iş yoksa bölümü atla.
- **Okunabilirlik:** Önce ürün özeti ve taranabilir işlev tablosu, hemen ardından manuel test kılavuzu; teknik maddeler kılavuzdan sonra gelir. Karmaşık iş akışında kısa adımlar veya diyagram eklenebilir. Test adımları kısa ve doğrudan uygulanabilir olmalı. Rutin test sayıları, ayrı test/gerçek ortam döküm tabloları, ham loglar, commit geçmişi, sonraki faz planı yok; ancak teslimi etkileyen başarısız/atlanmış kontrolleri gizleme.
- Geçici rapordaki bağlantılar mutlak yerel dosya yolu olmalı; gizli değerler ve kişisel içerik dışarıda kalmalı.

## Tasarım dayanağı

[Derin araştırma](../research/spec-delivery-report.md): ürün anlatımı, kabul izlenebilirliği, teknik değişikliklerin açıklanması ve tamamlanma durumunun doğru gösterilmesi. Kriter doğrulaması rapor hazırlanırken yapılır; okuyucuya teknik kriter matrisi zorla gösterilmez.
