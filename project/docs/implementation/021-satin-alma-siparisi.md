# Adım 21 — Satın alma siparişi (K-099; admasol-erp-mes aktarımı)
7 Aralık 2026 • Durum: **uygulandı** (kod + yerel PostgreSQL 16'da entegrasyon testi); canlı Neon'a migration `20261207000100-purchase-orders`
gönderimle uygulanır.

Kaynak: `admasol-erp-mes` projesinin `purchasing` modülü (`purchase_orders`, `purchase_order_lines`, PO'ya bağlı mal kabul). Kod kopyalanmadı;
iş kuralları ADMASOL_ERP kurallarıyla (BIGINT kimlik, `runCommand`, sürüm kilidi, audit) yeniden yazıldı. Aktarım planı: [admasol-erp-mes-aktarim.md](../v3/admasol-erp-mes-aktarim.md).

## Akış
1. **Satın alma → Satın alma siparişleri → + Yeni sipariş**: tedarikçi (etkin), para birimi (TRY/USD/EUR), tedarikçi teklif no, beklenen teslim,
   ödeme ve teslim şartı, not; 1–100 kalem (malzeme kartı, adet, birim fiyat, kalem teslim tarihi, not). Kalem açık bir satın alma talebine bağlanabilir
   (talep malzemesi ve adedi gelir); "Açık taleplerin tümünü ekle" siparişe bağlanmamış bütün açık talepleri kalem yapar. Numara `SAS-YYYY-NNNN`.
2. **Onay**: tedarikçi geçerli onaylı olmalı (K-075). Onaylı sipariş değiştirilmez; "Taslağa döndür" ile düzeltilip yeniden onaylanır.
3. **Tedarikçiye gönder**: sipariş tarihi girilir (beklenen teslimler bu tarihten önce olamaz). Bağlı talepler "sipariş verildi" olur: tedarikçi,
   sipariş no = SAS numarası, beklenen teslim = kalem tarihi veya sipariş tarihi. **Sipariş formu** (yazdır / PDF) her durumda alınabilir; gönderilmemiş
   siparişte TASLAK filigranı basılır.
4. **Mal kabul (Depo → Lotlar → + Mal kabul)**: malzeme seçilince o malzemenin gönderilmiş siparişlerdeki bekleyen kalemleri listelenir (fiyatsız).
   Kalem seçilince tedarikçi ve talep kalemden gelir; adet boşsa kalan adet önerilir. Kalemin kalan adedini aşan kabul reddedilir. Lot her zamanki gibi
   karantinada başlar ve GKK bekler.
5. Tüm kalemler karşılanınca sipariş **teslim alındı** olur. Bağlı talep, kendi kuralıyla (gelen toplam ≥ talep adedi) teslim alındı olur.
6. **İptal** (gerekçeli): taslak, onaylı veya gönderilmiş; mal kabulü varsa reddedilir. Gönderilmiş siparişin talepleri yeniden "açık" olur ve
   başka bir siparişe eklenebilir.

Talep bir etkin siparişe bağlıyken Satın alma talepleri ekranındaki hızlı "Siparişe çevir" ve "İptal" kapalıdır (`PURCHASE_REQUEST_ON_ORDER`).
Böyle bir talebe mal kabul de yalnız sipariş kalemi seçilerek yapılır; yalnız talep seçilerek yapılan kabul 409 `PURCHASE_ORDER_LINE_REQUIRED` ile reddedilir
(aksi hâlde talep teslim alındı olur ama sipariş kalemi boş kalır). Mal kabul ekranı siparişe bağlı talepleri talep listesinde göstermez.
Hızlı yol (talebi fiyatsız siparişe çevirme, K-087) siparişe bağlanmamış talepler için korunur.

## Yetki
| İzin | İş |
|---|---|
| `purchasing.orders.read` | Liste, ayrıntı, sipariş formu (fiyatlar dahil) |
| `purchasing.orders.create` | Taslak açma ve düzenleme |
| `purchasing.orders.approve` | Onay, taslağa döndürme, gönderim, iptal |
| `stock.lots.receive` | Bekleyen sipariş kalemlerini **fiyatsız** okuma ve kaleme bağlı mal kabul |

Migration izinleri yalnız `system_admin` rolüne verir; diğer rollere Yönetim → Roller'den atanır (Q13).

## Veri
- `purchasing.orders`: durum kısıtları (onay / gönderim / teslim / iptal alanları durumla tutarlı), `purchase_orders_number_unique`.
- `purchasing.order_lines`: `(order_id, line_no)` tekil; `request_id` için `request_link_active` ile kısmi tekil indeks (talep tek etkin siparişte).
  Sipariş iptal edilince bağ pasife alınır, geçmiş kalır.
- `stock.lots.purchase_order_line_id`: mal kabul ↔ sipariş kalemi. Ayrı mal kabul belgesi tablosu açılmadı (`purchasing.goods_receipts` planlı kalır).
- Tutar: kalem `round(adet × birim fiyat, 2)`, toplam kalem tutarlarının toplamı (PostgreSQL NUMERIC, kayan nokta yok). KDV ve iskonto yok.
- Kilit sırası: sipariş → talep (gönderim, iptal, mal kabul aynı sırada).

## Varsayımlar (onay bekliyor)
- Fazla teslim kabul edilmez; tolerans gerekiyorsa (ör. çubuk boyu farkı) kalem başına yüzde eklenebilir.
- Onaylayan ile açan aynı kişi olabilir (görev ayrımı istenirse onay ayrı kişiye bağlanır).
- Birim adet (K-079); kg / metre ile alım için stok kartında birim gerekir.
- Tedarikçiye e-posta ile gönderim yok (Q11); form yazdırılıp / PDF alınıp iletilir.

## Testler
- `tests/integration/purchase-orders.test.js` (9 senaryo): doğrulama, tekrar-istek koruması, talep bağı, onaylı tedarikçi kuralı, taslağa dönüş,
  gönderimde talebin durumu, kaleme bağlı mal kabul (malzeme / tedarikçi / talep / adet), teslim alındı geçişi, audit sırası, iptal ve talebin yeniden
  açılması, depo izniyle fiyatsız okuma ve 403'ler, sipariş formu.
- `tests/unit/foundation.test.js` model listesi; `tests/integration/external.test.js` 501 denetimi `/purchasing/evaluations`'a taşındı (`/orders` artık uygulandı).
