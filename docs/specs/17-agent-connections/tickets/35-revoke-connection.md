# 35: Agent connection iptali

**Spec:** [Ajan Bağlantılarını Yönetme](../spec.md)

**What to build:** Kullanıcı bir Agent connection'ı iptal edebilsin. O bağlantı yeni yetkili isteklerde erişim kaybetsin ve diğer bağlantılar çalışmaya devam etsin.

**Blocked by:** [34 — Agent connection oluşturma ve izin yönetimi](../../17-agent-connections/tickets/34-connections.md)

**Status:** done

## Acceptance criteria

- [x] İptal sonrası bağlantının yeni yetki gerektiren istekleri reddedilir; diğer bağlantılar etkilenmez.
- [x] Arama, yazma ve daha önce alınmış dosya adreslerinin iptal sonrası erişimi ilgili MCP/medya ticket'larında da doğrulanır.

## Implementation and verification

- Owner Agent connections listesinde Revoke ve Manage permissions içinde Revoke connection, seçili bağlantı için ayrı onay açar. Başarılı iptal listeyi yeniler; başarısız istek onayı açık bırakır ve tekrar denenebilir.
- Owner/origin kontrollü oRPC işlemi Better Auth server API ile yalnız seçili key'i devre dışı bırakır; bağlantı kimliği gelecekteki Origin başvuruları için korunur. Mevcut ortak `getAgentAccess` sınırı her yeni MCP isteğinde güncel DB doğrulaması yapar ve iptal edilmiş credential'ı reddeder; SDK bağlantısının açık kalması erişim sağlamaz.
- [Ticket 35 doğrulama kanıtı](../verification/revoke-connection.md): gerçek izole PostgreSQL, MCP SDK test tool'ları ve owner Playwright akışı. İlk kriter doğrulandı. İkinci kriter, [36–37 keşif/arama](../../18-agent-discovery/spec.md), [38–39 Item/dosya okuma](../../19-agent-read/spec.md), [40 alt Collection](../../20-agent-subcollection/spec.md) ve [41–42 katkı](../../21-agent-contribute/spec.md) ticket'larındaki gerçek işlemlerle doğrulandı: entegrasyon testi arama, yazma ve dosya adreslerini iptalden sonra reddeder, `agent-search.spec.ts` iptalden sonra aramanın reddini uçtan uca sınar.
