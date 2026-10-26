## 12 Edge ve tezgâh bağlantısı

M80 için aday protokollerden birini masa başında kesin seçmek doğru değil. Envanter: tam kontrolcü/model/firmware/opsiyon, Ethernet erişimi, lisans, veri noktaları, üretici dokümanı, read-only erişim, fabrika ağ politikası ve örnek mesajlar. Bir makinede durum, sayaç, alarm, program ve saat doğrulanır. Simülatör backend ve kuyruk testlerini sağlar; gerçek protokol uyumluluğunu kanıtlamaz.

Edge tasarımı: connector → normalize → filtre → kalıcı sıra/stream → SQLite tampon → HTTPS batch → commit edilmiş ACK → tampon temizliği. HEARTBEAT ile cihazın çalışması izlenir; makinenin durumu ve Edge’in bağlantı sağlığı farklı alanlardır. Ağ yoksa eski RUNNING rengi yerine veri zamanı ve bağlantı kaybı gösterilir.

Ham olaylar immutable; anlık durum bir projeksiyondur. OEE vardiya takvimi, planlı duruş, ideal çevrim, sayaç farkı, onaylı iyi/hurda miktarı ile hesaplanır. Her dakika bütün tarihçeyi yeniden taramak yerine son işlenen sınır ve geç gelen veri için etkilenen pencere yeniden hesaplanır. Otomatik tezgâh sayacı hangi iş emrine aittir sorusu operasyon ataması ve zaman çakışmasıyla çözülür; program adı tek başına kesin parça kimliği değildir.

API cihaz anahtarı yalnız hash olarak saklanır; cihazın hangi makinelere veri yazabileceği sınırlandırılır. Büyük batch, olay boyutu, tarih penceresi, retry backoff ve tampon kapasitesi ayarlıdır. Disk doluluğu/bozulma için alarm ve işletim planı gerekir. “İnternet kesilince veri kaybolmaz” hedefi yerel diskin sağlıklı ve kapasitenin yeterli olduğu koşullara bağlıdır.

