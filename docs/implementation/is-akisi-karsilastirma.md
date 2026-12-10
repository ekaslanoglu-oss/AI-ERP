# İş akışı belgesi ile sistem karşılaştırması
6 Kasım 2026 • Kaynak: "ADMASOL Havacılık ERP — İş Akışı" v1.2 (firma içi belge, repoda değil).

Belgedeki 8 adımlık akış (teklif → sipariş/iş emri → planlama/depo → üretim → ara kontrol/tesviye → dış proses → kalite/COC → denetim/sevkiyat) yazılmış kodla ve `docs/v3` planıyla karşılaştırıldı. Kararlar `decisions.md` K-032…K-038'dedir.

## Yazılanlarda eksik (Adım 01 – Teklif)
- RFQ kalemlerinin toplu aktarımı (Excel'den yapıştırma) yok; kalemler tek tek giriliyor.
- Maliyet türlerinde **takım** ve **genel gider** ayrı değil ("Diğer"); genel gider yüzde olarak eklenemiyor.

## Akış adımları ve plandaki karşılığı
| # | Belge | Plan | Durum / karar |
|---|---|---|---|
| 01 | Teklif formu | `sales.quotes` | Yazıldı (Adım 08) |
| 02 | Teklif → sipariş, kalem başına İş Emri No | `sales.orders`, `production.work_orders` | V1, yazılacak |
| 02 | Siparişte parça no/rev, adet, kafile, malzeme, dış proses, termin | Parça/revizyon/rota ayrı ana veri | **K-032:** sipariş kalemine girilir, parça kartı otomatik; **K-033:** kafile müşteriden, iş emri başına tek |
| 03 | Malzeme çıkış fişi, üretime alım | `stock.material_issues`, iş emri açma | V1 |
| 04 | Operasyon sırası, tezgâh, operatör, süreler, takım listesi, talimat | `routing_steps`, `routing_step_tools`, `mes.assignments` | V1; talimat dosyası dosya temeline bağlı (Q08) |
| 04 | **İş Emri Formu** çıktısı, tezgâh iş listesi | Pano var, form çıktısı yok | Eksik: iş emri formu çıktısı eklenecek |
| 05 | İlk/ara kontrol | `quality.inspections` | V1 |
| 05–06 | Tesviye ve markalama (giriş/çıkış, süre) | Operasyon tipi olarak | Operasyon tipi listesi tanımlanacak (tesviye, markalama…) |
| 06 | Dış proses öncesi kontrol, dış proses formu | `external.*` | V1 |
| 06 | Tanımlı tedarikçi firmalar | `purchasing.suppliers` V2 | **K-038:** V1'e alındı |
| 06/08 | Sevk irsaliyesi | `accounting.waybills` V3 | **K-036:** V2 |
| 07 | CMM, manuel ölçüm, FAI, son kontrol, uygunsuz ürün | `quality.*` V1 (CMM programları V2) | V1 |
| 07 | COC formu ve No | `quality.certificates` V2 | **K-034:** kalite onayında `COC-001`; COC formu V1'e alınmalı |
| 08 | Denetim onayı | Yok | **K-035:** ana yüklenici kabul/ret denetimi; onaysız sevk yok |
| 08 | Sevkiyat | `sales.shipments` | V1 |
| 08 | Fatura/irsaliye takibi | Muhasebe V3 | **K-036:** V2 |
| Bölüm 4 | Hammadde sipariş tarihi, alınan firma | Satın alma V2 | **K-038:** basit satın alma siparişi V1 |
| Bölüm 4 | Malzeme ölçüsü | Stok kartında yok | Eksik: stok kartına ölçü/ebat alanı |
| Modül 3 | Acil eylem üretimi | `work_orders.is_urgent/priority` | **K-037:** araya hızlı iş almak için kısa yoldan iş emri |

## Çelişkiler ve çözümleri
- **Modül adları:** belge müşteri siparişine "Satın Alma Modülü" diyor; sistemde müşteri siparişi "Satış", tedarikçiden alım "Satın alma" olarak kalır.
- **COC No zamanı:** belgede iki farklı yer geçiyordu; karar kalite onayında (K-034).
- **Belgedeki durum notu** (COC şablonu hazır, dış proses tam izlenebilir): ERP'de ikisi de henüz yok. Notun firmanın mevcut şablon/süreçlerini anlattığı varsayıldı (doğrulanmadı); COC formu yazılırken mevcut şablon istenecek.

## İş akış şeması 1 (12 Kasım 2026)
Kaynak: firmanın "İŞ AKIŞ ŞEMASI 1" (repoda değil). Akış: müşteri → teklif isteği → teklif → müşteri onayı → imalat yönetimi belirleme (hazır alım / frezeleme / tornalama) → tezgâh belirleme (3/4/5 eksen, torna) → hammadde stok kontrol → (yoksa) satın alma, hammadde alımı, özel proses, tedarikçi değerlendirme → iş emri açılması → üretim → ilk parça kontrol → ara ve son kalite kontrol → dış proses → kalite kontrol → paketleme → sevkiyat; uygun değilse uygunsuzluk formu.

| Şema | Sistem | Karar / durum |
|---|---|---|
| Teklif isteği, teklif, müşteri onayı | Teklifler (Adım 08) | Var |
| İmalat yönetimi belirleme | Yok | K-040: hazır alım / imalat / fason; operasyon bazında içeride / fason / dış proses |
| Tezgâh belirleme | Yok | K-041: operasyonda tezgâh grubu |
| Hammadde stok kontrol, satın alma | Yok (stok, K-038) | Stok ve satın alma adımlarında; o zamana kadar üretime açmada "malzeme hazır" beyanı |
| Tedarikçi değerlendirme formu | Plan V2 | V2'de kalır |
| İş emri açılması | Onayda "Planlandı" iş emri | K-039: Üretime aç komutu |
| İlk parça kontrol | Yok | K-042: her tezgâh ayarında |
| Ara/son kontrol, uygunsuzluk formu | Plan (kalite, NCR) | V1 |
| Dış proses → kalite kontrol | Kalemde dış proses bilgisi | Rotada dış proses operasyonu; dönüş kontrolü |
| Paketleme → sevkiyat | Plan (sevkiyat) | Paketleme sevkiyat adımının parçası |
| (Şemada yok) tesviye/markalama, COC, denetim | v1.2 | K-043: operasyon bitişi tablet/telefon onayı; COC ve denetim değişmez |
