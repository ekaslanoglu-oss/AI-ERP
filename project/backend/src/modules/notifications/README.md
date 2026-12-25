# Bildirimler

Uygulanan (K-134): üst çubuktaki zil. `GET /notifications/notifications` ve `POST /notifications/notifications/actions/mark-read`.

- Uyarı saklanmaz, kayıtlardan o anda bulunur; sorun giderilince kendiliğinden kaybolur. Yalnız okundu bilgisi `core.notification_reads` tablosundadır.
- Yeni uyarı eklemek için: ilgili modülün `alerts.js` dosyasına okuyucu, `sources.js` listesine izinleriyle bir satır, ekranda `frontend/src/features/notifications/index.js` listesine hangi ekranın açılacağı.
- Ayrı izin yoktur: kişi, görebildiği ekranların uyarısını alır. E-posta gönderilmez.

Görevler ve iç talepler yapılmayacak (kullanıcı kararı, K-134); `contract.json`'daki satırları ilk tasarımdan kalmadır. Tercihler yapılmadı.
