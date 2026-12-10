## 11 Ön yüz ve ekranların tamamlanma ölçütü

React/Vite/Tailwind korunur. React Router, sunucu verisi için TanStack Query, sınırlı ortak UI durumu için Zustand önerilir. Sunucu verisinin aynı anda hem Query hem Zustand’da bağımsız kopyaları tutulmaz. Form kütüphanesi seçimi paket uyumluluğuyla kesinleşir; validation kuralının iki farklı sürümü oluşmamalı.

| Alan | İlk gerekli ekranlar | Kritik davranış |
|---|---|---|
| Sistem | Giriş, kullanıcı/rol/izin, tezgâh, takvim, ayarlar | Yetkisiz işlem API’de de reddedilir |
| Ana veriler | Cari/profil, parça/revizyon, rota/BOM, kontrol planı | Yayınlı revizyon değişmez, yeni sürüm açılır |
| Üretim | Sipariş/kalem, iş emri, operasyonlar, malzeme ve geçmiş | Eksiklikler görünür; izinli eylemler API’den gelir |
| Stok | Mal kabul, lot/sertifika, hareket, rezerv, sayım, transfer | Karantina ve kullanılabilir miktar ayrı |
| Operatör | İşlerim, başlat/durdur, FAI talebi, adet/hurda, devir | Büyük dokunma alanları; gerçek offline/çatışma durumu |
| Kalite | Bekleyen GKK/FAI/final, ölçüm, NCR, disposition, doküman | Uygunsuz sonuç kanıtı korunur; onaycı ayrımı |
| Fason | Emrin kalemleri, sevk/dönüş, sertifika, e-posta ve eşleşmeyenler | Gelen mesaj ile gelen mal ayrılır |
| Sevkiyat | Hazır miktarlar, lot tahsisi, kalite paketi, sevk/iade | Kısmi sevk ve fazla sevk önleme |
| Muhasebe | Hesap planı, fiş, fatura, ödeme, dönem, mutabakat, e-belge | Kaynak belgeye izlenebilirlik ve kilit |
| İşletim | Outbox/delivery hataları, sync çatışmaları, cihaz sağlığı | Hata gizlenmez; kontrollü yeniden deneme |

Her ekran loading, boş veri, hata, yetkisiz, işlem sürüyor ve başarı durumlarını içerir. Başarı yalnız sunucu işlemi tamamladığında veya açıkça “kuyruğa alındı” dediğinde gösterilir. İndirilen raporla ekranın veri kapsamı ve alan yetkisi aynı olmalı. Tarih, para ve miktar Türkçe gösterilir; API değerleri yerel biçimli metne çevrilmez.

