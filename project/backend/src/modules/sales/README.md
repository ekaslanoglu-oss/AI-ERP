# Müşteri, teklif, sipariş, sevkiyat

Durum:
- `customers`, `customer-requirements` **UYGULANDI** (Adım 07, 3 Kasım 2026).
- `quotes` **UYGULANDI** (Adım 08, 5 Kasım 2026; K-031). Kopyalama ve siparişe dönüşüm Adım 09'da.
- `orders` **UYGULANDI** (Adım 09, 9 Kasım 2026): yalnız kabul edilmiş tekliften (`POST /quotes/:id/actions/convert-to-order`), müşteri PO ile; onayda parça kartı ve iş emirleri production işlemleriyle açılır. Ayrıntı: `docs/implementation/009-siparis.md`.
- `shipments` **UYGULANDI** (Adım 12), `returns` **UYGULANDI** (K-115).
- Teklif e-postası **UYGULANDI**: `quote-mail.*` (dondurulmuş sürümün PDF'i; gönderim geçmişi; belirsiz sonucun elle çözülmesi).

Schema: `sales`.

## customers
| Uç | İzin |
|---|---|
| `GET /api/v1/sales/customers` (`q`: kod/unvan/vergi no, `active`, `limit`, `offset`) | `sales.customers.read` |
| `GET /api/v1/sales/customers/code-preview?legal_name=…` veya `?prefix=ASE` | `sales.customers.create` |
| `GET /api/v1/sales/customers/:id` (taraf, adresler, yetkililer, şartlar) | `sales.customers.read` |
| `POST /api/v1/sales/customers` | `sales.customers.create` |
| `POST /api/v1/sales/customers/:id/actions/update` | `sales.customers.update` |

Kurallar:
- **Müşteri kodu `ASE-001` biçimindedir** (karar 2 Kasım 2026):
  - Ön ek 3 harftir. Verilmezse unvandan önerilir: Türkçe harfler çevrilir, sondaki A.Ş./Ltd./Şti./San./Tic. vb. ekler atlanır.
  - Sıra numarası ön ek başına `core.number_counters`'tan iş transaction'ında alınır. Geri alınan işlem numara harcamaz.
  - Kod değişmez. Ön izleme kesin numara değildir.
- **Oluşturma tek komuttur:** yeni taraf (`party`) **veya** var olan `party_id`.
  - Taraf, kod, profil ve audit aynı transaction'dadır.
  - Bir tarafın tek müşteri profili olur (409 `PARTY_ALREADY_CUSTOMER`); pasif tarafa profil açılmaz (422 `PARTY_INACTIVE`).
  - Varsayılanlar: ödeme vadesi 30 gün, ülke TR.
- **Güncelleme:** gövde `{version, payment_term_days?, party?: {version, …}}`.
  - Müşteri ve taraf sürümü ayrı kontrol edilir; taraf başka uçtan değiştiyse eski ekran onu ezemez.
  - Pasife alma `party.active=false` ile yapılır.
  - Müşteri izni bu birleşik komutu kapsar; ayrıca `accounting.parties.*` izni gerekmez.

## customer-requirements
| Uç | İzin |
|---|---|
| `GET /api/v1/sales/customer-requirements` (`customer_id`, `active`) ve `/:id` | `sales.customer-requirements.read` |
| `POST /api/v1/sales/customer-requirements` | `sales.customer-requirements.create` |
| `POST /api/v1/sales/customer-requirements/:id/actions/update` (açıklama, zorunluluk, etkinlik) | `sales.customer-requirements.update` |

Şart kodu müşteri içinde tekildir (409 `REQUIREMENT_CODE_TAKEN`) ve değişmez. Şartlar silinmez, pasife alınır.

## quotes (teklif)
| Uç | İzin |
|---|---|
| `GET /api/v1/sales/quotes` (`q`: numara/müşteri/talep no, `customer_id`, `status`, `year`, sayfalama) | `sales.quotes.read` |
| `GET /api/v1/sales/quotes/:id` (kalemler; maliyet alanları yalnız `sales.quotes.costing` ile) | `sales.quotes.read` |
| `GET /api/v1/sales/quotes/:id/revisions` ve `/revisions/:revision` (dondurulmuş sürüm ve belgesi) | `sales.quotes.read` |
| `GET /api/v1/sales/quotes/:id/document` (taslakta canlı ön izleme, diğer durumlarda son gönderilen sürüm) | `sales.quotes.read` |
| `POST /api/v1/sales/quotes` (taslak; `customer_id` zorunlu) | `sales.quotes.create` |
| `POST /api/v1/sales/quotes/:id/actions/update` (yalnız taslak; tam belge + kalemlerin tam listesi) | `sales.quotes.update` |
| `POST …/actions/send` · `revise` · `accept` · `reject` · `cancel` | `sales.quotes.<eylem>` |

Kurallar:
- **Numara:** müşteri kodu ön eki + yıl + ön ek başına 4 haneli sıra (`ABC20260001`), `core.number_counters` kind `sales.quote:ABC`, yıl İstanbul gününe göre. Oluşturulunca verilir, değişmez. Çıktıda revizyon ve kalem sayısı eklenir: `ABC20260001-R1-9KLM`.
- **Durumlar:** `draft` → `sent` → `accepted` / `rejected`; `sent`/`rejected` → revize → `draft` (revizyon +1); `draft`/`sent` → `cancelled`. İç onay yok. Yalnız taslak düzenlenir (409 `QUOTE_NOT_EDITABLE`); izinsiz geçiş 409 `INVALID_QUOTE_STATUS`.
- **Gönderim:** en az bir kalem, her fiyat > 0, firma profili ve teklif para biriminin banka hesabı gerekir. Teklif tarihi o gün (İstanbul), geçerlilik bitişi tarih + gün. Başlık, kalemler, müşteri (adres, vergi dairesi), firma profili ve banka hesabı `sales.quote_revisions`'a değiştirilemez olarak yazılır.
- **Süre dolma** ayrı durum değildir: `sent` ve `valid_until` geçmişse `display_status = expired`; kabul 422 `QUOTE_EXPIRED`.
- **Fiyat oluşturma (isteğe bağlı):** kalem başına maliyet satırları (`setup` / `machining` / `material` / `external_process` / `tooling` / `overhead` / `other`; adet başı, parti veya — yalnız genel giderde — yüzde) ve kâr oranı. Birim maliyet = (adet başı + parti / adet) × (1 + genel gider % / 100); önerilen fiyat = round(birim maliyet × (1 + kâr/100), 2). `price_source = calculated` kalemde fiyatı sunucu hesaplar.
- **Maliyet izni** (`sales.quotes.costing`) yoksa maliyet alanları dönmez, gönderilemez (403 `COSTING_FORBIDDEN`) ve mevcutları korunur.
- **Para/miktar** string ondalıktır (float reddedilir); hesaplar PostgreSQL `NUMERIC` ile. Komut yanıtı kısadır (`{item:{id,number,revision,status,version}}`); ayrıntı GET ile okunur.
- Kalem sınırı 100, maliyet satırı sınırı kalem başına 20. Müşteri yetkilisi teklife kopyalanır (FK yok).

## Genel
İş kuralları için docs/v3/module-guide.md; eylem/izinler için contract.json; tablo alan ve FK için docs/v3/catalogs/tables.json.
