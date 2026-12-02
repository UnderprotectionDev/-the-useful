# 17: Mevcut Item'dan ayrı kayıt türetme

**Spec:** [Kayıtlar Arasında İlişki Kurma](../spec.md)

**What to build:** Kullanıcı kaynak Item'dan ayrı kimlikli yeni bir kayıt türetebilsin ve kaynakla ilişkisini koruyabilsin.

**Blocked by:** [16 — Item'lar arası türü belirli ilişki kurma](../../08-relate/tickets/16-relationships.md)

**Status:** done

## Acceptance criteria

- [x] Bir Reference'tan yeni Recipe ayrı kimlikle oluşturulur.
- [x] İki kayıt derived from ilişkisiyle bulunabilir; kaynak kayıt değişmez.

## Implementation and verification

- Relationships bölümündeki Derive Item, kaynak Item'ı ve derived from türünü gösteren ortak Capture editörünü açar. Recipe varsayılan Item type; yeni Content ve Destination seçilebilir. Create Item yeni kimlikli kaydı açar; kaynak değişmez.
- Mevcut Capture transaction'ında yeni Item, Membership'ler, Source, dosya referansları ve derived from Relationship birlikte yayımlanır. Kaynak geçersiz veya erişilemezse transaction geri alınır ve hazırlanan dosyalar temizlenir.
- Playwright URL referansından ayrı Recipe'ye geçişi, iptal ve yeniden açmayı, hedef Membership'i, iki yönlü bağlantıyı, kaynağın URL ve kimliğinin korunmasını, klavye ve axe kontrolünü doğruladı. İzole PostgreSQL/oRPC testleri ayrı kimlik, kaynak bütünlüğü, atomiklik ve başarısız dosyalı türetmede temizliği doğruladı.
- Integration branch üzerinde son `bun run verify` geçti (kod commit'i `1b33a8a`; Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint; 59 Bun test, 39 production ve 39 development Playwright test). Drizzle şema kontrolü ve Squawk migration lint geçti. PostgreSQL 18.7, gerçek Google OAuth ve R2 kullanılmadı. Standards ve Spec review bulguları kapatıldı.
