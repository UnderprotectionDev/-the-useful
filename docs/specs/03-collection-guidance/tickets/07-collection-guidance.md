# 07: Collection amacı, açıklaması ve notu

**Spec:** [Koleksiyon Bilgilerini ve Rehberliğini Yönetme](../spec.md)

**What to build:** Kullanıcı Collection amacını, açıklamasını ve notunu kaydedebilsin, açılışta görebilsin ve güncelleyebilsin.

**Blocked by:** [04 — İç içe Collection oluşturma](../../02-organize/tickets/04-subcollections.md)

**Status:** done

## Acceptance criteria

- [x] Breadcrumb Collection için amaç, açıklama ve not kaydedilir.
- [x] Koleksiyon yeniden açıldığında bilgiler görünür ve düzenlenebilir.
- [x] Item notları ve tutumları bu değişiklikten etkilenmez.

## Implementation and verification

- Collection kimliğine bağlı Purpose, Description ve Notes, owner korumalı oRPC okuma/yazma sözleşmesi ve PostgreSQL migration'ı ile uygulandı. TanStack Form/Pacer/Query ile sıralı autosave, açık Save ve revision çakışması yönetimi sağlandı.
- Bun 1.4.5 ve izole PostgreSQL 16.15 ile `bun run verify`, Drizzle schema kontrolü ve migration lint geçti. Klavye, erişilebilirlik, yeniden açma, geciken autosave sırasında değişiklik ve gezinme, eşzamanlı düzenleme ve çakışma kontrolü doğrulandı. PostgreSQL 18.7 üzerinde doğrulama yapılmadı.
- Yazma işlemi yalnız Collection rehberlik kolonlarını günceller. Entegrasyon testi, rehberlik değişince üye Item'ın notunun ve Stance değerinin aynı kaldığını doğrular.
