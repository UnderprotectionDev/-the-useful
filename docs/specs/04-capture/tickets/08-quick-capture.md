# 08: Tek içerikle hızlı kayıt

**Spec:** [İçeriği Kütüphaneye Kaydetme](../spec.md)

**What to build:** Kullanıcı tek URL, metin, kod, görsel veya dosyayı yapıştırarak/bırakarak en fazla iki eylemde seçili hedefe veya Inbox'a kaydedebilsin.

**Blocked by:** [04 — İç içe Collection oluşturma](../../02-organize/tickets/04-subcollections.md)

**Status:** done

## Acceptance criteria

- [x] Bir URL, metin veya kod klavyeyle yapıştırılıp en fazla iki eylemde kaydedilir.
- [x] Görsel ve tek dosya bırakılarak aynı bütçeyle kaydedilir; özgün dosya baytları korunur.
- [x] Açık Space/Collection varsayılan hedef, diğer ekranlar üyelik yoktur; kullanıcı hedefleri değiştirebilir.
- [x] Tür, tutum veya etiket zorunlu değildir; başlık değiştirilebilir.
- [x] Odaktaki editör/dialog ikinci kayıt açmaz; hata sonrası tekrar denenebilir.


## Implementation and verification

- Owner route'unda paste/drop veya New Item → düzenlenebilir Title, varsayılan Space/Collection ya da Inbox ve değiştirilebilir Membership hedefleri. TanStack Form taslak/gönderim durumunu, Query oRPC mutation'ını, shadcn Dialog/Checkbox/Toast ve react-dropzone dosya etkileşimini yönetir. Odaktaki editör ve açık dialog önceliklidir; hata sonrası taslak korunur.
- `items.capture` owner korumalı oRPC sözleşmesi ve Drizzle/PostgreSQL migration'ı Item, Content, Source, Membership ve bağımsız Lifecycle/Maturity/Validity başlangıçlarını oluşturur. Multipart orijinal dosya baytları private storage'a yazılır; DB işlemi başarısızsa hazırlanan dosya temizlenir. Yetkili asset endpoint'i aynı özgün baytları verir.
- Link metadata best-effort ve kullanıcı başlığından bağımsızdır. Merkezi HTTP politikası public IPv4'e sabit bağlantı, TLS host doğrulaması, proxy yasağı ve süre/boyut limitleri uygular; en fazla 5 yönlendirmenin her adresi aynı kontrollerden yeniden geçer. IPv6-only ve özel ağ adreslerinde metadata olmadan kaydetme devam eder. Tek dosya limiti 25 MiB'dir; karma içerik ve tekrar kontrolü 09/10 kapsamındadır.
- Bun 1.4.5, izole PostgreSQL 16.15 ve private storage ile `bun run verify` geçti (10 Bun test, production ve development'ta 14'er Playwright test). Klavye ile URL/metin/kod; gerçek browser drop/HTTP multipart ile görsel ve dosya baytları; hedefler, yeniden deneme, erişilebilirlik ve private access doğrulandı. PostgreSQL integration ayrıca geçersiz hedef/owner erişimini ve başarısız hazırlanan dosya temizliğini doğruladı. Drizzle schema kontrolü ve yeni migration Squawk lint geçti; public HTTPS metadata smoke başarılı. PostgreSQL 18.7, S3 ve gerçek Google OAuth bu doğrulamada kullanılmadı.

- Review düzeltmeleriyle gerçek browser image paste, açık dialog içinde Dropzone native file paste, Unicode-safe link metadata ve Content kind düzeltme/validation sonrası tekrar deneme doğrulandı.

- Sonraki storage kararı: görsel ve dosya yüklemeleri private Cloudflare R2'ye yapılır; yerel disk staging veya fallback yoktur. Geçmişteki local-storage doğrulama notları tarihsel sonuçlardır. Güncel sözleşme [PRD §6.5](../../../PRD.md#65-içerik-ve-medya) ve [Tech Stack](../../../TECH-STACK.md) ile tanımlanır.
