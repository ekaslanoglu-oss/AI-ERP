# Müşteri, teklif, sipariş, sevkiyat

Durum:
- `customers`, `customer-requirements` **UYGULANDI** (Adım 07, 3 Kasım 2026).
- `quotes` **PLANLANDI**; V1 kapsamında, siparişten önce gelir (K-031).
- `orders`, `shipments`, `returns` **PLANLANDI**; uçları 501 döner.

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

## Genel
İş kuralları için docs/v3/module-guide.md; eylem/izinler için contract.json; tablo alan ve FK için docs/v3/catalogs/tables.json.
