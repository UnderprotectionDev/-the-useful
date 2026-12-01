# 11A: Sürümlü ortak Content ve salt okunur sunum

**Spec:** [Ortak Blok Tabanlı İçerik Editörü ve Sunumu](../spec.md)

**What to build:** Mevcut ve yeni Item'lar aynı sürümlü Tiptap Content sözleşmesiyle saklanıp gerçek Item Detail route'unda salt okunur sunulsun. Mevcut capture davranışları ve bilgiler bozulmadan sonraki ortak editör bu modeli kullanabilsin.

**Blocked by:** [11 — Karma Item ayrıntısı ve içerik alma](../../05-detail/tickets/11-item-detail.md)

**Status:** ready-for-agent

## Acceptance criteria

- [x] Mevcut düz Content formatındaki metin, kod (özgün whitespace/satır sonları, language, filename, usage), URL, görsel ve dosya sırası kayıpsız dönüştürülür; aynı Item URL'si, Source, Notes, Origin, Membership, durumlar, zamanlar, asset kimlikleri/adları/yolları ve gerçek byte'lar korunur.
- [x] Sürümlü Tiptap JSON ve ortak node/mark şeması strict Zod ve ProseMirror ile doğrulanır. Geçersiz doküman, izinli olmayan ya da kalıcı olmayan asset referansı atomik reddedilir. Kanonik içerik tek kaynaktan okunur; dönüşüm kısmi kalmaz.
- [x] Mevcut Capture RPC/UI, yeni kanonik modele yazabilmeye devam eder (11B UI geçişinden önce de çalışır); mevcut hızlı/karma capture, duplicate kontrolü, metadata ve R2-only kuralları korunur.
- [x] Salt okunur Tiptap Static Renderer gerçek Item Detail'de rich text ve özel Content node'larını doğru sırayla gösterir; Shiki kod renklendirme/özgün Copy, bağlantı, owner korumalı gerçek görsel inceleme ve dosya Download davranışları korunur. Düzenleme runtime'ı yüklenmez.
- [x] Ortak serialization düz metin/kod, rich text (sınırlı Markdown) ve asset referanslarının sonraki editör/arama/MCP/export tarafından kullanılabilmesini sağlar; ham HTML/kod çalıştırılmaz.
- [x] Migration fixture'ı, geçersiz doküman, mevcut capture/detail route'ları, yetkisiz erişim ve özgün byte'lar doğrulanır; migration tutarlılığı ve `bun run verify` geçer.

## Review correction evidence

- 0007 migration, eski URL değerlerini SQL prefix kontrolü yerine `bun run db:migrate` üzerinden kanonik Zod/WHATWG URL doğrulamasıyla kontrol eder; reserved session'daki doğrulanmış değerler migration lock altında yeniden karşılaştırılır. Geçersiz eski URL fixture'ı migration'ı durdurdu, eski tablonun altı kaydı korundu; geçerli migration, aynı Item kimliği ve byte/metadata kontrolleri geçti. Boş DB'de ilk migration ve idempotent ikinci çağrı da geçti.
- `items/content/markdown.ts` sınırlı Markdown için Tiptap Static Renderer kullanır; custom fence, literal text, list/task ve asset/URL mapping regresyonları `content.test.ts` ile doğrulandı. Plain text ve asset serialization ayrı modülde kalır.
- Son review doğrulaması: Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3 fixture ile `bun run verify` (31 Bun testi, production/development 29/29 Chromium), `bun run db:check` ve 0007 Squawk migration lint geçti. PostgreSQL 18.7, gerçek R2 ve Google OAuth doğrulanmadı.
