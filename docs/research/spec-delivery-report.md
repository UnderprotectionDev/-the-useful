# Araştırma: Spec teslim raporu nasıl tasarlanmalı?

**Tarih:** 28 Kasım 2026  
**İncelenen bağlam:** The Useful Parts, `$implement-spec`, [mevcut rapor sözleşmesi](../specs/IMPLEMENTATION-REPORT.md)

## Yönetici özeti

Tek bir evrensel yazılım teslim raporu standardı bulunmadı. İncelenen kuruluşlar, bir değişikliğin **kullanıcıya sağladığı değeri**, **gereksinimlerin karşılanmasını**, **teknik kararların gerekçesini** ve **üretime hazırlığı** farklı amaçlara yönelik belgelerle iletiyor. Bir ürün sahibinin tüm bunların ayrıntılarını aynı belgede okuması gerekmiyor.

The Useful Parts için öneri bir **spec teslim özeti** (feature delivery brief): ürün sürüm notlarının okunabilirliği, kabul kriterlerinin izlenebilirliği ve mühendislik handoff'unun önemli kararlarını birleştirir. Test dökümü veya dağıtım kontrol listesi değildir. Ürün davranışı ve gerçek teslim kapsamı önceliklidir; önemli doğrulama eksikleri açıkça görünür.

Bu araştırma şablonu değiştirmez. Aşağıdaki tasarım araştırmadan çıkarılan öneridir, bir firmanın aynen kullandığı iddia edilen şablon değildir.

## 1. Araştırma kapsamı ve yöntem

Birincil kaynaklar kullanıldı: kuruluşların kendi release notes'ları, yazım rehberleri, yayımlanmış mühendislik/ürün süreçleri, Scrum Guide ve okunabilirlik araştırması. Kaynaklar üç farklı soruya göre değerlendirildi:

1. Bir ürün sahibi değişikliği nasıl anlayacak?
2. İşin gerçekten tamamlandığı nasıl belirlenecek?
3. Teknik kararlar ve riskler ne kadar anlatılmalı?

Kamuya açık release notes'lar, tam iç teslim belgelerinin kopyası olarak kabul edilmedi. GitLab'ın açık el kitabı ve Google'ın yayımladığı mühendislik kılavuzu iç süreçlere dair daha güçlü kanıt sunar; diğer şirketler için yalnız kamuya açıklanan pratikler değerlendirildi. Her kuruluşun bütün ekiplerinin aynı formatı kullandığına ilişkin kanıt bulunmadı.

## 2. Büyük kuruluşlar nasıl teslimi açıklıyor?

### GitHub — Kullanıcının ne elde ettiğini anlat

GitHub'ın resmi [release notes yazım kılavuzu](https://docs.github.com/en/contributing/style-guide-and-content-model/style-guide#writing-release-notes-for-features), yeni bir işlevi kimin kullanabildiği, karşıladığı ihtiyaç, nasıl kullanıldığı ve ek dokümantasyon açısından tanımlar. Bilinen sorunların anlatımında etkilenen kullanıcı, gözlenebilir davranış ve gerekiyorsa yapılacak işlem önemlidir.

