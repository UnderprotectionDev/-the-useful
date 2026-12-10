# 26: Teknik Validity ve doğrulama dayanağı belirleme

**Spec:** [Teknik Geçerliliği ve Doğrulamayı İzleme](../spec.md)

**What to build:** Kullanıcı teknik Validity durumunu, doğrulama kapsamı ve koşullarıyla belirleyip Item ayrıntısında inceleyebilsin.

**Blocked by:** [18 — Item içeriği ve özelliklerini düzenleme](../../09-manage/tickets/18-edit-item.md)

**Status:** done

## Acceptance criteria

- [x] Kullanıcı Unspecified, Verified, Needs reverification, Deprecated değerlerini ayırt edebilir.
- [x] Kapsam, sürüm, koşullar, doğrulama tarihi ve not ayrıntıda saklanır ve görünür.
- [x] Lifecycle ve Maturity bağımsız kalır.

## Implementation and verification

- Item Detail'daki Validity kartı dört değeri ve güncel doğrulama dayanağının kapsam, version, conditions, date, notes ve Origin alanlarını gösterir; owner `items.setValidity` oRPC procedure'ı Revision kontrolüyle PostgreSQL transaction'ında yazar. Migration 0012 mevcut Item'ları değiştirmeden `item_verification` tablosunu ve tek güncel dayanak index'ini ekler.
- PostgreSQL/oRPC testi geçersiz tarih, eski Revision, owner dışı ve Trashed yazma isteğinin reddini; Archived + Reviewed Item üzerinde Validity'nin bağımsızlığını doğruladı. Playwright dört durumun seçimini, doğrulama alanlarının kalıcılığını, değişmeden Save yapılamamasını, klavye ve axe erişilebilirliğini sınadı.
- Teslim kodu `2b26ac8` üzerinde macOS ARM64, Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint ile `bun run verify` çalıştırıldı. Lint, format, typecheck, Knip, 89 Bun testi, production build, gzip budget (867545 / 872448 byte) ve 57 production Playwright testi geçti. Varsayılan 5 worker ile development Collection guidance ve mixed capture senaryoları süre aşımına uğradı; Validity senaryoları geçti. Aynı kodda temiz test veritabanıyla `bun run test:e2e:dev --workers=2 --timeout=90000` koşusunda 57 testin tamamı, Storybook build, 139 interaction ve 37 browser regression testi geçti. Drizzle migration consistency ve Squawk geçti. Standards (3 sapma, 1 olası kod kokusu) ve Spec (2 bulgu) incelemelerindeki bulgular teslim kodunda giderildi. PostgreSQL 18.7 CI, gerçek Google OAuth ve R2 kullanılmadı.
