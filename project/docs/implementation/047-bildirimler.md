# Adım 47 — Bildirimler (K-134, 25 Aralık 2026)

- Üst çubukta zil: okunmamış sayısı, açılır liste, tıklayınca ilgili ekran, "Hepsini okundu yap".
- `GET /api/v1/notifications/notifications`, `POST …/actions/mark-read` (`{keys}`; `Idempotency-Key`). Ayrı izin yok; oturum yeter, liste kişinin izinlerine göre süzülür.
- Uyarıyı her modül kendi `alerts.js` dosyasında okur, `index.js`'ten açar; `notifications/sources.js` izinleriyle toplar. Bir kaynak okunamazsa diğerleri gelir, ekran hangisinin alınamadığını söyler.
- Zamanlayıcı ve olay yok: uyarılar o anda bulunur. Anahtar kaydı ve durumunu taşır; termin geçince ya da yeni mal girişinden sonra stok yine düşünce bildirim yeniden okunmamış olur.
- Ekran iki dakikada bir yenilenir; kullanıcı bilgisayar başında değilse istek atılmaz (30 dakikalık oturum süresi bozulmasın).
- Bir kaynaktan en çok 200 uyarı gelir (en acil olanlar).

Kapsam dışı (kullanıcı kararı): görevler, iç talepler, e-posta. Yapılmadı: bildirim tercihleri.
