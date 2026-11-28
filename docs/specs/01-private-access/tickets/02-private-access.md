# 02: Özel Library oturumunu açma

**Spec:** [Özel Kütüphaneye Erişim](../spec.md)

**What to build:** Kütüphane sahibi farklı cihazlarda kişisel giriş yaparak aynı Library'yi açabilsin. İçerik, arama ve dosya erişimi geçerli owner oturumuyla korunsun.

**Blocked by:** None (can start immediately)

**Status:** in-progress

## Acceptance criteria

- [ ] İki cihazda aynı kullanıcı aynı Library'yi açar; geçersiz oturum içerik, arama ve dosya isteklerinde reddedilir.
- [x] Oturum kapatıldığında yeni yetkili istekler reddedilir.
- [x] İlk owner kaydı kontrollü yapılır; başka hesap Library içeriğine erişemez.


## Implementation and verification

- Better Auth / Google OAuth yapılandırması, ilk doğrulanmış owner e-postası (veya önceden belirlenmiş Google subject), kalıcı Google subject ve owner ID ile kontrollü erişim, PostgreSQL migration'ları, ortak owner RPC ve web route sınırı, private dosya indirme yolu uygulandı.
- Bun 1.4.5 ve izole PostgreSQL 16.15 ile `bun run verify` geçti: 7 Bun testi, 9 production ve 9 development Playwright testi.
- İki bağımsız test oturumu aynı Library kimliğini açtı, dosyanın özgün baytları doğrulandı; başka hesap ve oturumsuz istekler reddedildi. Çıkış yapılan oturum erişimini kaybederken diğer oturum çalışmaya devam etti.
- Google Personal Mode ile gerçek OAuth callback ve kontrollü ilk owner kaydı Neon PostgreSQL 18.7 üzerinde doğrulandı. Başka Google hesabı Google tarafından reddedildi; doğru hesap Library ekranını açtı ve kalıcı Google subject kaydı doğrulandı. İlk kriterin Item/arama uçları sonraki ticket’larda doğrulanacak.
- Item içeriği ve arama davranışları ilgili sonraki ticket'ların kapsamındadır; bu ticket ortak owner yetkilendirmesini sağlar. Bu uçlar geldiğinde aynı denetimle uçtan uca doğrulanmalıdır.
