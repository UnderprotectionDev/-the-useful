# 29: Collection galeri, liste ve varsayılan görünüm

**Spec:** [Koleksiyonları Galeri ve Listeyle İnceleme](../spec.md)

**What to build:** Kullanıcı Collection'ın doğrudan Active Item'larını ve alt Collection'larını galeri veya listeyle inceleyebilsin. Varsayılan görünüm ile Deprecated işaretleri korunsun.

**Blocked by:** [21 — Item'ı Trash'e taşıma](../../09-manage/tickets/21-trash-item.md), [26 — Teknik Validity ve doğrulama dayanağı belirleme](../../12-state/tickets/26-validity.md)

**Status:** done

## Acceptance criteria

- [x] Karma Collection açıldığında alt Collection'lar ve doğrudan Active Item'lar görünür.
- [x] Galeri ve liste aynı Item kimliklerini gösterir; galeri görsel, liste tür, başlık ve açıklamayı öne çıkarır.
- [x] Deprecated Active Item işaretlenir; Archived/Trashed normal listede görünmez.
- [x] Varsayılan görünüm kaydedilir, sonraki açılışta uygulanır; büyüyen koleksiyonda gezinme kullanılabilir kalır.

## Implementation and verification

- Collection'ın doğrudan Active Item'ları ve alt Collection'ları açılışta gösterilir. Gallery ve List aynı 24'lük sayfalı Item sorgusunu kullanır; Deprecated etiketi iki görünümde de yer alır. 0013 migration Collection'a List başlangıç değerli default view ve Membership sorgusuna index ekler. Varsayılan görünüm owner oRPC ile Collection'a kaydedilir, ilgili Query sayfalarında güncellenir. Gallery private asset endpoint'inden türetilen WebP thumbnail'ı kullanır; özgün dosya değişmez.
- İzole PostgreSQL/oRPC testleri doğrudan üyelik, Lifecycle ve Validity kapsamı, sayfa sınırı, Collection'a özel kalıcılık ve yetkisiz istekleri; asset endpoint testi thumbnail boyutunu, özgün baytları ve erişim sınırlarını doğruladı. Gerçek route Playwright testi iki görünümde aynı kimlikleri, görünüm tercihini, sayfalamayı, başarısız sayfa yüklemesinden Retry ile dönüşü, önbellek tutarlılığını, klavye, dar ekran ve axe kontrollerini doğruladı.
- Teslim kodu `8c3e94d` üzerinde macOS ARM64, Bun 1.4.5, Node 24.23.0, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint ile `bun run verify` geçti: lint/format, typecheck, Knip, 93 Bun testi, production build, gzip budget (868635 / 872448 byte), 58 production ve 58 development Playwright testi, Storybook build, 139 interaction ve 37 browser regression testi. Drizzle migration drift, Squawk, actionlint ve offline zizmor da geçti. İlk implementasyon koşusundaki development autosave zaman aşımı entegrasyon dalındaki tam koşuda tekrarlanmadı. Standards (1 sapma, 2 olası kod kokusu) ve Spec (2 bulgu) incelemelerinin bulguları giderildi. PostgreSQL 18.7 CI, gerçek Google OAuth ve R2 kullanılmadı.
