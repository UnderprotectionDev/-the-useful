# CI geri bildirim süresini kısaltmak

Uygulama durumu: CI yalnız Chromium Headless Shell kuruyor. Workflow Lint PR’larda ilgili dosya yollarına göre tetikleniyor ve main push’larında tam tarama yapıyor. GitHub üzerinde hız kazancı henüz ölçülmedi.

Araştırmadaki ilk deney için `CI / Build and browser tests` işinde yalnız Chromium headless shell kurulumunu öneriyorum. Tek bir adım değişiyor ve üretim ile geliştirme testleri aynı kalıyor. Altı Bun kurulumunu birleştirme veya E2E testlerini makinelere bölme kararını ise iş süreleri ve kuyruk verisiyle vermek gerekir. Aşağıdaki sayımlar çalışma ağacındaki yapılandırmadan gelir. Geçmiş koşu süreleri ayrı ölçülüyor. [CI workflow’u](../../.github/workflows/ci.yml) · [Playwright yapılandırması](../../playwright.config.ts)

## Altı Bun kurulumu nerede çalışıyor?

| Workflow | Ortak kurulumu çağıran işler |
| --- | --- |
| [CI](../../.github/workflows/ci.yml) | `static`, `verify` |
| [Bun Coverage](../../.github/workflows/bun-coverage.yml) | `coverage` |
| [Fallow](../../.github/workflows/fallow.yml) | `duplicates` |
| [Migrations](../../.github/workflows/migrations.yml) | `migrations` |
| [PostgreSQL Integration](../../.github/workflows/postgres-integration.yml) | `database` |

