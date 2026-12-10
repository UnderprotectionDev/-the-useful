# 27: Teknik değişiklikte yeniden doğrulama gereksinimi

**Spec:** [Teknik Geçerliliği ve Doğrulamayı İzleme](../spec.md)

**What to build:** Teknik içerik değiştiğinde kullanıcı önceki doğrulama dayanağını geçmişte görebilsin ve kayıt yeniden doğrulanmayı beklesin. Anlamı koruyan değişiklikler doğrulamayı korusun.

**Blocked by:** [14 — Seçili Membership'i kaldırma](../../07-membership/tickets/14-remove-membership.md), [26 — Teknik Validity ve doğrulama dayanağı belirleme](../../12-state/tickets/26-validity.md)

**Status:** done

## Acceptance criteria

- [x] Başlık, Tag, Membership ve anlamı koruyan yazım değişikliği doğrulamayı korur.
- [x] Kod, yaklaşım veya uyumluluk değiştiğinde Needs reverification olur ve eski doğrulama geçmişte görünür.
- [x] Kullanıcı yalnız yazım düzeltmesi için mevcut doğrulamayı koruyabilir.

## Implementation and verification

- Owner `items.update` teknik içerik, Source ve Compatibility değişikliklerinde aynı Revision kontrollü transaction içinde Verified durumunu Needs reverification yapar ve dayanağı geçmişe taşır. Başlık, Tag, Membership, Rule Scope ve açıkça işaretlenen anlam koruyucu yazım düzeltmeleri dayanağı korur; kod ve dosya değişiklikleri bu istisnayı kullanamaz.
- Gerçek PostgreSQL/oRPC testleri başlık, Tag, Membership ekleme/kaldırma, Rule Scope temizliği, anlam koruyan ve teknik metin düzenlemeleri, kod, Compatibility ve dosya değişikliğiyle invalidation'ı ve eski Revision çakışmasını doğruladı. Playwright autosave yazım düzeltmesi, Compatibility ve source-file düzenlemesinde güncel/eski dayanakların ayrımını doğruladı.
- Teslim kodu `2b26ac8` üzerinde macOS ARM64, Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint ile `bun run verify` çalıştırıldı. Lint, format, typecheck, Knip, 89 Bun testi, production build, gzip budget (867545 / 872448 byte) ve 57 production Playwright testi geçti. Varsayılan 5 worker ile development Collection guidance ve mixed capture senaryoları süre aşımına uğradı; Validity senaryoları geçti. Aynı kodda temiz test veritabanıyla `bun run test:e2e:dev --workers=2 --timeout=90000` koşusunda 57 testin tamamı, Storybook build, 139 interaction ve 37 browser regression testi geçti. Drizzle migration consistency ve Squawk geçti. Standards (3 sapma, 1 olası kod kokusu) ve Spec (2 bulgu) incelemelerindeki bulgular teslim kodunda giderildi. PostgreSQL 18.7 CI, gerçek Google OAuth ve R2 kullanılmadı.
