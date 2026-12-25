# Adım 44 — Bitmiş ürün deposu ve fazla üretim (K-132)
## Akış
1. **Fazla üretim:** tablette, parçanın ilk işlendiği adımda (kafilenin başladığı adım veya ilk talaşlı adım; dış prosesten sonra değil) kalan adet aşılırsa `extra_confirmed` gerekir (`EXTRA_NOT_CONFIRMED`). Aşan kısım `operation_entries.extra_quantity`.
2. **Sevk sınırı:** sevk edilebilir = sipariş adedi + müşteriden dönen; sipariş adedi sevk edilince iş emri tamamlanır.
3. **Depoya al:** Depo → Bitmiş ürün; en çok artan adet. Hiç çekilmemiş giriş gerekçeyle geri alınır.
4. **İstek:** Depo ekranından veya iş emri ayrıntısından. Aynı parça revizyonu, üretimdeki iş emri, depodaki boş adet ve iş emrinin ihtiyacı (`finishedNeed`) denetlenir.
5. **Kalite kararı:** onayda adet hedefe geçer. Ret gerekçelidir; hatalı adet yazılırsa raftan düşer ve kaynak iş emrine UYG (`quality_hold`) açılır.

## Uçlar (`/api/v1/stock/finished-goods`)
`GET /`, `GET /surplus`, `GET /requests`, `POST /` (`stock.lots.receive`), `POST /:id/actions/cancel`, `POST /requests` ve `/requests/:id/actions/cancel` (`stock.requests.create` / `stock.reservations.reserve`), `/requests/:id/actions/decide` (`stock.lots.decide-quality`).

## Bağlantılar
Raf doluluğu ve içeriği, hareket defteri, Kalite ana ekranı, iş emri ayrıntısı, sevkiyat ve COC (kaynak iş emri, kafile), planlama / makine panosu adedi, FAI ve şüpheli malzeme kapısı (kaynak iş emri), şüpheli malzeme izi (zincirleme), iş emri iptali (`FINISHED_GOODS_LINKED`), kayıt iptali (`ENTRY_QUANTITY_USED`).

## Sınırlar
- COC'deki kaynak listesi iş emrinin tamamı içindir; hangi parçanın hangi sevkiyata girdiği ayrılmaz.
- Raftaki parça doğrudan Hurda ekranından hurdaya ayrılmaz; çekme isteğinin reddi ve UYG ile ayrılır.
- Parça, atölye kaydının kalite kontrolü beklenmeden de depoya alınabilir; asıl kapı çekme onayıdır.
