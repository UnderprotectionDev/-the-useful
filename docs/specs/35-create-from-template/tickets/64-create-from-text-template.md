# 64: Metin şablonundan Item oluşturma

**Spec:** [Şablondan Yeni Item Oluşturma](../spec.md)

**What to build:** Kullanıcı yalnız metinsel Content taşıyan şablonu doldurup, biçimi korunan taslağı düzenleyerek ayrı bir Item olarak kaydedebilsin.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Item sayfasındaki Create Item, sayfada verilen yanıtlarla dolu taslağı açar; zorunlu bir yanıt eksikse kapalıdır. Karma Content'te bu ticket kapsamında gösterilmez.
- [ ] Başlık, liste, tablo, alıntı, bağlantı ve satır içi biçim korunur. Biçimin böldüğü değişken tek değer alır. Kaçışlı belirteç ve girilen Markdown düz metin kalır.
- [ ] Taslakta başlık, Content, Item type ve Destination düzenlenir. Item type Note, Destination boş başlar; Derive Item'ın varsayılanı değişmez.
- [ ] Kayıt; Item, Membership ve şablona `derived from` ilişkisini birlikte oluşturur. Spec'te kopyalanmayacağı yazılan hiçbir özellik gelmez.
- [ ] 20'den fazla üst düzey bloklu şablon kaydedilir; olağan Capture sınırı değişmez.
- [ ] Şablonun Content'i ve Revision'ı değişmez. Taslak açıkken şablon düzenlenirse kullanıcının gördüğü taslak kaydedilir.
- [ ] Gönderimin tekrarı ikinci Item açmaz. Şablon Trashed ise veya kayıt başarısızsa hiçbir şey oluşmaz, taslak korunur ve hata görünür.
- [ ] Copy ve Command Palette davranışı aynı kalır; akış klavye ve axe kontrolünden geçer.
- [ ] PRD §6.8, FR-34 ve TECH-STACK yeni davranışı anlatır.
