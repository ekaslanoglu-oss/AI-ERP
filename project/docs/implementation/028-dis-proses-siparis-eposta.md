# Adım 28 — Dış proses siparişleri, proses türleri, tedarikçiye e-posta (K-114)
18 Aralık 2026 • Durum: **uygulandı** (kod + `neondb_test` entegrasyon testi). Canlı Neon'a migration `20261218000300-supplier-emails` gönderimden önce uygulanır.

Kaynak: ADMASOL kod ve modül incelemesi, Bölüm 4 / Dış proses: `/external/orders`, `/external/emails`, `/external/process-types` 501 idi.

## Kararlar (18 Aralık 2026, kullanıcı)
- Dış proses siparişleri: **satın alma siparişinin görünümü** (ayrı tablo / belge yok).
- E-posta: **yalnız giden e-posta**. Gelen e-postayı siparişle eşleştirme Q11 netleşince (`/external/unmatched-emails` 501 kalır).
- `/external/process-types`: **Tanımlar'daki kaynağa yönlendirme** (aynı servis, aynı izinler).

## Dış proses siparişleri (`GET /api/v1/external/orders`, `GET /:id`; `external.dispatches.read`)
- En az bir fason / dış proses / hazır parça kalemi olan SAS siparişleri; yalnız bu kalemler. Fiyat, tutar, para birimi yok.
- Kalem: sipariş adedi, gönderilen (iptal edilmemiş gönderimler), dönen (dönüş kayıtları), kalan, termin, iş emri / adım.
- Filtre: `status` (`active` varsayılan, `all` veya durum), `supplier_id`, `work_order_id`; sayfalı. Ayrıntıda bağlı gönderimler.
- Malzeme / hizmet kalemli sipariş burada görünmez (`NOT_FOUND`).

## Proses türleri (`/api/v1/external/process-types`)
`GET` (`settings.process-types.read`), `POST` ve `POST /:id/actions/update` (`settings.process-types.update`): `settings/process-types.service.js` aynen.

## Tedarikçiye giden e-posta (`/api/v1/external/emails`)
| Uç | İzin |
|---|---|
| `GET /?document_type&document_id` (geçmiş) | `external.emails.read` + belgenin okuma izni |
| `GET /preview?document_type&document_id[&recipient]` | `external.emails.send` + belgenin okuma izni |
| `POST /` `{document_type, document_id, recipient, preview_hash}` | `external.emails.send` + belgenin okuma izni |
| `POST /:id/actions/resolve` `{decision: accepted|not_sent, reason, provider_message_id}` | `external.emails.send` + belgenin okuma izni |

Belgeler ve gönderilebilir durumlar:
- `purchase_order` (`purchasing.orders.read`): onaylı veya gönderilmiş; taslak sipariş gitmez. Başlık "Satın alma siparişi".
- `supplier_quote` (`purchasing.supplier-quotes.read`): taslak veya istenmiş. Başlık "Teklif talebi" (teklif son tarihi ile).
- `dispatch` (`external.dispatches.read`): açık gönderim. Parça / revizyon, proses ve standart, dönüş tarihi, malzeme kaynağı, irsaliye, sipariş no, sipariş notu.

Kurallar:
- Alıcı yalnız tedarikçinin cari kartındaki e-postalı ilgili kişilerden (`EMAIL_RECIPIENT_NOT_CONTACT`). Kişi yoksa önizleme boş alıcı listesi döner.
- İçerik: fiyat ve müşteri adı / kodu yok; HTML kaçışlı; PDF eki yok (tedarikçi formu ekrandan yazdırılır).
- Önizleme özeti (belge içeriği + alıcı + gönderen) gönderimde yeniden hesaplanır; değiştiyse `EMAIL_PREVIEW_CHANGED`.
- Gönderim teklif e-postasıyla aynı üç aşamadır: kayıt (`pending`) COMMIT → Brevo çağrısı transaction dışında → sonuç (`accepted` / `failed` / `unknown`) ve audit.
  Belirsiz sonuç otomatik tekrarlanmaz. Aynı belge + alıcı için bekleyen / belirsiz gönderim varken yenisi yok (`EMAIL_ALREADY_PENDING`); 5 dakikada 3 başarısızlıktan sonra `EMAIL_RETRY_LIMIT`.
- Aynı kullanıcı + Idempotency-Key: kayıtlı sonuç döner (`Idempotency-Replayed`), sağlayıcı yeniden çağrılmaz; farklı içerikle aynı anahtar `EMAIL_KEY_CONFLICT`.
- 15 dakikadan eski `pending` / `unknown` gönderim elle sonuçlandırılır: "gitti" (Brevo mesaj no zorunlu) veya "gitmedi"; gerekçe zorunlu.
- Brevo ayarlı değilse geçmiş `enabled:false` döner, gönderim `MAIL_NOT_CONFIGURED` (503).

Audit: `external.process-email.requested|result|resolved`.

## Ekran
- Üretim → Dış proses → **Siparişler** sekmesi (durum filtresi; kalem başına sipariş / gönderilen / dönen / kalan / termin).
- **Tedarikçiye e-posta** bölümü: satın alma siparişi ayrıntısı (onaylı / gönderilmiş), teklif karşılaştırmasında teklif başına "E-posta", açık gönderimin ayrıntısı.
  Alıcı seçimi, konu ve metin önizlemesi, gönder, geçmiş, belirsiz gönderimi sonuçlandırma.

## Testler
- `tests/unit/process-emails.test.js`: belge türleri / durumlar, şablon (HTML kaçışı, boş alan yok), gönderim girdisi.
- `tests/integration/external-orders-emails.test.js`: migration / izin / foundation; dış proses siparişi görünümü (yalnız ilgili kalemler, fiyat yok, gönderilen / kalan,
  filtreler, izin); proses türü yönlendirmesi; e-posta önizleme (alıcılar, fiyat ve müşteri yok), taslak sipariş reddi, kişisiz tedarikçi, özet değişimi, tekrar istek
  (sağlayıcı bir kez), anahtar çakışması, belge okuma izni; başarısız / belirsiz sonuç, bekleyen gönderim engeli, deneme sınırı, eşzamanlı elle sonuçlandırma;
  teklif talebi (istendi sonrası özet değişir) ve gönderim e-postası.
