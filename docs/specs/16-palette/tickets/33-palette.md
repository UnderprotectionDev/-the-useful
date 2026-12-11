# 33: Command Palette ile arama, açma ve kopyalama

**Spec:** [Command Palette ile Klavyeden Bulma ve Kullanma](../spec.md)

**What to build:** Kullanıcı Mod+K ile Item veya Collection bulup açabilsin, odaktaki parametresiz metni iki klavye eyleminde kopyalayabilsin ve uygun medya/dosya veya kayıt eylemine geçebilsin.

**Blocked by:** [32 — Kütüphane başlangıcı ve klavye gezinmesi](../../15-navigation/tickets/32-navigation.md)

**Status:** done

## Acceptance criteria

- [x] Mod+K ile ortak arama açılır, Item veya Collection bulunur, klavyeyle açılır.
- [x] Doğru parametresiz sonuç odaktayken en fazla iki klavye eylemiyle doğru metin kopyalanır.
- [x] Görsel/dosya eylemine ve hızlı kayda Palette'ten ulaşılır.


## Implementation and verification

- Owner kabuğunda Mod+K ile açılan Command Palette, Pacer ile geciktirilen ortak Search oRPC sorgusunu ve sunucu sayfalamasını kullanır. Collection tam yolları ve Item Membership'leriyle tekil kimlik korunur; cmdk seçim ve klavye gezinmesini, Router hedef açmayı, Base UI Dialog odak iadesini yönetir. Aynı hedef tekrar açıldığında açan kontrole odak döner. TanStack Hotkeys scope'ları diğer açık dialog'ların klavyesini korur ve tuş tekrarını engeller.
- Uygun tek metin/kod bloğunda Tab + Enter ile özgün metin kopyalanır. Karma Content'te uygun bloklar ayrı hedeflerdir; belirsiz toplu kopyalama yoktur. Clipboard hatasında özgün metin Palette içinde seçilebilir. Parametreli blokların doldurulması Spec 29'a bırakıldı. Görsel inceleme ve indirme mevcut özel asset erişimini, New Item mevcut Collection/Inbox hedefini ve Capture akışını kullanır.
- TDD ile gerçek owner route ve oRPC üzerinden yedi Playwright senaryosu eklendi: Item/Collection açma ve axe, tek ve karma blok kopyalama (whitespace, rich text, hata, parametreli blok), özgün görsel/dosya ve New Item hedefi, aynı adlı Collection'larda ikinci sayfa/odak, Unicode sorgu doğrulaması, modal kısayol kapsamı/tuş tekrarı ve duraklatılan geçersiz arama önbelleği. Authenticated CI listesine Palette testleri eklendi.
- Standards (4 uyumsuzluk, 2 kod kokusu değerlendirmesi) ve Spec (5 bulgu) incelemelerindeki bulgular `cd0879e` ile giderildi. Bu kod commit'inde macOS ARM64, Bun 1.4.5, Node 24.23.0, izole PostgreSQL 16.15 ve bellek içi S3-compatible test endpoint'i ile `bun run verify` kesintisiz geçti: lint/format, typecheck, Knip, 100 Bun testi, production build, gzip bütçesi (912859 / 913408 byte), 72 production ve 72 development Playwright testi (Palette 7/7 her birinde), Storybook build, 139 interaction ve 37 browser regression testi. Actionlint ve offline zizmor da geçti. İlk implementer development koşusunun üç zaman aşımı son entegrasyon doğrulamasında tekrarlanmadı. PostgreSQL 18.7 CI, gerçek Google OAuth ve R2 kullanılmadı; yeni migration yok. Yeni Hotkeys bağımlılığı Tech Stack'te önceden seçilmiş sürüm 0.27.4'tür.

## Zen Browser manual QA follow-up

- Yerel Zen Browser manuel denemesinde doğru Collection'a New Item, Tab + Enter ile boşluk ve Unicode koruyan Copy, Item/Collection kimliğiyle açma, görsel inceleme ve TXT indirme başarılıydı; indirilmiş dosya özgün dosyayla byte-for-byte aynıydı.
- İndirme sonrası focus kaybı gerçek Palette route testinde tekrar üretildi. Ortak DownloadContent, Base UI Button'ın `focusableWhenDisabled` seçeneği ve `aria-busy` ile işlem sırasında/sonrasında odağı kaybetmez; bekleyen işlemde tekrar Enter ikinci indirme başlatmaz.
- Zen'deki Finder çoklu paste gözleminde yalnız ilk dosya geldi. Firefox'un [açık Clipboard hata kaydı](https://bugzilla.mozilla.org/show_bug.cgi?id=864052) bu sınırı açıklıyor; uygulama tarayıcının sunmadığı File'ları okuyamaz. Ortak editör FileHandler'ın sunduğu tüm dosyaları korur. Görünür Choose files düğmesi mevcut react-dropzone çoklu seçimini açar; çoklu drop alternatifi ve paste sınırlaması editörde açıklanır. Yeni route testi iki dosyalı ClipboardEvent ve iki dosyalı chooser ile dört özgün dosyanın saklandığını ve yetkili indirmede baytlarının değişmediğini doğrular.
- Düzeltmeler Chromium production/dev regresyonlarında, ayrı geçici Firefox projesinde indirme odağı ve çoklu seçim/byte bütünlüğü testlerinde geçti. Firefox sentetik ClipboardEvent iki File içeren DataTransfer'ı olayda sıfır File olarak sunuyordu; bu deneme native Zen çoklu paste'inin düzeldiği anlamına gelmez. İki beş-worker `bun run verify` koşusunda mevcut development Restore ve Navigation senaryoları zaman aşımına uğradı; production'da 73/73 ve yeni regresyonlar her iki koşuda geçti. Son temiz koşuda yalnız geçici yerel Playwright worker sayısı 2 yapıldı: `bun run verify` (100 Bun, 73 production/73 development Playwright, 139 Storybook interaction, 37 browser regression, 913013/913408 gzip byte) kesintisiz geçti. Worker ayarı geri alındı; migration ve yeni dependency yok.