**Gerçek uygulama:** [GitHub Enterprise Server release notes](https://docs.github.com/en/enterprise-server%403.19/admin/release-notes) sürüme göre değişiklikleri ve bilinen sorunları ayırır. [GitHub Releases duyurusu](https://github.blog/changelog/2021-10-20-improvements-to-github-releases-generally-available/) ise kısa bir girişten sonra kullanıcının artık yapabildiği yeni eylemleri açıklar.

**Çıkarım:** İşlev başlığı ve kullanıcının gözlediği davranış önde olmalı. Komut, PR veya değişen dosya sayısı ürün çıktısının yerini tutmaz. Bilinen eksik, sahibin kullanımını etkiliyorsa saklanmamalı.

### GitLab — İç teslim durumu ile dış iletişimi ayır

[Product Development Flow](https://handbook.gitlab.com/handbook/product-development/how-we-work/product-development-flow/) geliştirme, inceleme, doğrulama ve tamamlanma durumlarını ayırır. İş öğesi açıklaması güncel bilgi kaynağıdır. Gerekli üretim doğrulaması tamamlandıktan sonra işin durumunun tamamlanmış olarak işaretlenmesi, önemli değişiklikler için ayrıca release post hazırlanması tarif edilir.

[Product Processes](https://handbook.gitlab.com/handbook/product/product-processes/) ve [sürüm notu yazım rehberinin yayımlanmış kaynak sürümü](https://gitlab.com/gitlab-com/content-sites/handbook/-/blob/8f36643dbfe44d35fc0d5b58be846e161a6a9e5d/content/handbook/product/product-processes/_index.md) çözülmek istenen kullanıcı problemi, çözüm ve faydayı vurgular. [Product Principles](https://handbook.gitlab.com/handbook/product/product-principles/) işlevin erken bir iterasyon olması halinde bunu açıkça ifade etmeyi savunur.

**Gerçek uygulama:** [GitLab 17.9 release notes](https://docs.gitlab.com/releases/17/gitlab-17-9-released/) işlev başlıklarına uygun paket/ortam ve dokümantasyon/iş öğesi bağlantıları ekler. Örneğin paralel Pages deployment işlevi için kullanım kapsamı, belge ve ilgili epic gösterilir. Bu, ürün sonucu ile takip edilebilir kaynağı yan yana getirir.

**Çıkarım:** Git'te commit edilmiş olmak, kabul kriterinin doğrulandığı veya ürünün dağıtıldığı anlamına gelmez. Ticket kalıcı gerçek durumun kaynağı, kısa teslim raporu ise okunabilir özet olmalı.

### Microsoft — İki farklı görünüm: release notes ve gereksinim izlenebilirliği

[Azure DevOps Sprint 265 release notes](https://learn.microsoft.com/en-us/azure/devops/release-notes/2025/sprint-265-update) kısa özet, alanlara göre işlevler, değişen kullanım ve gerekli yükseltme bilgilerini içerir. [Released features timeline](https://learn.microsoft.com/en-us/azure/devops/release-notes/features-timeline-released) sunulan işlevleri, ürün alanını, sürümleri ve uygunluk durumunu listeler.

Ayrıca Microsoft'un [Requirements traceability](https://learn.microsoft.com/en-us/azure/devops/pipelines/test/requirements-traceability) ve [End-to-end traceability](https://learn.microsoft.com/en-us/azure/devops/cross-service/end-to-end-traceability) rehberleri gereksinimleri test, bug, kod ve dağıtımla ilişkilendirmeyi açıklar. Ayrıntılı test sonuçlarına bu ilişkiler üzerinden gidilir; ürün notu bunların tamamını kopyalamaz.

**Çıkarım:** Raporun kabul kriteri bazında kontrol edilebilir olması önemli, ama ayrı bir test matrisi veya ham test sonucu dökümü gerekmiyor. Ticket numarası/başlığı ve kısa durum ifadesi yeterli izlenebilirlik sağlayabilir.

### Stripe — Kullanılabilirliği ve değişikliğin etkisini ayır

[Stripe product changelog](https://stripe.com/changelog) her işlevi adı, kısa kullanım tanımı, ürün alanı ve kullanılabilirlik etiketiyle (örneğin public preview veya general availability) sunar. [Stripe'ın API release süreci](https://stripe.com/blog/introducing-stripes-new-api-release-process) entegrasyona etkilerin kısa açıklamasını ve gerektiğinde geçiş adımlarını ayrıca ele alır.

**Gerçek uygulama:** Ürün changelog'undaki Kasım 2026 Postgres veri senkronizasyonu notu kısa bir işlev açıklaması, dokümantasyon bağlantısı ve preview durumuyla; planlanmış ödemeler notu ise farklı bir kullanılabilirlik etiketiyle gösterilir.

**Çıkarım:** Her çalışmanın durumunu açık etiketle anlat. Bir altyapının hazır olması ile kişinin gerçekten kullanabildiği bir özellik ayrıdır. Setup ya da migration gibi bir işlem okuyucunun eylemini gerektiriyorsa bunu görünür yap; rutin değişiklik ayrıntılarını genişletme.

### Google — Ürün değişikliği, kod değişikliği ve launch ayrı belgeler

[Google Cloud release notes](https://docs.cloud.google.com/release-notes) tarih, ürün ve değişiklik türüne göre organize edilir; sürüme hazır, preview, hata düzeltmesi veya bilinen sorun gibi bilgileri davranış açıklamasına ekler. Gerekli olduğunda kullanıcı aksiyonunu verir.

[Google Engineering Practices: CL descriptions](https://google.github.io/eng-practices/review/developer/cl-descriptions.html) bir kod değişikliğinin neyi ve neden değiştirdiğini kısa özet ve bağlamla açıklamayı önerir. Kaynak koda bakarak kararın gerekçesinin her zaman anlaşılamayacağı belirtilir. [Code review overview](https://google.github.io/eng-practices/review/) ise işlevsellik, tasarım, test ve dokümantasyon incelemesini mühendislik sürecinin parçası görür.

[Google SRE: Reliable Product Launches at Scale](https://sre.google/sre-book/reliable-product-launches/) ve [launch checklist](https://sre.google/sre-book/launch-checklist/) operasyonel hazırlığın bağımlılıklar, dağıtım, izleme ve geri dönüş gibi ayrı sorularını ele alır. Her launch için gereksiz yük yaratmamak amacıyla sürecin uyarlanmasını da tartışır.

**Çıkarım:** Teknik yaklaşım bölümünde hangi kütüphanelerin kurulduğunu saymak yerine önemli seçimleri ve gerekçelerini yaz. Üretime dağıtım yapılmadıysa üretimde kullanıma hazır izlenimi verme. Tüm launch checklist'ini her spec raporuna ekleme.

### Atlassian — Paydaşın karar verebilmesini sağla

[Atlassian Team Playbook: Weekly Project Updates](https://www.atlassian.com/team-playbook/plays/weekly-project-updates) paydaşlar için kısa üst düzey gerçekleşen işler, ihtiyaçlar, riskler ve kararlar; daha derin bilgi ihtiyacı olduğunda bağlantılı veya açılabilir ayrıntılar önerir. [Project status report guidance](https://www.atlassian.com/blog/teamwork/how-to-write-a-project-status-report) engelleri görünür kılmayı ve genel durumun gerçeği yansıtmasını vurgular.

**Çıkarım:** İlk birkaç satır okuyucunun işi kabul edip edemeyeceğini ve ondan bir aksiyon beklenip beklenmediğini açıklamalı. Ancak haftalık durum raporunu aynen kopyalamak yanlış olur: teslimde bir sonraki hafta/faz planı, bütçe, takvim ve ekip ilerleme tabloları bu projenin istediği belgeye ait değil.

### AWS — Operasyonel hazırlığı ancak ilgiliyse içeri al

[AWS Operational Readiness Reviews](https://docs.aws.amazon.com/pdfs/wellarchitected/latest/operational-readiness-reviews/operational-readiness-reviews.pdf) operasyonel riskleri yaşam döngüsü boyunca risk odaklı kontrol listeleriyle ele almayı açıklıyor. [AWS cutover guidance](https://docs.aws.amazon.com/prescriptive-guidance/latest/best-practices-migration-cutover/cutover-stage.html) geçişten önce operasyonel hazırlık incelemesini öneriyor.

**Çıkarım:** Veri kaybı, erişim, migration ve dağıtım gibi karar etkileyen sınırlamalar raporda yer alabilir. Fakat çalışma bir geliştirme branch'inde tamamlanıyorsa bunu kapsamlı go-live veya operasyonel devir olarak nitelememeliyiz.

### AI coding agent'lar — Özet ile doğrulama aynı şey değil

[GitHub Copilot app dokümantasyonu](https://docs.github.com/en/copilot/how-tos/github-copilot-app/managing-issues-and-pull-requests) PR özetini, CI sonuçlarını ve inceleme etkinliğini ayrı bilgiler olarak sunar; dosya diff'i ayrıca incelenebilir. [GitHub Copilot PR summary rehberi](https://docs.github.com/en/copilot/tutorials/roll-out-at-scale/drive-downstream-impact/accelerate-pull-requests) agent'ın ürettiği teknik değişiklik özetinin okuyucu tarafından gözden geçirilmesini önerir. Bu özet, ürün sahibinin kabul kriteri değerlendirmesinin yerine geçmez.

[OpenAI Codex Cookbook — Iterative repair loops](https://developers.openai.com/cookbook/examples/codex/build_iterative_repair_loops_with_codex) bir agent çıktısının inceleme, düzeltme ve çalıştırılabilir doğrulamadan geçmesini; kaydın değişikliği, sonucu ve açık işleri anlatmasını örnekliyor. Bu bir örnek iş akışıdır, tüm Codex teslimlerinin zorunlu formatı değildir.

**Çıkarım:** `$implement-spec` raporu agent'ın kendisi tarafından üretilse de niyeti veya yaptığı işlemleri değil, son durumda gerçekten gözlenen davranışı ve açık kalanları anlatmalı. Raporun güzel görünmesi kabul kriterlerini karşılamanın kanıtı sayılmaz; doğrulama ayrı yürütülür.

## 3. Standartlar ve okunabilirlik araştırmaları

| Kaynak | Ne öğretiyor? | Bizim rapora etkisi |
| --- | --- | --- |
| [Scrum Guide 2020](https://scrumguides.org/docs/scrumguide/v2020/2020-Scrum-Guide-US.pdf) | Done, ürünün ortak kalite koşullarını karşılayan kullanılabilir increment durumudur; eksik iş Done olarak sunulmaz. | Kabul kriteri ve kalite doğrulaması ayrıdır; yeşil durum kanıta dayanır. |
| [GOV.UK Writing user stories](https://www.gov.uk/service-manual/agile-delivery/writing-user-stories) | Kabul kriterleri kullanıcı ihtiyacının karşılandığını gösteren sonuçlardır; gerektiğinde kanıta bağlanır. | Her spec/ticket kriterini kapsa, uygulamanın yaptığı işi kullanıcı sonucu olarak anlat. |
| [Keep a Changelog 2.0](https://keepachangelog.com/en/2.0.0/) | Okuyucu için önemli değişiklikleri seç, açık ve öz yaz. | Değişen her dosya, bağımlılık ve commit rapor maddesi olmamalı. |
| [GOV.UK clear structure](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-structure/) | Sonucu başa al, açıklayıcı başlıklar kullan, tekrarları azalt. | İlk ekranda durum ve etkisi; detay aşağıda. |
| [Nielsen Norman Group: Concise, Scannable, Objective](https://www.nngroup.com/articles/concise-scannable-and-objective-how-to-write-for-the-web/) | Yazarların web okuma çalışmalarına göre kısa, taranabilir ve nesnel içerik kullanıcıların bilgiyi bulmasına yardımcı olur. | Sade Markdown, kısa satırlar, anlam odaklı başlıklar. |
| [Diátaxis](https://diataxis.fr/start-here/) | Başvuru, açıklama, öğretici ve iş yapma rehberleri farklı kullanıcı ihtiyaçlarına hizmet eder. | Teslim özeti ile uzun kullanım kılavuzu veya referans dökümanını karıştırma. |

NN/G çalışması 1997 dönemi web sayfalarını inceler; burada belirli bir Markdown şablonunun ölçülmüş üstünlüğü olduğunu iddia etmiyorum. İlke düzeyinde bir dayanak olarak kullanıyorum.

### Acceptance criteria ile Definition of Done farkı

- **Acceptance criteria:** Bu iş için beklenen somut davranışlar ve istisnalar. Örneğin çıkıştan sonra özel erişim reddedilir.
- **Definition of Done:** Bütün işler için geçerli kalite/teslim koşulları. Örneğin ilgili testler, repo standartları, inceleme ve başarılı doğrulama.
- **Kullanılabilirlik:** İşlevin hangi ortamda mevcut olduğu. Entegrasyon branch'inde çalışan, gerçek ortamda çalıştırılan ve production'a dağıtılan aynı anlama gelmez.

Rapor bu üç ayrı olguyu çelişkisiz anlatır. Başarılı genel test koşusu, tek başına her kabul kriterinin doğrulandığını göstermez; başarılı gerçek Google girişiyse tek başına iki fiziksel cihazın davranışını doğrulamaz.

## 4. Hangi rapor türü ihtiyacımıza uygun?

| Belge | Asıl soru | Bu projedeki rolü |
| --- | --- | --- |
| Release notes / changelog | Yeni ne kullanabiliyorum? | Ton ve davranış açıklaması alınmalı, tek başına yeterli değil. |
| Acceptance traceability matrix | Her gereksinim karşılandı mı? | Kabul kriterlerinin izlenebilirliği alınmalı, tüm test tablosu gerekmez. |
| Developer handoff / change description | Teknik olarak ne değişti, neden? | Önemli teknik kararlar ve bağlam alınmalı. |
| Status report | İlerleme ve engeller nedir? | Genel durum ve açık işlerden karar etkileyenler alınmalı; haftalık plan gereksiz. |
| QA report | Hangi koşu, test, ortam, sonuç? | Kanıt kaynağı; ana teslim belgesinde rutin döküm gereksiz. |
| Launch readiness / operational handoff | Üretime güvenle geçebilir miyiz? | Gerçek bir üretim geçişi istenirse ayrı belge. |

**Önerilen birleşim:** ürün davranışı + kriter durumları + seçilmiş teknik kararlar + geçerli açık işler. Bu bir release note'un aynısını kopyalamaktan daha doğru; tek başına bir QA raporundan daha kullanışlı.

## 5. Mevcut rapor değerlendirmesi

Mevcut [IMPLEMENTATION-REPORT.md](../specs/IMPLEMENTATION-REPORT.md) iyi bir temel: geçici rapor, kısa durum, ürün davranışı, teknik yaklaşım, açık kontroller. Ayrı test dökümünü zaten kaldırıyor. Ancak örnek 01 raporunda dört belirgin sorun var.

1. **Durum ancak emojiyle ifade ediliyor.** Sarı işaretin uygulama eksikliği mi, doğrulama eksikliği mi olduğu her satır için anlaşılır olmalı. Metinli durum etiketi renk dışındaki anlamı taşır.
2. **Aynı işlev birkaç bölümde tekrar ediyor.** Google hesabının bağlanması hem tabloda hem teknik bölümde tekrar anlatılıyor. Teknik bölüm mekanizmanın kendisinden çok kararın nedenini ve sınırlarını açıklamalı.
3. **Sekiz ürün satırı üç kabul kriteriyle yeterince izlenebilir değil.** Okur bir kriterin kısmi olup olmadığını anlamak için satırları kendisi eşleştiriyor. Ticket/kriter numarasını hafif biçimde belirtmek veya kriter bazında gruplamak çözebilir.
4. **Hazır altyapı = hazır özellik gibi algılanabilir.** Dosya indirme yolu var ama Item yükleme/arama ürün davranışları henüz yok. İki bağımsız oturum doğrulanmış ama fiziksel iki cihaz değil. Bir rapor bunların kullanım sınırını daha açık göstermeli.

Aynı eksikleri üst özet, tabloda ayrı satırlar ve açık işler bölümünde üç kez yazmak yerine kritik durum önce kısaca, ayrıntı yalnız tek bir yerde anlatılabilir.

## 6. Önerilen teslim belgesi modeli (araştırma önerisi)

### İlk katman: teslim kararı

Başlık, tek durum cümlesi, ilgili spec/ticket bağlantısı, gerekirse teslim edilen ortam veya kod referansı. Okuyucu birkaç saniyede sonucu bilmeli.

Örnek: **Kısmi teslim — gerçek Google girişi çalışıyor; fiziksel iki cihaz ve henüz mevcut olmayan Item/arama erişimi kabul kontrolleri açık.**

### İkinci katman: gereksinim ve ürün davranışı

Basit spec'te tek tablo:

| Kabul kriteri | Teslim edilen davranış | Durum |
| --- | --- | --- |
| 02 / 1 | Oturumlar aynı Library kimliğini kullanır; özel Library ve dosya erişimi oturuma bağlıdır. | 🟡 Kısmi |
| 02 / 2 | Çıkış yapılan oturum erişimini kaybeder, diğer oturum devam edebilir. | ✅ Tamamlandı |
| 02 / 3 | İlk doğrulanmış sahip hesabı bağlanır, başka hesaplar reddedilir. | ✅ Tamamlandı |

Karmaşık yerlerde tek kriteri farklı gözlenebilir davranışlara bölmek gerekebilir; aynı kriter referansı korunmalı. Çok ticket'lı spec'te ticket başına küçük başlıklar büyük tabloya alternatif olabilir. Her satır kullanıcının ne yapabildiğini, önemli şartı veya istisnayı anlatır.

### Üçüncü katman (gerektiğinde): önemli uygulama kararları

- **Karar → gerekçe → önemli sınır** biçiminde 2–4 kısa madde.
- Kod bağlantısı kararın kaynağını verir; her dosyanın listelenmesi gerekmez.
- Karmaşık yaşam döngüsü veya kullanıcı akışı varsa kısa numaralı akış ya da diyagram eklenir. Basit giriş için tablo yeterliyse tekrar edilmez.
- Çalıştırmak için kullanıcıdan gerçek işlem gerekiyorsa ilgili adım veya README bağlantısı verilir.

01 örneğinde anlamlı kararlar: Google Personal Mode ve kalıcı Google kimliğiyle tek sahip hesabını bağlamak; kimlik/oturumu ortak Neon veritabanında saklamak; yeni özel web işlevlerinin uygulama seviyesinde ortak yetkilendirmeyi kullanması.

### Son katman: istisnalar ve kullanıcı aksiyonu

İki ayrı durumun farkını koru:

- **Uygulandı, doğrulama eksik:** Kullanıma hazır görünen bir davranış için eksik doğrulama; örneğin ikinci fiziksel cihaz testi.
- **Henüz uygulanmadı / bağımlı:** Başka bir işlev gerekli; örneğin Item ve arama uçları.

Her açık kontrolün neyi etkilediğini, kapatma koşulunu ve gerekiyorsa kullanıcıdan beklenen işlemi yaz. Kullanıcıdan hiçbir işlem gerekmiyorsa bu bilgiyi yalnız gerçekten yararlı olduğunda söyle. Sıradaki spec'in planını anlatma.

### Test bilgisi nerede durmalı?

**Test çalıştırmak ve kabul kriterlerini doğrulamak gerekli; teslim raporunda ayrı test dökümü zorunlu değil.**

- Başarılı rutin test sayıları kaliteyi anlatmak için tek başına yeterli değil; değişiklikle ilgisi olmayan testler sayıyı büyütebilir.
- Doğrulama kanıtlarının kalıcı yeri ilgili ticket, test ve CI kayıtlarıdır. Rapor bu kanıtlara gerektiğinde işaret eder.
- Teslim kararını etkileyen başarısız veya atlanan kontrol, uygulanan ortamla ilgili sınırlama ve kullanıcı açısından önemli gerçek ortam gözlemi ilgili kriterin yanında veya açık kontrollerde belirtilir.
- Gerçek Google girişi bu spec'in önemli ürün sonucu olduğu için tek cümle değerli; 7 Bun/9 Playwright gibi rutin sayılar ana rapora değer katmıyor.

## 7. Rapor kalite ölçütü

Bir teslim özeti aşağıdaki soruları hızlıca cevaplayabiliyorsa yeterlidir:

- Şu an spec gerçekten tamamlandı mı, yoksa yalnız bir kısmı mı?
- Kullanıcı artık ne yapabiliyor, hangi koşullarda?
- Spec/ticket'taki her kabul kriteri nerede karşılanıyor?
- Yapılan önemli teknik seçimin sebebi ne?
- Yapılmamış ve yalnız doğrulanmamış işler ayırt edilebiliyor mu?
- Kullanıcıdan gerçekten bir işlem gerekiyor mu?

Zorunlu olmayan bölümleri atlamak, uzunluğunu azaltmak, ancak teslim gerçeğini eksiltmemek önerilir. Bu sayede geçici `implementation.md` ürün sahibine yönelik okunabilir bir sonuç olarak kalır, Git'teki spec/ticket/README ise kalıcı bilgi kaynağı olmaya devam eder.
