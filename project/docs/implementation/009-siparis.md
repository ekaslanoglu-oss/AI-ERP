# Adım 09 — Sipariş ve iş emri açılışı
9 Kasım 2026 • Durum: **uygulandı**; Neon migration `20261109000100-orders` 9 Kasım 2026'da uygulandı.

4. dilimin ikinci adımı (K-031): Teklif → **Sipariş → iş emri** → rezerv → operatör. İş akışı belgesi v1.2'nin 02. adımı: "Onaylanan teklif siparişe dönüştürülür. Her kalem için bağımsız İş Emri No tanımlanır. Parça no, revizyon, adet, seri/kafile no, malzeme, dış proses ve termin bilgileri girilir."

Bu adım siparişi kaydeder ve her kalem için iş emrini **açar**. Rota, operasyon, tezgâh, malzeme çıkışı ve iş emri formu çıktısı sonraki adımlardadır. Gerçek müşteri verisi repoya, belgeye veya teste girmez; örnekler uydurmadır.

## Akış
1. Kabul edilmiş teklifte **"Siparişe dönüştür"**. Taslak sipariş açılır, teklif kalemleri kopyalanır (parça no, açıklama, resim rev., adet, birim fiyat, para birimi, ödeme ve teslim şartları). Siparişe girmeyecek kalemler taslaktan silinir, adet değiştirilebilir.
2. Dönüşümde müşterinin sipariş numarası (PO) girilir; sipariş bu numarayla tanınır. Kullanıcı taslakta sipariş tarihini ve kalem bilgilerini girer: termin, kafile no, malzeme cinsi ve ölçüsü, dış prosesler (işlem öncesi / sonrası).
3. **"Siparişi onayla"**: tek transaction'da
   - parça kartı yoksa açılır (K-032), revizyon yoksa eklenir;
   - siparişe iş emri numarası verilir (`IE-2026-0001`), her kalem bu numaranın altında kendi iş emrini alır (`IE-2026-0001-001`, `-002`…; durum `planned`);
   - sipariş `confirmed` olur, audit yazılır.
4. Onaydan sonra kalemde değişebilenler: termin (gerekçeli, ilk termin saklanır), kafile no, malzeme ve dış proses bilgisi. Adet ve fiyat değişmez. Kalem iptal edilebilir; onaylı siparişe sonradan kalem eklenmez, yeni ihtiyaç tekliften yeni siparişle gelir.
5. Her sipariş kabul edilmiş bir tekliften doğar; teklifsiz sipariş ve tekliften gelmeyen kalem yoktur.

**Teklifi kopyala:** herhangi bir durumdaki teklif aynı müşteri için yeni taslak teklife kopyalanır (yeni numara, R0, bugünün tarihi). Kalemler, şartlar ve notlar gelir. Maliyet satırları yalnız `sales.quotes.costing` izniyle kopyalanır; izin yoksa kalem fiyatı elle girilmiş fiyat olarak gelir. Uç: `POST /api/v1/sales/quotes/:id/actions/copy` (`sales.quotes.create`).

Bir teklif birden çok siparişe dönüşebilir (müşteri kalemleri parça parça sipariş edebilir). Teklif ekranı her kalemin sipariş edilen toplam adedini gösterir.

## Tablolar (yeni migration `20261109000100-orders.js`)
**`production.parts` — parça kartı (K-032)**
- `customer_id`, `part_no`, `name`, son kullanılan `material_grade` / `material_size` (sonraki siparişte öneri).
- Tekillik: müşteri + parça no.
- Ekranda arama ve ad düzeltme var. Silme yok, pasife alma var.

**`production.part_revisions`**
- `part_id`, `revision`. Tekillik: parça + revizyon.
- Teknik resim dosyası yok; dosya deposu kararı (Q08) bekleniyor.

**`sales.orders` — sipariş başlığı**
- Sipariş numarası müşteri firmanın verdiği numaradır (PO); ERP ayrıca sipariş numarası üretmez. Sipariş bu numarayla (`customer_po`, zorunlu) tanınır; ekranda `ABC-003 / PO` biçiminde gösterilir.
- `customer_id`, `quote_id` (zorunlu), `order_date`, `currency`.
- Tekliften kopyalanan şartlar: ödeme, teslim yeri, nakliye. Ayrıca `notes`.
- `work_order_number`: `IE-2026-0001` — onayda verilir, siparişin tamamı için geçerlidir; tekil. Taslakta boştur, iptal edilen taslak numara tüketmez.
- `status`: `draft` | `confirmed` | `completed` | `cancelled`.
- Bir siparişte en çok 100 kalem (teklifle aynı); iş emri eki üç hanelidir.
- Tekillik: müşteri + müşteri sipariş no (aynı PO iki kez girilemez; iptal edilen hariç).

