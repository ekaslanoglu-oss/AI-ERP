## 20 M83 kapsamının sayfa eşleştirmesi

Bu tablo 1–83 arasını boşluk bırakmadan kapsar. Her satırın sonucu bu raporun ilgili bölümünde açıklanmıştır; örnek kodlar çalıştırılarak doğrulanmış üretim kodu sayılmaz.

| M83 sayfa | İçerik | İnceleme sonucu / rapor bölümü |
|---|---|---|
| 1 | Genel hedef ve bileşenler | Ana referans; sürüm/hosting/Edge koşulları, §1,5,15 |
| 2–4 | İçindekiler | İçerik haritası; yeni iş kararı üretmiyor |
| 5–7 | İlkeler, modüller, alt modül yerleri | Eski ZIP’le örtüşmeler; Fastify/Knex sapması; §5–6 |
| 8–9 | Teknoloji, süreçler, mikroservis gerekçesi | Express/Sequelize uyarlaması; paketler kurulumda doğrulanacak; §5 |
| 10–15 | Genel şema, katman, bağımlılık ve iletişim | Workflow transaction sınırları; create/release ayrımı; §4,5,8 |
| 16–20 | Monorepo ve dosya yapısı | Kök adları korunabilir; eski-yeni yol/sorumluluk haritası; §6 |
| 21–29 | İstek yaşam döngüsü, kod, numara ve worker | Tek transaction, explicit t, model katmanı, dış iş ayrımı; §5,8,9 |
| 30–31 | Auth, RBAC, onay | Cookie/domain, izin sürümü, MFA, onay delili; §4,10 |
| 32–39 | Veri modeli, partition, audit, migration | Eksik ilişkiler, tipler, DDl rol ve partition bakım sınırı; §4,7 |
| 40–44 | İş emri durumları, API, tesviye/acil, prototip | Kısmi miktar/sevk ve quality guard’ları; FastAPI bizim eski repo değil; §4,8 |
| 45–49 | Outbox kodu ve olay kataloğu | Dış etki rollback, sıra, jobId, inspection/NCR/return olay ayrımı; §4,9 |
| 50–54 | API sözleşmesi ve erişim kapıları | Express middleware, idempotency, hata, health, WS yetki; §10 |
| 55–59 | Edge, protokol, tampon, ingest, OEE | PoC, ACK/stream, eski olay, sayaç, offline ve kapasite; §4,12 |
| 60–63 | SMTP/IMAP ve eşleştirme | Gönderen/etiket, numara regex, checkpoint, tarama ve fiziksel dönüş ayrımı; §4,13 |
| 64 | AS9100 kalite haritası | İşlevler ve kanıtlar; standart onayı açık; §13 |
| 65–66 | Frontend ve kartlar | Feature yapısı, modül fazı/izin, offline durumlar; §11 |
| 67–68 | Muhasebe/e-dönüşüm | Ayrı büyük paket; kaynak-fiș tekilliği ve mali müşavir; §14 |
| 69–70 | Rapor, WS, storage | Read-model istisnası, pub/sub sınırı, staged file ve private erişim; §4,9,15 |
| 71–74 | Config, güvenlik, log, test, KVKK | App/DDL rolleri, kişisel veri/log ayrımı, gerçek anonimliğin sınırı; §4,10,15,16 |
| 75–79 | Dağıtım, Compose, yedek, CI, kapasite | Üretim örneğini tamamlama, dosya RPO, restore, cutover; §4,15 |
| 80–81 | Takvim ve açık doğrulamalar | 30–41 hafta belge toplamı; V1 ve sorumlular; §17–18 |
| 82–83 | Sözlük | Terimler açıklayıcı; “kayıp olmaz” gibi mutlak ifadeler koşullandırıldı; §4,9,12 |

