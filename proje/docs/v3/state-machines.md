## 8 Durumlar ve modüller arası etkiler

M83’ün altı durumlu iş takip ekranı korunabilir; veri modelinin tüm gerçeklerini tek status alanına sıkıştırmayalım. Öneri: iş emri DRAFT/RELEASED/IN_PROGRESS/ON_HOLD/COMPLETED/CANCELLED; kalite ve teslimat ilerlemesi ayrıca. Ekrandaki “Kalitede”, “Sevke hazır” ve “Kısmi sevk” gerçek kabul/sevk miktarlarından türetilir. Kod adları nihai durum sözleşmesinde kesinleşir.

Operasyon düzeyinde hazırlık, FAI bekleme, çalışma, duruş, ara verme, fason ve tamamlanma kayıtları korunur. M83’teki PENDING/RUNNING/DONE/SKIPPED tek başına tüm bu ayrımları açıklamıyor. SKIPPED keyfi rota atlama hakkı değildir; gerekçe, yetki ve revizyon/kalite kontrolü gerekir.

| Komut | Aynı transaction’daki etkiler | Sonraki işler |
|---|---|---|
| İş emri taslağı oluştur | Numara, revizyon/sipariş kalemi, rota/BOM/kontrol snapshot, audit/outbox | Planlamacı bildirimi |
| Üretime serbest bırak | Gerekli doküman, FAI/rota koşulları, stok rezervasyonu, durum ve audit | İş kuyruğu görünümü yenileme |
| Operasyon başlat | Yetkinlik, tezgâh/operatör çakışma kilidi, önceki aktarım miktarı, run kaydı; seçilen politikada malzeme çıkışı | Canlı pano bildirimi |
| Adet bildir | İyi/hurda/rework ayrımı, toplam/aktarılabilir miktar, idempotency, audit | Maliyet/özet projeksiyon |
| FAI onayla | Yetkili ve farklı onaycı, kayıt sürümü/hash, ilgili operasyon kapısını açma | Operatör bildirimi |
| Final miktarı kabul et | Muayene kararı, hold kontrolü, kabul edilen miktar ve mamul stok hareketi, genealogy | Muhasebe fişi taslağı/rapor |
| Fason dönüş al | Dönüş kalemleri, miktar dengesi, karantina, kalite görevi kaydı | İnceleme bildirimi |
| Fason kalite kabulü | Kabul edilen miktar ve sonraki operasyona aktarılabilir miktar | Termin projeksiyonu |
| Sevk onayla | Shipment/lot tahsisi, kalite ve sertifika guard’ları, stok çıkışı, sipariş teslim miktarı | E-belge gönderimi, fatura taslağı ve bildirim |
| NCR aç/karar ver | Etkilenen miktar hold’u; ayrı onaylı disposition ile hurda/rework/iade hareketi | CAPA görevi ve uyarılar |
| Dönem kapat | Bekleyen muhasebe teslimleri, denge, mutabakat ve dönem kilidi | Rapor/e-defter hazırlığı |

Özet ve muhasebe fişi gibi ertelenebilir kayıtlar için ekranda “işleniyor/hata” durumu olmalı. Asenkron kaydın tamamlanmasını gerektiren dönem kapanışı gibi komutlar, bekleyen veya DEAD olay varken sessizce ilerlememeli.