**`sales.order_lines` — sipariş kalemi**
- `line_no`, `quote_line_id` (zorunlu), `part_id` ve `part_revision_id` (onayda dolar).
- Parçanın sipariş anındaki hâli: `part_no`, `description`, `drawing_revision`.
- `quantity`, `unit_price`, `original_due_date`, `due_date`.
- `lot_no` (kafile no, K-033; onayda boş olabilir, üretime açmadan önce zorunlu; aynı parçada tekrar ederse uyarı, engel yok), `material_grade` (malzeme cinsi), `material_size` (malzeme ölçüsü).
- `status`: `open` | `cancelled` (`completed` sevkiyat adımında).

**`sales.order_line_processes` — kalemin dış prosesleri**
- `order_line_id`, `stage` (`pre`: talaşlı imalat öncesi, `post`: sonrası), `process_type_id`, `sort_order`, `notes`.
- Firma seçimi burada yok; tedarikçi kaydı (K-038) ve dış proses formu sonraki adımlarda.

**`external.process_types` — dış proses türleri**
- `code`, `name`, `default_stage`, `is_active`.
- Migration bir başlangıç listesi ekler; yönetici değiştirebilir:
  - öncesi: ısıl işlem, ultrasonik test;
  - sonrası: sıvı penetrant, manyetik test, kaplama, taşlama, kumlama.

**`production.work_orders` — iş emri (yalnız açılış)**
- `number`: sipariş iş emri numarası + kalem eki, `IE-2026-0001-001`. Ek, onaydaki kalem sırasıdır ve değişmez; iptal edilen kalemin numarası boşa düşer, yeniden verilmez.
- Sıra `core/numbering` (kind `production.work-order`, yıl): firma geneli, her yıl 0001'den.
- `order_id`, `order_line_id`, `part_revision_id`, `quantity`, `due_date`, `lot_no`.
- `status`: bu adımda yalnız `planned` | `cancelled`. Üretime açma (`released`) ve sonrası rota adımında.
- `is_urgent`, `urgent_note`. (`priority` alanı eklenmedi; sıralama acil + termin ile. Öncelik numarası rota/planlama adımında.)
- Tekillik: sipariş kalemi başına tek açık iş emri. Bölme (split) sonraki adımda; bölünen parça aynı numaraya ek alır (örnek `IE-2026-0001-001/2`, biçimi o adımda kararlaştırılır).

Termin, kafile no, malzeme ve dış prosesler **yalnız sipariş kaleminde** tutulur; iş emri bunları kalemden okur (tek kaynak, eşitleme gerekmez). İş emri bölünürse (sonraki adım) bu karar yeniden ele alınır.

## İzinler
- `sales.orders.read`, `create`, `update`, `confirm`, `cancel`, `change-due`
- `production.parts.read`, `production.parts.update`
- `production.work-orders.read`, `production.work-orders.mark-urgent` (iş emri açma ve iptal sipariş komutlarıyla; ayrı `cancel` izni bu adımda yok)
- `settings.process-types.read`, `settings.process-types.update`

Fiyat yalnız `sales.orders.read` ile görünür. Üretim rolü iş emrini fiyatsız görür (Q13 önerisi).

## Uçlar
- `/api/v1/sales/orders` — liste, ayrıntı, `create`, `update` (taslak), `confirm`, `cancel`, `change-due`
- `/api/v1/sales/quotes/:id/actions/convert-to-order`
- `/api/v1/production/parts` — liste/arama, ayrıntı (revizyonlar + sipariş geçmişi), `update`
- `/api/v1/production/work-orders` — liste, ayrıntı, `mark-urgent`, `cancel`
- `/api/v1/settings/process-types` — liste, ekleme, `update`; sipariş formu etkin türleri `GET /api/v1/sales/orders/process-types` ile okur
- Onaylı kalem: `/api/v1/sales/orders/:id/lines/:lineId/actions/update` (kafile, malzeme, dış proses), `change-due`, `cancel`

Hepsi `Idempotency-Key`, `version` kilidi ve aynı transaction'da audit ile çalışır (`core/command.js`).

## İptal kuralları
- Taslak sipariş iptal edilir. İptal edilen siparişin PO'su yeniden kullanılabilir.
- Onaylı sipariş veya kalem iptali iş emirleri `planned` ise yapılır; iş emirleri de iptal olur. Üretime açılmış iş emri varsa 409. Bu kural rota adımında genişler (B-maddeleri: iptal negatif stok üretmez).

