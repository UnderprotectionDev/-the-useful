# 25: Raw ve Reviewed inceleme durumunu yönetme

**Spec:** [Kayıt İncelemesini İşaretleme](../spec.md)

**What to build:** Kullanıcı Raw Item'ı Reviewed yapabilsin ve gerektiğinde diğer durum eksenlerini etkilemeden Raw'a döndürebilsin.

**Blocked by:** [11B — Ortak Tiptap editörü ve New Item](../../05a-shared-editor/tickets/11b-shared-editor.md)

**Status:** done

## Acceptance criteria

- [x] Yeni Item Raw başlar; kullanıcı Reviewed ve yeniden Raw yapabilir.
- [x] Her iki geçişte Lifecycle ve Validity değişmez.
- [x] İnceleme işareti görünür ve kalıcı saklanır.


## Implementation and verification

- Item Detail'da Maturity kartı Raw ve Reviewed değerlerini gösterir; `Mark as reviewed` ve `Mark as raw` eylemleri mevcut owner oRPC `items.update` işlemini kullanır. Revision kontrollü Drizzle transaction yalnız hedeflenen alanı, revizyonu ve güncelleme zamanını değiştirir. Mevcut PostgreSQL enum ve Raw varsayılanı yeniden kullanılır; migration gerekmez. Agent düzenleme izninin kalıcı kapanması sonraki faza aittir.
- Gerçek PostgreSQL/oRPC testleri Raw başlangıcını, Archived + Verified Item'ın iki yönlü geçişini, diğer alanların korunmasını ve eski Revision, owner dışı ve Trashed yazma isteklerinin reddini doğruladı. Production ve development Playwright klavye akışını, reload kalıcılığını, axe erişilebilirliğini ve eşzamanlı düzenleme çakışmasını doğruladı.
- Kod commit'i `1ce2eca` üzerinde yerel macOS ARM64, Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint ile `bun run verify` çalıştırıldı. Lint, format, typecheck, Knip, 85 Bun testi, production build, gzip budget (863226 / 872448 byte) ve 55 production Playwright testi geçti. Varsayılan 5 worker ile development Collection guidance senaryosu iki koşuda süre aşımına uğradı (Maturity testleri geçti); değişiklik yapmadan temiz test veritabanı ile `bun run test:e2e:dev --workers=2 --timeout=90000` koşusunda 55 testin tamamı geçti. Storybook build, 139 interaction ve 37 browser regression testi ayrı koşuda geçti. Standards ve Spec incelemelerinde bulgu yok. PostgreSQL 18.7 CI ortamı, gerçek Google OAuth ve R2 kullanılmadı.
