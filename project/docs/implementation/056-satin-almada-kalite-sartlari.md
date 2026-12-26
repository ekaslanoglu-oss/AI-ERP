# Adım 56 — Satın almada kalite şartları (K-144, 26 Aralık 2026; AS9100 8.4.3)

Kullanıcı beş kuralı onayladı ve örnek listeyle başlanmasını istedi ("sonra değiştiririz").

- Liste: Tanımlar → Kalite şartları (satın alma). Okuma `purchasing.orders.read`, düzenleme `purchasing.quality-requirements.manage` (yeni izin). Metin, geçerli kalem türleri, "sertifika beklenir", FRM-05 F tablosundaki satır.
- Migration `20261226000600-purchase-quality-requirements`: `purchasing.quality_requirements`, `purchasing.order_requirements`, `purchasing.orders.requirements_set`; dokuz örnek şart.
- Sipariş: kalem türüne uyan etkin şartlar kendiliğinden gelir; taslakta çıkarılır / listeden eklenir (`requirement_ids`; en çok 50). Metin taslak kaydedilince siparişe kopyalanır, liste sonradan değişse de onaylı ve gönderilmiş sipariş değişmez. Tedarikçi teklifinden açılan sipariş de şartları alır.
- Form (FRM-05): F tablosu artık siparişin şartlarından işaretlenir, altına şart listesi basılır. Önceden her siparişe sabit "Malzeme sertifikası: Evet" basılıyordu. Bu düzenden önceki siparişler ve teklif talebi formu eskisi gibi basılır.
- Sertifika no beklenip girilmediyse mal kabulde ve dış proses / fason / hazır parça dönüşünde uyarı çıkar, kayıt engellenmez; sipariş ayrıntısında "Sertifika istenmişti, girilmedi" yazar. Var olan kural sürer: sertifikasız malzeme lotu GKK'da serbest bırakılamaz.
- Hiç şartı olmayan sipariş onaylanırken uyarı sorulur, onay engellenmez; şart sayısı audit'e yazılır.
- Metninde `___` kalan şart etkinleştirilemez. Kayıt saklama şartı bu yüzden pasif gelir; süreyi firma yazar.

Varsayımlar: kullanıcının listesinde "hazır parça" ayrıca yazmıyordu; COC ve "hepsi" denen şartlar ona da uygulanır, ölçüm raporu uygulanmaz.
Yapılmadı: teklif talebi formunda şartlar; tedarikçiye giden e-postanın gövdesinde şartlar (e-posta işleri Emre'de; veri `documents.order` yanıtında `quality_requirements` olarak hazır).
Testler: `tests/integration/purchase-quality-requirements.test.js`, `frontend/tests/requirements.test.js`.