## Ekranlar
- **Siparişler** sekmesi: liste (durum, müşteri, termin filtresi), sipariş ekranı (kalemler, kafile, malzeme, dış prosesler). Yeni sipariş yalnız teklif ekranından açılır.
- **Teklif ekranı**: kabul edilmiş teklifte "Siparişe dönüştür" ve kalem başına sipariş edilen adet; her teklifte "Teklifi kopyala".
- **İş emirleri** sekmesi (ileride İŞ TAKİBİ panosunun temeli): siparişin iş emri numarası grup başlığıdır (`IE-2026-0001` · müşteri · PO), kalemleri altında sırayla dizilir (`-001`, `-002`…; parça, rev., adet, kafile, termin, acil, durum). İptal edilen kalem üstü çizili görünür. Gruplar en acil / en yakın terminli kalemine göre sıralanır, grup içi sıra hep kalem ekine göredir. Akış durumları (tezgâh, kalite, dış proses…) ilgili adımlar yazıldıkça bu görünüme sütun olarak eklenir.
- **Parçalar** sekmesi: arama, parça ayrıntısı.
- **Firma bilgileri** altında dış proses türleri.

## Testler (`findings.md` kabul maddelerine göre)
- Teklif → sipariş → onay: parça kartı ilk siparişte açılır, ikinci siparişte aynısı kullanılır; her kalem için tek iş emri.
- Yalnız kabul edilmiş tekliften dönüşüm; teklif kaleminden fazla adet uyarısı.
- Aynı müşteri PO'su ikinci kez 409; iptal edilenle çakışmaz.
- Onay iki kez veya eşzamanlı gönderilince tek iş emri seti (idempotency + kilit).
- Termin değişikliği: ilk termin korunur, gerekçe audit'te, iş emrine yansır.
- İptal: `planned` iş emirleri iptal olur; iş emri numarası boşluğu yalnız iptal kaydıyla.
- Teklifsiz sipariş ve teklifte olmayan kalem 422.
- İş emri numaraları: ikinci sipariş `IE-2026-0002`, kalemleri `-001`'den; iptal edilen kalemin numarası yeniden verilmez; 100'den fazla kalem 422.
- Teklif kopyalama: yeni numara ve R0; maliyet satırları izinsiz kopyalanmaz.
- Yetki: fiyat alanları izinsiz yanıtta yok; üretim rolü sipariş oluşturamaz.
- Modüller arası: müşteri pasife alınınca yeni sipariş açılamaz, mevcutlar görünür.

## Kapsam dışı (sonraki adımlar)
- Rota, operasyon sırası, tezgâh ve operatör ataması, süreler, takım listesi, talimat; **İş Emri Formu** çıktısı.
- Malzeme çıkış fişi, stok ve rezerv; stok kartında ölçü alanı.
- Tedarikçi kaydı ve basit satın alma siparişi (K-038), dış proses formu.
- Acil iş kısa yolu (K-037): bu adımda yalnız "acil" işareti ve öncelik. Tek ekrandan hızlı iş emri açma rota adımında.
- İş emri bölme, kısmi sevkiyat, COC (K-034), denetim (K-035), irsaliye/fatura (K-036, V2).
- Sipariş onay formunun çıktısı (müşteriye gönderilen sipariş teyidi). Gerekirse ayrıca eklenir.

## Verilen kararlar (9 Kasım 2026)
1. **İç sipariş numarası yok;** sipariş müşterinin PO'suyla tanınır. Müşteri + PO tekildir (iptal edilenler hariç).
2. **İş emri numarası sipariş bazlıdır:** `IE-2026-0001` siparişin tamamı için, kalemler `IE-2026-0001-001`, `-002`… Firma geneli yıllık sıra.
3. **Kafile no** onayda boş olabilir, iş emri üretime açılmadan önce zorunludur. Aynı parçada tekrar ederse uyarı verilir, engellenmez.
4. **Teklifsiz sipariş yok.** Her sipariş ve her kalem kabul edilmiş bir tekliften gelir.
5. **Teklifi kopyala** bu adımda eklenir (tekrar eden işler için).
6. **İş takibinde** aynı iş emri numarasının kalemleri alt alta dizilir.

### Kararın etkileri
- **Tekrar eden işler** için her seferinde teklif gerekir; "Teklifi kopyala" bunu kısaltır.
- **Acil iş (K-037)** de tekliften geçer. Acil iş tekliften bağımsız açılacaksa bu ayrıca kararlaştırılmalı; rota adımında ele alınır.

