# 01 — Özel Library erişimi: Uygulama raporu

**Durum:** Kısmi — uygulama çalışıyor; ilk kabul kriterinin tamamı henüz doğrulanmadı.

**Spec:** [Özel Kütüphaneye Erişim](spec.md) · **Ticket:** [02](tickets/02-private-access.md) · **Integration branch:** `feat/private-access` · **Kod referansı:** `f2ea732`

## Özet

The Useful Parts, sahibinin farklı cihazlarda aynı özel Library'ye erişebilmesini hedefliyor. Bu faz, herkese açık üyelik oluşturmadan Google ile oturum açmayı, tek owner kimliğini ve gelecekteki Library özelliklerinin ortak erişim sınırını teslim etti. Google OAuth gerçek ortamda çalıştı ve ilk owner Neon'a kaydedildi.

## Gereksinim ve doğrulama matrisi

| Ticket 02 gereksinimi | Durum | Nasıl uygulandı? | Doğrulama ve kanıt |
| --- | --- | --- | --- |
| Google ile giriş | ✅ Doğrulandı | Better Auth Google OAuth, hesap seçimi ve callback | Zen Browser'da gerçek Google girişi sonrası Library açıldı. |
| Kontrollü ilk owner kaydı | ✅ Doğrulandı | İlk giriş doğrulanmış owner e-postasıyla sınırlandırılır; kalıcı Google subject ve owner ID bağlanır. | Gerçek Neon veritabanında tek owner Google hesabı kaydı doğrulandı. |
| Başka hesabın erişememesi | ✅ Doğrulandı | Google Personal Mode ve sunucu tarafında owner kimliği kontrolü | Başka Google hesabıyla Google 403 reddi; izole veritabanı testinde owner dışındaki oturum için RPC reddi. |
| Kalıcı Library kimliği | ✅ Doğrulandı | Owner ID aynı Library kimliğini temsil eder; oturum başına yeni Library oluşturulmaz. | İki bağımsız test oturumu aynı kimliği döndürdü. |
| İki fiziksel cihazdan gerçek erişim | 🟡 Uygulandı, doğrulanmadı | Aynı OAuth kimliği ve ortak PostgreSQL veritabanı | İki fiziksel cihazla manuel test yapılmadı; iki bağımsız oturum testi geçti. |
| Oturumsuz veya geçersiz oturumlu erişim | ✅ Doğrulandı | Ortak owner denetimi, korumalı route ve oRPC procedure | Playwright yönlendirme/ekran testleri ve Bun RPC testi. |
| Oturum kapatma | ✅ Doğrulandı | Better Auth oturumu kapatır; sonraki isteklerde veritabanındaki oturum kontrol edilir. | İzole DB testinde kapatılan oturum reddedildi, ikinci oturum erişimini korudu. |
| Özel dosya indirme | ✅ Doğrulandı | Owner denetimi, asset metadata sahipliği, özel depolama ve özgün dosya baytları | DB integration testinde özgün baytlar doğrulandı; oturumsuz/diğer hesap ve çıkış sonrası dosya erişimi reddedildi. |
| Item içeriği ve arama erişimi | ⏳ Sonraki ticket | Ortak owner sınırı mevcut; Item ve search prosedürleri henüz mevcut değil. | Ticket 08–11 ve 30–31 geldiğinde uçtan uca denetim yapılacak. |

## Nasıl çalışır?

```mermaid
flowchart TD
    Start[Library URL] --> Check{Geçerli owner oturumu}
    Check -->|Evet| Library[Library]
    Check -->|Hayır| Login[Sign in with Google]
    Login --> Google[Google hesap seçimi]
    Google --> Verified{İzinli ve doğrulanmış kimlik}
    Verified -->|Hayır| Denied[Access denied]
    Verified -->|Evet| First{İlk giriş mi?}
    First -->|Evet| Persist[Owner ve Google kimliğini Neon'a kaydet]
    First -->|Hayır| Session[Oturum oluştur]
    Persist --> Session
    Session --> Library
    Library -->|Sign out| Login
```

İlk girişte doğrulanmış Google e-postasıyla izinli hesap belirlenir (isteğe bağlı olarak önceden sabit subject de kullanılabilir). Sonraki girişlerde kalıcı Google kimliği karşılaştırılır; e-posta tek başına yetki vermez. Better Auth oturumunu PostgreSQL'de saklar. Her yeni özel RPC isteğinde ve dosya indirmede oturum ve owner kontrol edilir.

Hesap seçimi açıkça gösterilir; Google Personal Mode istemcisini oluşturan hesapla giriş yapılır. Oturum yoksa giriş ekranına yönlendirilir; oturum dolması ve erişim reddi ayrı durumlar olarak gösterilir.

