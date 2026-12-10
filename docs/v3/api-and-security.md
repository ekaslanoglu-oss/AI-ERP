## 10 API ve yetkilendirme

REST adresleri M83’e uygun `/api/v1/<modul>/<kaynak>`; tezgâh girişi `/ingest/v1`. Çalışan `/api/v1/health/live` ve `/api/v1/health/ready` korunur; belgedeki kısa `/health/*` için gerekirse alias açılır. Endpoint’i sırf klasör taşındı diye bozmayalım.

Girdi: JSON Schema/Ajv önerilir; bilinmeyen alanlar ve geçersiz tipler reddedilir. OpenAPI sözleşmesi aynı endpoint tanımlarından üretilir. Frontend doğrulaması kullanıcı deneyimi içindir; backend tek yetkili denetim noktasıdır. Yanıt alanları presenter ile seçilir; salt model.toJSON() finansal verileri sızdırmamalı.

Kritik POST’lar Idempotency-Key ister. Anahtar kullanıcı/cihaz + işlem bağlamında unique, request hash ile eşlenmiş olur. Aynı anahtar aynı body ile önceki sonucu verir; başka body ile 409. Devam eden komut ve başarısız komut politikası tanımlanır. İstemci retry’si yeni kimlik üretmemeli.

Liste: üst sınırlandırılmış pageSize, allowlist sort/filter, parametreli sorgu. Büyük telemetry için cursor/zaman aralığı. Hata biçimi `{error:{code,message,details,requestId}}`. 400 biçim; 401 kimlik; 403 yetki; 404 kayıt; 409 durum/version/idempotency çakışması; 422 anlam/iş kuralı; 429 hız sınırı; 500 gizlenmiş iç hata. Tolerans dışı gerçek ölçümün kaydı 422 ile yok edilmez.

### Yetki katmanları

1. Kullanıcı giriş yapmış ve aktif mi?
2. İşlemin izin koduna sahip mi?
3. Bu kayıt/operasyon/makine için yetkili mi ve yetkinliği geçerli mi?
4. Bu alanı görmeye yetkili mi? Fiyat, maliyet ve kâr ayrı izinler.
5. Durum geçişini yapabilir mi? İptal, geri alma, sapma ve acil ayrı yetkiler.
6. Hazırlayan/onaylayan ayrımı gereken kayıt mı? Aynı kişinin farklı rolle kendini onaylaması engellenir.

Bu kontroller API, toplu işlem, Excel/PDF export, dosya indirme ve WebSocket için geçerli. JWT’de rol adı olması tek başına kayıt yetkisi değildir. Admin hesabı rutin üretim hesabı olarak kullanılmaz. Yetki matrisi görev isimlerinden bağımsız izin kodlarıyla yönetilir. İlk belgedeki TOTP ve oturum iptali kabiliyetleri korunur; P25 ve M83 rol listelerindeki farklar bir matriste uzlaştırılır.

### Oturum önerisi

Erişim token’ı kısa ömürlü ve bellekte; refresh hash’i DB’de, güvenli HttpOnly cookie, rotation ve reuse tespiti. 15 dk erişim/7 gün ofis refresh belge hedefidir; cihaz ve şirket politikasına göre onay gerekir. Ortak tablet vardiya/kısa PIN oturumu kullanır. Cookie/domain tasarımı için üretimde tek origin önerilir. Tarayıcı yenileme yarışında aynı refresh’in iki tabdan yanlış reuse sayılması test edilir. Kritik onayda güncel yetki ve yeniden doğrulama aranır.