## Uygulama (9 Kasım 2026)
- **Migration** `20261109000100-orders.js`: `production` ve `external` şemaları; 7 tablo; 7 dış proses türü; 12 izin (yalnız `system_admin` varsa). `foundation.json` güncellendi.
- **Modeller:** `ProcessType`, `Part`, `PartRevision`, `Order`, `OrderLine`, `OrderLineProcess` (yeni dosya), `WorkOrder`; ilişkiler `associations.js`'te.
- **Backend:** `sales/orders.*` (servis, repository, şema, presenter); `sales/quotes.service.js`'e kopyalama ve sipariş edilen adet; `production` modülü taslaktan gerçeğe (parça kartı, iş emri; `buildProductionOperations` sales'e açılır); `settings/process-types.*`. `/api/v1/production` app.js'e bağlandı.
- **Frontend:** "Siparişler", "İş emirleri" (sipariş iş emri numarasına göre gruplu, acil önce), "Parçalar", "Dış proses türleri" sekmeleri; teklif ekranında "Siparişe dönüştür", "Teklifi kopyala", kalem başına sipariş edilen adet ve bağlı siparişler.

### Plandan farklar
- Termin/kafile/malzeme/dış proses yalnız kalemde; iş emri kalemden okur (yukarıda).
- Aynı teklif kalemi farklı termin veya kafile için birden çok sipariş kalemine bölünebilir.
- Dış prosesler de öneri olarak gelir: aynı müşteri + parça no'nun son onaylı siparişindeki (etkin) türler.
- Teklif adedini aşma ve aynı parçada kafile no tekrarı engel değil, ekranda uyarıdır.
- Kafile no'nun üretime açmadan önce zorunlu olması, üretime açma (release) komutu rota adımında yazılınca denetlenecek.
- Teklif kopyalamada müşteri talep no (RFQ) boşaltılır.

### Testler
- Birim: `npm test` 63/63 (yeni `tests/unit/orders.test.js`: numara biçimleri, tarih, dönüşüm/taslak/kalem/iptal girdileri).
- Entegrasyon: `tests/integration/orders.test.js` 12/12 — migration ve izinler; dış proses türleri; yalnız kabul edilmiş tekliften dönüşüm, PO tekilliği (büyük/küçük harf duyarsız); taslakta yalnız teklif kalemleri ve etkin türler; onayda parça kartı, `IE-YYYY-0001` ve `-001/-002`, tekrar istek ve eşzamanlı onay (tek iş emri seti); ikinci siparişte malzeme/dış proses önerisi ve kafile tekrarı uyarısı; termin değişikliği (ilk termin, gerekçe audit'te); gruplu liste ve acil sıralama; üretim rolünde fiyat yok ve sipariş uçları 403; kalem ve sipariş iptali (iş emri de iptal, PO yeniden kullanılabilir); teklif kopyalama; pasif müşteri ve onayın ortasında hata olunca tam rollback (parça, sayaç, idempotency kaydı).
- Tam entegrasyon paketi: 89 alt testin 86'sı geçti; teklif testindeki 2 hata (+ dosya özeti), teklif ayrıntısına eklenen `ordered_quantity` alanının testte geri gönderilmesindendi. Test düzeltildi, teklif dosyası tek başına 12/12.
- Test DB sıfırlaması `production` ve `external` şemalarını da düşürür.
- Ekranlar tarayıcıda elle denenmedi; frontend derlemesi temiz.

## Ek (9 Kasım 2026): termin sipariş üst bilgisinde, onaylı siparişe kalem eklenmez
Kullanıcı kararları:
- **Termin siparişin üst kısmında tek yerde.** `sales.orders.due_date` onayda zorunlu; onayda `original_due_date` olarak saklanır. Kalem termini isteğe bağlıdır; boşsa sipariş termini geçerlidir. Etkin termin = COALESCE(kalem, sipariş). İş emri listesi, sıralama ve parça geçmişi etkin termini kullanır.
- **Sipariş termini değişikliği:** `POST /api/v1/sales/orders/:id/actions/change-due` (`sales.orders.change-due`, gerekçe zorunlu, audit `sales.order.due-changed`). Kendi termini olmayan kalemler uyar.
- **Kalem termini:** `/lines/:lineId/actions/change-due` artık `due_date: null` da alır (kalemin kendi terminini kaldırır, sipariş terminine döner).
- **Onaylı siparişe kalem eklenmez.** Gerekirse teklif yenilenir ve yeni sipariş açılır (önceki karar korunur).

Migration `20261110000100-order-due-date.js`: sütunları ekler; mevcut siparişlerde sipariş termini = kalemlerin en erken termini, ilk termin = en erken ilk termin; termini ve ilk termini bununla aynı olan kalemlerin kendi tarihi boşaltılır (farklı olanlar kendi termini olarak kalır); her taşıma audit'e yazılır. Test DB'de geri alınan transaction'da sınandı: her kalemin etkin termini taşımadan önceki termini ile aynı kaldı.

Testler: `npm test` 63/63; `orders.test.js` 12/12 (sipariş termini olmadan onay 422; kalem kendi termini / sipariş terminine uyma; sipariş termini değişikliği, ilk termin, gerekçe; kalem termininin kaldırılması; iş emri listesinde etkin termin).