Library şu an boş bir başlangıç ekranıdır. Koleksiyon, Item oluşturma ve arama bu fazın ürün işlevleri değildir.

## Teknik değişiklikler

| Alan | Uygulama |
| --- | --- |
| Google OAuth / owner kaydı | [auth.server.ts](../../../src/lib/auth/auth.server.ts) — Google sağlayıcısı, kontrollü ilk kayıt, kalıcı account binding, tek owner ID. |
| Oturum ve yetkilendirme | [owner.server.ts](../../../src/server/access/owner.server.ts), [owner-procedure.server.ts](../../../src/server/access/owner-procedure.server.ts) — server-side session kontrolü, owner bağlamı, UNAUTHORIZED/FORBIDDEN sonuçları. |
| Web UI | [login.tsx](../../../src/routes/login.tsx), [_owner route](../../../src/routes/_owner/route.tsx), [SignInView](../../../src/features/auth/ui/views/sign-in-view.tsx), [LibraryView](../../../src/features/library/ui/views/library-view.tsx) — giriş, hata durumları, korumalı başlangıç ve çıkış. |
| API | [RPC router](../../../src/server/orpc/router.server.ts), [auth endpoint](../../../src/routes/api/auth.$.ts) — Library açma RPC'si ve Better Auth HTTP uçları. |
| Private dosyalar | [asset endpoint](../../../src/routes/api/assets.$assetId.ts), [download service](../../../src/features/assets/server/download.server.ts), [local storage](../../../src/server/storage/local-storage.server.ts) — owner'a ait metadata üzerinden korumalı byte erişimi, no-store yanıt. |
| Kalıcı veri | [Auth şeması](../../../src/db/schema/auth.ts), [Asset şeması](../../../src/db/schema/assets.ts), [migration'lar](../../../drizzle/) — auth ve asset tabloları, Google account başına tek owner/provider bağı. |
| Yapılandırma | [README](../../../README.md#private-sign-in), [.env.example](../../../.env.example), [migration komutu](../../../scripts/migrate.ts) — pooled uygulama bağlantısı, direct migration bağlantısı, yerel özel storage, ortak geliştirme ortamı. |

Neon PostgreSQL 18.7 bağlantısı ve şeması gerçek ortamda hazırlandı. Aynı makinede yeni T3 worktree'leri Git dışında tutulan ortak ortam yapılandırmasına bağlanacak şekilde ayarlandı.

## Doğrulama

| Kontrol | Sonuç |
| --- | --- |
| `bun run verify` (Bun 1.4.5, izole PostgreSQL 16.15, ilk kayıt geliştirmesi) | 7 Bun testi, 9 production Playwright ve 9 development Playwright geçti; lint, typecheck, Knip, build geçti. |
| Son hesap seçimi değişikliğinden sonra lint, typecheck, Knip | Geçti. |
| Rapor hazırlanırken tekrar `bun run verify` (Bun 1.4.5, yerel geliştirme ortamı) | 6 Bun testi, 9 production ve 9 development Playwright geçti; izole DB oturum testi ayrı test veritabanı etkin olmadığı için atlandı. Önceki izole DB koşusunda geçmişti. |
| Gerçek Neon bağlantısı ve migration | PostgreSQL 18.7 pooled/direct bağlantıları ve uygulanan migration'lar doğrulandı. |
| Gerçek OAuth | Zen Browser'da yanlış hesabın reddi, doğru hesabın Library'yi açması ve owner hesabının kalıcı kaydı gözlemlendi. |

İlgili testler: [private-access database integration](../../../tests/integration/private-access.database.test.ts), [RPC integration](../../../tests/integration/rpc.test.ts), [private-access Playwright](../../../tests/e2e/private-access.spec.ts), [foundation erişilebilirlik ve SSR testleri](../../../tests/e2e/foundation.spec.ts).

## Açık kalanlar ve sonraki faz

- **Ticket 02, kriter 1:** İki fiziksel cihazla gerçek giriş ve Item/arama davranışlarının uçtan uca owner kontrolü henüz doğrulanmadı. İkinci cihaz testi ve ilgili ürün prosedürlerinin testleri tamamlandığında işaretlenebilir.
- **Kapsam dışında:** Herkese açık kayıt, paylaşım, ekip üyeliği; üretim dağıtımının son yapılandırması.
- **Sonraki faz:** [Space ve Collection ağacı](../02-organize/spec.md). Yeni özel web prosedürlerinde ve dosya erişimlerinde ortak owner yetkilendirmesi kullanılacak.
