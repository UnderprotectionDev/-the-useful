# 43: Ajanın el değmemiş kendi Item'ını atomik düzeltmesi

**Spec:** [Ajanın Kendi Kaydını Düzeltmesi](../spec.md)

**What to build:** Aynı Agent connection kendi el değmemiş Active Raw Item'ını güncel Revision üzerinden atomik düzeltebilsin. Kullanıcı müdahalesi yetkiyi kalıcı kapatsın ve eşzamanlı yazmalar birbirini ezmesin.

**Blocked by:** [22 — Trash'ten önceki duruma geri yükleme](../../09-manage/tickets/22-restore-item.md), [42 — Ajanla atomik görsel ve çok dosyalı katkı](../../21-agent-contribute/tickets/42-agent-create-files.md)

**Status:** done

## Acceptance criteria

- [x] Aynı connection kendi Active Raw Item'ında başlık, açıklama, Content, dosya, Tag, Source veya mevcut Membership'i güncel Revision ile düzeltir; ikinci Item oluşmaz.
- [x] İki aynı Revision isteğinden yalnız biri uygulanır; eski Revision anlaşılır biçimde reddedilir.
- [x] Owner'ın Content, Membership, metadata, inceleme veya durum değişikliği kalıcı kilitler; tekrar Raw/Active yapılsa ya da restore edilse de kilit açılmaz.
- [x] Başka bağlantı, kilitli kayıt, izinsiz alan/durum değişikliği ve revoke edilmiş bağlantı reddedilir.
- [x] Dosya hatasında önceki Revision ve tüm içerik korunur; eklenen içerik Origin'iyle görünür.
- [x] Yeni/değişen dosyalar private R2 üzerinden yayımlanır; R2 hatasında önceki nesneler korunur ve yerel fallback kullanılmaz.

## Implementation and verification

- `revise_item` başlık, açıklama, Content, dosya, Tag, Source ve Membership değişikliklerini aynı Item ve güncel Revision üzerinden yayımlar. PostgreSQL ve MCP SDK testlerinde yarışan iki yazmadan biri uygulandı. Eski Revision, bağlantı uyuşmazlığı, kalıcı kilit, geçersiz alan ve iptal edilen erişim ayrı sonuçlarla doğrulandı.
- Owner düzenlemesi, doğrudan Membership, Collection silmeyle kaldırılan Membership, Maturity, Validity ve Lifecycle işlemleri Agent yazmasını kalıcı kapattı. İnceleme geri alındığında veya Item Archive ya da Trash’ten döndüğünde kilit açılmadı.
- Dosya sözleşmesi, özgün baytları ve göreli yolu, başarısız hazırlama veya yayın sırasında mevcut Item’ın korunmasını ve yeni nesnelerin temizlenmesini sınadı. Tarayıcı testi yeni dosya bloğundaki bağlantı Origin’ini ve Owner’ın inceleme kilidini doğruladı.
- Codex CLI 0.177.3 ve Claude Code 2.1.346, izole ürün sunucusunda aynı Item’a hazırlanan dosyayı ekledi, eski Revision reddini aldı ve yeni Revision’ı tekrar okudu. İndirilen özgün baytlar yüklenen dosyayla eşleşti. Storage için bellek içi S3 uyumlu test servisi kullanıldı.
- `645c909` üzerinde izole PostgreSQL 18.7 ile `bun run verify` geçti. Playwright iki worker ve 60 saniyelik test süresiyle çalıştı. Dolu veritabanı migration’ı, Drizzle şema kontrolü ve Squawk geçti.