Tam bir PR veya main push tetiklemesinde bu altı işin her biri Node ve Bun kurar, paket önbelleğini geri yüklemeyi dener ve kendi runner’ında `bun install --frozen-lockfile` çalıştırır. [Bun Audit](../../.github/workflows/bun-audit.yml) Bun aracını kurup doğrudan denetim yapar. Altı kurulumun süreleri toplam runner tüketimine girer. Paralel çalışabildikleri için PR bekleme süresine etkileri ayrı ölçülmelidir. [Ortak kurulum adımları](../../.github/actions/setup-project/action.yml) · [GitHub iş yürütme modeli](https://docs.github.com/en/rest/actions/workflow-jobs)

Kurulum maliyeti baskın çıkarsa ilk birleştirme adayı Fallow ile statik kontrollerdir. İkisi de kaynak kod üzerinde çalışır. Bu deney bir kurulumu kaldırırken Fallow süresini statik işin sonuna ekler. İş adları zorunlu kontrol olarak kullanılıyorsa birleştirmeden önce dal kurallarını kontrol edin. PostgreSQL işini birleştirmek ayrıca servis başlatma maliyetini ve veritabanı bağımlılığını diğer kontrollere taşır. [Fallow](../../.github/workflows/fallow.yml) · [PostgreSQL işi](../../.github/workflows/postgres-integration.yml)

## Tarayıcı ve paket önbelleği

- **Chromium.** Mevcut komutu `bunx --no-install playwright install --with-deps --only-shell chromium` ile deneyin. Yerel Playwright CLI bu seçeneği destekliyor. Tek proje varsayılan headless modunda çalışıyor ve bir tarayıcı kanalı seçmiyor. Böylece Linux sistem bağımlılıkları kurulurken tam Chromium indirmesi elenir. İki E2E komutunun da geçtiğini kontrol edin. İleride görünür pencere veya `channel: "chromium"` kullanılırsa kurulum seçimini yeniden değerlendirin. [Playwright tarayıcıları](https://playwright.dev/docs/browsers) · [Repo yapılandırması](../../playwright.config.ts)
- **Bun.** Mevcut anahtar işletim sistemi, mimari, Bun 1.4.5 ve `bun.lock` özeti içeriyor. Arşiv `~/.bun/install/cache` içindeki paketleri taşır. Tam isabette de Bun bunlardan proje bağımlılıklarını kurar. Kilit dosyası sık değişiyor ve indirmeler pahalı çıkıyorsa aynı platform ve Bun sürümüyle sınırlı bir `restore-keys` öneki deneyin. Tam isabet, kısmi eşleşme ve soğuk kurulum için geri yükleme, kurulum ve kayıt sürelerini birlikte karşılaştırın. PR’da oluşturulan önbelleğin kapsamı ilgili PR’ın merge ref’iyle sınırlıdır. [Ortak action](../../.github/actions/setup-project/action.yml) · [Bun global cache](https://bun.com/docs/pm/global-cache) · [GitHub önbellek eşleşmesi ve kapsamı](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching)
- **Playwright.** Tarayıcı ikilileri için ilk deneyde ek önbellek açmayın. Playwright, arşivi geri yükleme maliyetinin indirmeye yaklaşabildiğini ve Linux sistem bağımlılıklarının ayrıca kurulacağını belirtiyor. [Playwright CI rehberi](https://playwright.dev/docs/ci#caching-browsers)

## Eşzamanlılık ve değişen dosyalar

PR workflow’larında gruplar workflow’a özgü önek ve PR numarası kullanıyor. Yeni commit gelince aynı PR’ın eski çalışması iptal ediliyor. Main push’larında grup SHA içeriyor ve çalışan işi iptal etme kapalı. Bu düzeni koruyup iptal edilmiş koşularda fiilen tüketilen runner süresini ayrı izleyin. Haftalık veya elle başlatılan CodeQL, PR geri bildirim yolunun dışında. [CI](../../.github/workflows/ci.yml) · [CodeQL](../../.github/workflows/codeql.yml) · [GitHub concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)

Dosya filtresinin en dar adayı iki araç çalıştıran Workflow Lint. Girdileri arasında `.github/workflows/**`, `.github/actions/**` ve araçların yapılandırmaları bulunur. Migrations için yalnız SQL dosyalarını izlemek şema değişip migration üretilmeyen PR’ı kaçırır. Olası filtreye `src/db/schema/**`, şemanın içe aktardığı dosyalar, `drizzle/**`, `drizzle.config.ts`, paket betikleri, kilit dosyası, ortak action ve workflow da girmeli. Bun Audit için yalnız kilit değişikliklerinde koşmak, bağımlılık sabitken yayımlanan güvenlik duyurularının sonraki PR veya push’ta görülmesini geciktirir. [Workflow Lint](../../.github/workflows/workflow-lint.yml) · [Drizzle yapılandırması](../../drizzle.config.ts) · [Migrations](../../.github/workflows/migrations.yml) · [Bun Audit](../../.github/workflows/bun-audit.yml)

Önce hangi kontrollerin zorunlu olduğunu dal kurallarından doğrulayın. GitHub, `on.paths` yüzünden tüm workflow atlanırsa zorunlu kontrolü beklemede bırakabilir. Böyle bir kontrolde workflow’u her PR’da başlatın, değişikliklere göre pahalı adımları koşullandırın ve mevcut kontrol adının sonuç üretmesini sağlayın. Dosya tespiti hata verirse kontrolü çalıştırın. GitHub’ın yerleşik yol filtresi ilk 300 değişen dosyayı değerlendirir. Büyük PR’lar için bu sınırı da hesaba katın. [GitHub tetikleyici ve diff kuralları](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onpushpull_requestpull_request_targetpathspaths-ignore)

## E2E testlerini bölme

Bugün iki spec dosyası aynı işte önce üretim, sonra geliştirme sunucusuna karşı çalışıyor. `fullyParallel: true` olduğundan Playwright ayrı makinelerde test düzeyinde bölme yapabilir. E2E kritik yolu belirliyorsa ilk karşılaştırma, üretim ve geliştirme komutlarını iki işe ayırmak olsun. Üretim işi derlemeyi, route tree ve bundle kontrollerini üstlenebilir. Ardından gerekirse her mod için iki shard deneyin (`--shard=1/2`, `--shard=2/2`). Üretim shard’ları aynı derleme çıktısını kullanacaksa artifact yükleme ve indirme süresini de sayın. Her ek makine kurulum ve sunucu başlatma işini tekrarlar. Rapor adlarını mod ve shard ile ayırın, birleşik rapor gerekiyorsa blob raporlarını `merge-reports` ile birleştirin. Her modun test listesinin eksiksiz yürüdüğünü doğrulayın. [Test dizini](../../tests/e2e/) · [Komutlar](../../package.json) · [Playwright sharding](https://playwright.dev/docs/test-sharding)

## Ölçüm ve karar

| Ölçü | Hesap ve karar |
| --- | --- |
| PR geri bildirim süresi | Aynı PR revizyonu için ilk ilgili koşunun oluşturulmasından son zorunlu kontrolün bitişine kadar geçen süreyi alın. Başarılı koşular için medyan, p95 ve örnek sayısını verin. Başarısız koşularda ilk hataya kadar geçen süreyi ayrıca gösterin. |
| Kuyruk ve runner tüketimi | Bağımsız başlangıç işlerinde ilk deneme için workflow oluşturma ile iş başlangıcı arasındaki gecikmeyi yaklaşık kuyruk göstergesi olarak izleyin. Her işin bitiş eksi başlangıç süresini toplayarak runner-dakika hesaplayın. İptal edilen denemelerin tüketimini ayrıca gösterin. |
| Değişikliğin etkisi | Aynı kaynak revizyonu, runner türü ve test kapsamıyla kod değişikliğini tek değişken olarak deneyin. Soğuk ve sıcak önbellekleri ayırın. Bun kurulumunu, cache işlemlerini, tarayıcı kurulumunu, derlemeyi ve iki E2E modunu ayrı zamanlayın. Composite action tek adım görünüyorsa alt adımları iş günlüğünden ölçün. |
| Karar koşulu | PR ve main örneklerini ayrı değerlendirin. Yeniden denemeleri `run_attempt` ile ayırın. Kritik yol veya toplam tüketimdeki iyileşmeyi, diğer ölçüdeki maliyet ve hata oranıyla birlikte raporlayın. Kapsamı daraltan ya da zorunlu kontrolü beklemede bırakan varyantı eleyin. |

GitHub koşu API’si olay, SHA ve deneme bilgilerini, iş API’si ise iş ve adımların başlangıç, bitiş ve sonuçlarını verir. Farklı workflow’ları karşılaştırırken aynı PR revizyonunu eşleştirin. Tarihsel ölçüm gelene kadar hangi işin kritik yolu belirlediği açık kalıyor. [Workflow runs API](https://docs.github.com/en/rest/actions/workflow-runs) · [Workflow jobs API](https://docs.github.com/en/rest/actions/workflow-jobs)

### Önceki CI ile ölçülen başlangıç değerleri

| Başarılı PR koşusu | Oluşturulmadan tamamlanmaya | Playwright ve Linux bağımlılıklarının kurulumu | Bun paket kurulumu |
| --- | ---: | ---: | ---: |
| [30 Kasım](https://github.com/UnderprotectionDev/-the-useful/actions/runs/46375782869) | 50 sn | 19 sn | 2 sn |
| [27 Kasım, ikinci koşu](https://github.com/UnderprotectionDev/-the-useful/actions/runs/45994567791) | 78 sn | 37 sn | 1 sn |
| [27 Kasım, ilk koşu](https://github.com/UnderprotectionDev/-the-useful/actions/runs/45993819823) | 59 sn | 18 sn | 1 sn |

Bu üç koşu önceki workflow sürümlerine ait. Yeni dokuz workflow için runner süresi veya hızlanma oranı henüz ölçülmedi. Projenin kilitli Playwright sürümüyle yapılan yerel dry-run, `--only-shell` seçeneğinin tam Chrome indirmesini kaldırdığını gösterdi. Yalnız Headless Shell ve FFmpeg içeren bir tarayıcı diziniyle Chromium testlerinin üretimde 9/9, geliştirmede 9/9 geçtiği doğrulandı. Linux sistem bağımlılıkları için CI komutunda `--with-deps` korunmalı.
