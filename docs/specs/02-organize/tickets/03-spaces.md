# 03: Başlangıç Space'leri ve yeni Space

**Spec:** [Space ve Koleksiyon Ağacını Yönetme](../spec.md)

**What to build:** Kütüphane sahibi dört başlangıç Space'iyle başlayıp aynı Collection kurallarına uyan yeni kökler oluşturabilsin.

**Blocked by:** [02 — Özel Library oturumunu açma](../../01-private-access/tickets/02-private-access.md)

**Status:** done

## Acceptance criteria

- [x] İlk girişte Design, Engineering, Product ve AI & Workflows birer kez bulunur.
- [x] Kullanıcı yeni kök Collection açar ve yeniden girişte aynı kimlikle görür.
- [x] Aynı adlı kök oluşturma reddedilir.

## Implementation and verification

İzole PostgreSQL/oRPC ile eşzamanlı ilk açılış, iki ayrı owner oturumunda aynı kimlikler ve kök ad çakışması doğrulandı. Playwright ile kök oluşturma ve ad çakışması kontrol edildi.
