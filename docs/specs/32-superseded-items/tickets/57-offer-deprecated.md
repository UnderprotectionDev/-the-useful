# 57: Yerine yenisi geçen Item'ı Deprecated yapmayı önerme

**Spec:** [Yerine Yenisi Geçen Item'ı Gösterme](../spec.md)

**What to build:** Kullanıcı `supersedes` ilişkisini kurduktan sonra veya Superseded kartından, etkisini görerek eski Item'ı Deprecated yapabilsin ya da olduğu gibi bırakabilsin.

**Blocked by:** [56 — Item sayfasında Superseded uyarısı](56-superseded-notice.md)

**Status:** done

## Acceptance criteria

- [x] Kullanıcı `supersedes` kaydedince, eski Item Deprecated veya Trashed değilse öneri açılır. Hem yeni hem eski Item'ın sayfasından kurulan ilişkide doğru Item'ı adıyla belirtir.
- [x] Keep as is hiçbir durumu değiştirmez; aynı eylem Superseded kartında kalır. Kart, ajanın kurduğu ilişkide de eylemi sunar.
- [x] Item zaten Deprecated veya Trashed ise eylem gösterilmez.
- [x] Onay metni varsayılan aramadan çıkışı, Verified Item'da doğrulamanın geçmişe taşınıp kendiliğinden dönmeyeceğini ve gerekiyorsa ajan düzeltmesinin kapanacağını söyler.
- [x] Onaydan sonra yalnız Validity ve ona bağlı mevcut kurallar değişir.
- [x] Revision değiştiyse güncel durum yüklenir ve yeniden onay istenir. Bu adım başarısız olursa ilişki kalır, hata görünür ve yeniden denenebilir.
- [x] Diyalog klavyeyle kullanılır, kapanınca odak başlatıldığı yere döner.
