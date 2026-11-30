# 04: İç içe Collection oluşturma

**Spec:** [Space ve Koleksiyon Ağacını Yönetme](../spec.md)

**What to build:** Kullanıcı herhangi bir Space veya Collection altında kendi kimliğine sahip, kardeş adı benzersiz alt Collection açabilsin.

**Blocked by:** [03 — Başlangıç Space'leri ve yeni Space](../../02-organize/tickets/03-spaces.md)

**Status:** done

## Acceptance criteria

- [x] Space veya Collection altında yeni alt Collection açılır.
- [x] Kardeş ad çakışması reddedilir, farklı üstte aynı ad kabul edilir.
- [x] Oluşturulan alt Collection kendi kimliğiyle açılır.

## Implementation and verification

İzole PostgreSQL/oRPC ile iç içe oluşturma, aynı üstte çakışma, farklı üstte aynı ad ve kimlikle açma doğrulandı. Playwright ile iç içe Collection route’ları açıldı.
