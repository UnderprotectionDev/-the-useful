# 16: Item'lar arası türü belirli ilişki kurma

**Spec:** [Kayıtlar Arasında İlişki Kurma](../spec.md)

**What to build:** Kullanıcı farklı Space'lerdeki Item'ları türü belirli Relationship ile bağlayabilsin ve ayrıntıdan hedefi açabilsin.

**Blocked by:** [11B — Ortak Tiptap editörü ve New Item](../../05a-shared-editor/tickets/11b-shared-editor.md)

**Status:** done

## Acceptance criteria

- [x] Kullanıcı farklı Space'lerdeki Item'ları desteklenen ilişki türüyle bağlar.
- [x] Ayrıntıda ilişki türü ve hedef görünür; hedef açılır.
- [x] İlişki kaynağı ve hedefi kopyalamaz veya içeriğini değiştirmez.

## Implementation and verification

- Item Detail'deki Relationships bölümünden Add Relationship ile Active Item'lar başlık, Item type ve Collection yolu (üyeliksizse Inbox) üzerinden aranır; aynı etiketler Item ID ile ayırt edilir. Beş tür desteklenir ve iki uçta tür, yön ve aynı Item kimliğine açılan bağlantı gösterilir.
- Owner oRPC işlemi iki farklı, sahibine ait ve Trash'te olmayan uç doğrular. PostgreSQL Relationship satırı kaynak/hedef/tür anahtarıyla tekilleştirilir; mevcut Item içeriği, kaynakları, Membership'leri ve metadata'sı değiştirilmez. Query hedef listesini ilgili kayıt, üyelik ve Collection yazmalarından sonra yeniler.
- Playwright gerçek görsel referans ve sidebar Item'ını iki farklı Space'te bağladı; aynı adlı başka hedefi ayırt etti, iki yönlü gezinme, yeniden yükleme, özgün görsel baytları, klavye ve axe kontrolünü doğruladı. İzole PostgreSQL/oRPC testleri beş tür, yetki, geçersiz uçlar, tekrar istekler ve iki Item'ın korunmasını doğruladı.
- Integration branch üzerinde son `bun run verify` geçti (kod commit'i `1b33a8a`; Bun 1.4.5, izole PostgreSQL 16.15 ve bellek içi S3-compatible endpoint; 59 Bun test, 39 production ve 39 development Playwright test). Drizzle şema kontrolü ve Squawk migration lint geçti. PostgreSQL 18.7, gerçek Google OAuth ve R2 kullanılmadı. Standards ve Spec review bulguları kapatıldı.
