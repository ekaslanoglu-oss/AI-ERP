# Adım 12 — Sevkiyat, COC ve ana yüklenici denetimi
17 Kasım 2026 • Durum: **uygulandı** (kod); Neon migration `20261116000400-shipments` canlıya alınırken uygulanır. Ekranlar tarayıcıda henüz denenmedi.

6. dilimin ilk adımı: Teklif → Sipariş → İş emri → Atölye/kalite → **sevkiyat**. Akış böylece uçtan uca kapanır: bütün adet sevk edilince iş emri tamamlanır, sipariş kalemi ve sipariş kapanır. Gerçek müşteri verisi, kişi adları ve teknik resimler repoya, belgeye veya teste girmez; örnekler uydurmadır.

## Kararlar (16–17 Kasım 2026, kullanıcı)
- **K-034, K-035 (önceki):** COC No kalite onayında verilir, biçim `COC-001`; kalite onayından sonra ana yüklenici denetimi, denetim onayı olmadan sevk yok.
- **K-064 Kısmi sevk:** iş emri bitmeden, sevkiyattan önceki adımdan geçen sağlam adet kadar sevk edilebilir; kalan sonraki sevkiyatla gider.
- **K-065 Her sevkiyata ayrı COC:** kalite onayı sevk partisi başına verilir ve her partiye ayrı COC numarası atanır.
- **K-066 Sevk kaydı ofisten:** sevk kaydı Satış → Sevkiyat ekranından girilir. Plandaki "Sevkiyat" adımı tabletten işlenmez (`SHIPPING_FROM_OFFICE`); sevk kaydıyla kendiliğinden başlar ve bütün adet sevk edilince biter.
- **K-067 COC çıktısı:** şimdilik sade form (firma, müşteri, PO, parça, revizyon, malzeme, kafile, iş emri, sevk no, adet, COC no, onaylayan); firmanın şablonu paylaşılınca ona göre düzenlenecek.

## Akış
1. **Sevke hazır iş emirleri:** üretimdeki veya tamamlanmış iş emirlerinden kalan sevk edilebilir adedi olanlar. Sevk edilebilir adet = sevkiyat adımından önceki miktarlı adımın (ör. paketleme) sağlam adedi − sevke ayrılan − sevk edilen. Planda sevkiyat adımı yoksa son seri adımın sağlamı esas alınır.
2. **Sevkiyat hazırla** (`sales.shipments.manage`): iş emri + adet (+ not). Numara `SVK-2026-0001`. Durum: *Kalite onayı bekliyor*.
3. **Kalite onayı** (`quality.inspections.decide`): sıradaki COC numarası (`COC-001`, yıl sıfırlamasız) atanır. Durum: *Denetim bekliyor*. COC çıktısı bu andan itibaren basılabilir.
4. **Ana yüklenici denetimi** (`quality.inspections.decide`): kabul veya ret, denetim tarihi, isteğe bağlı denetçi adı ve not. Ret gerekçesiz kaydedilmez; ret sevkiyatı kapatır ve adet yeniden sevk edilebilir olur.
5. **Sevk et** (`sales.shipments.manage`): sevk tarihi, isteğe bağlı irsaliye no ve taşıyıcı/teslim alan. Geri alınamaz. İrsaliye muhasebe programında kesilir (K-036); burada yalnız numarası yazılır.
6. **Kapanış:** sevk kaydı plandaki sevkiyat adımını başlatır; önceki adımlar bitmiş ve bütün adet sevk edilmişse adım biter. Son adımsa iş emri *Tamamlandı* olur (tamamlanan adet = sevk edilen). İş emri tamamlanmış ve bekleyen sevkiyat kalmamışsa sipariş kalemi, açık kalemi kalmayan sipariş *Tamamlandı* olur.
7. **İptal:** sevk edilmemiş sevkiyat gerekçeyle iptal edilir; adet serbest kalır. Verilmiş COC numarası kayıtta kalır, yeniden kullanılmaz.

## Kurallar
- Sevke ayrılan toplam, sevk edilebilir adedi aşamaz (`SHIPMENT_QUANTITY_EXCEEDS`); iş emri satırı kilitlenerek eşzamanlı istekler sıraya girer.
- Durum sırası zorunludur (`SHIPMENT_STATUS_INVALID`): onaysız denetim, denetimsiz sevk yoktur.
- Paketleme adımı sevkten sonra bitirilirse, sevkiyat adımı o anda kapanır ve iş emri tamamlanır.
- Eski usul (tabletten) sevkiyat adımına girilmiş kayıtlar sevk edilmiş sayılır ve sevk edilebilir adetten düşülür.
- Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir (`sales.shipment.created`, `.quality-approved`, `.inspected`, `.shipped`, `.cancelled`).
- Sevkiyat yanıtlarında ve COC çıktısında fiyat yoktur.

## Tablolar (migration `20261116000400-shipments.js`)
- `sales.shipments`: numara, iş emri, sipariş kalemi, adet, durum (`draft`/`approved`/`accepted`/`shipped`/`rejected`/`cancelled`), COC no, kalite onayı (zaman, kullanıcı, not), denetim (sonuç, tarih, denetçi adı, not, kaydeden), sevk (tarih, irsaliye no, taşıyıcı, kullanıcı), iptal.
- `production.work_order_operations`: başlatan/bitiren personel, ofisten ilerleyen sevkiyat adımında boş olabilir (kısıt gevşetildi).

## İzinler
- `sales.shipments.read` — sevkiyatları ve COC belgelerini görüntüleme.
- `sales.shipments.manage` — sevkiyat hazırlama, sevk etme, iptal.
- Kalite onayı ve denetim sonucu: mevcut `quality.inspections.decide`; bu izin tek başına sevkiyatları görmeye de yeter (K-068).

## Uçlar (`/api/v1/sales`)
`GET /shipments`, `GET /shipments/ready`, `GET /shipments/:id`, `POST /shipments`, `POST /shipments/:id/actions/approve|inspect|ship|cancel`.

## Bilinen sınırlar
- Denetim reddinde uygunsuzluk (UYG) raporu kendiliğinden açılmaz; parçalar için işlem ayrıca yürütülür.
- Sevk edilen sevkiyat geri alınamaz; iade (`/returns`) henüz yok.
- Paket/koli, etiket, sevk adresi ve irsaliye belgesi yok; stok/mamul deposu yok (sevk edilebilir adet atölye kayıtlarından hesaplanır).
- COC çıktısı firmanın şablonuna göre düzenlenmedi; PDF sunucuda üretilmez (tarayıcının yazdır/PDF'i).
- Sevke hazır listesi en çok 300 açık iş emrini tarar.
- Denetim her sevkiyat için zorunludur; denetim istemeyen müşteri için ayrı yol yok.
