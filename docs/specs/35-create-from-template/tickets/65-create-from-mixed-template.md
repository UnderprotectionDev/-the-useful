# 65: Kod, bağlantı ve dosya içeren şablondan Item oluşturma

**Spec:** [Şablondan Yeni Item Oluşturma](../spec.md)

**What to build:** Kullanıcı kod, bağımsız bağlantı, görsel veya dosya da içeren şablondan, bu bloklar korunmuş bir Item oluşturabilsin.

**Blocked by:** [64 — Metin şablonundan Item oluşturma](64-create-from-text-template.md)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Create Item, belgedeki değişkenleri ada göre bir kez sorar; değer bütün metinsel bloklarda uygulanır. Copy hedef başına çalışmaya devam eder.
- [ ] Kod, bağlantı, görsel ve dosya blokları sırası, adı, göreli yolu ve alternatif metniyle taşınır. Kod içindeki değişkenin doldurulmayacağı söylenir.
- [ ] Şablondan gelen bağlantı Source oluşturmaz ve tekrar uyarısı çıkarmaz; kullanıcının eklediği yeni bağlantı mevcut kurala uyar.
- [ ] Yeni Item aynı özgün baytları açar ve indirir; dosya yeniden yüklenmez.
- [ ] Kaynak şablona ait olmayan dosya kimliği reddedilir ve hiçbir kayıt oluşmaz.
- [ ] Şablon veya yeni Item ayrı ayrı kalıcı silindiğinde diğerinin dosyası kalır; ikisi de silinince dosya temizliğe girer.
- [ ] Taslak açıkken şablondan çıkarılan dosya yine kaydedilir. Kullanıcının taslakta eklediği yeni dosyalar mevcut yükleme sınırlarına uyar.
- [ ] Region comment'lar kopyalanmaz.
