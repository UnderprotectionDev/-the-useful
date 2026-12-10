# 28: Güncel kaydı yeniden doğrulama

**Spec:** [Teknik Geçerliliği ve Doğrulamayı İzleme](../spec.md)

**What to build:** Kullanıcı güncel teknik içerik için yeni doğrulama dayanağı girip kaydı Verified yapabilsin ve eski dayanakları ayırt edebilsin.

**Blocked by:** [20 — Arşivden aktife dönme](../../09-manage/tickets/20-unarchive-item.md), [27 — Teknik değişiklikte yeniden doğrulama gereksinimi](../../12-state/tickets/27-invalidate-verification.md)

**Status:** done

## Acceptance criteria

- [x] Yeni kapsam, tarih ve not girilerek güncel Item Verified yapılır.
- [x] Güncel ve önceki doğrulama dayanakları ayırt edilir.
- [x] Arşivleme ve yeniden etkinleştirme diğer eksenleri değiştirmez; bu regresyon Lifecycle akışı ile doğrulanır.

## Implementation and verification

- Verify ve Reverify eylemleri mevcut doğrulama formundan, güncel Revision için yeni dayanağı kaydeder. Eski dayanak tarih ve Origin ile Verification history altında, güncel dayanak Current verification altında görünür.
- Gerçek PostgreSQL/oRPC testi eski Revision ile yeniden doğrulamayı reddetti, yeni kapsam/tarih/notu kaydetti ve Archive/Unarchive sırasında hem güncel hem geçmiş bilgilerin, Validity ve Maturity'nin korunmasını doğruladı. Playwright yeniden doğrulamanın boş form açtığını, yeni ve eski bilgileri ayırdığını, reload, Archive ve Unarchive sonrası iki ekseni koruduğunu ve axe erişilebilirliğini sınadı.
- Teslim kodu `2b26ac8` üzerinde macOS ARM64, Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint ile `bun run verify` çalıştırıldı. Lint, format, typecheck, Knip, 89 Bun testi, production build, gzip budget (867545 / 872448 byte) ve 57 production Playwright testi geçti. Varsayılan 5 worker ile development Collection guidance ve mixed capture senaryoları süre aşımına uğradı; Validity senaryoları geçti. Aynı kodda temiz test veritabanıyla `bun run test:e2e:dev --workers=2 --timeout=90000` koşusunda 57 testin tamamı, Storybook build, 139 interaction ve 37 browser regression testi geçti. Drizzle migration consistency ve Squawk geçti. Standards (3 sapma, 1 olası kod kokusu) ve Spec (2 bulgu) incelemelerindeki bulgular teslim kodunda giderildi. PostgreSQL 18.7 CI, gerçek Google OAuth ve R2 kullanılmadı.
