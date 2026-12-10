# Muhasebe ve cari

Durum:
- `parties` (cari) **UYGULANDI** (Adım 07, 3 Kasım 2026).
- Diğer bütün muhasebe kaynakları **PLANLANDI**; uçları 501 döner (Q10, B24).

Schema: `accounting`.

## parties (ortak ticari taraf, K-021)
Müşteri (`sales.customers`) ve ileride tedarikçi (`purchasing.suppliers`) bu tarafın profilleridir; bir firma iki rolü birden taşıyabilir.

| Uç | İzin |
|---|---|
| `GET /api/v1/accounting/parties` (`q`, `active`, `kind`, `limit`, `offset`) | `accounting.parties.read` |
| `GET /api/v1/accounting/parties/:id` | `accounting.parties.read` |
| `POST /api/v1/accounting/parties` | `accounting.parties.create` |
| `POST /api/v1/accounting/parties/:id/actions/update` | `accounting.parties.update` |

Kurallar:
- **Vergi no:**
  - İsteğe bağlıdır; boşluk, nokta ve tire atılır.
  - Girildiyse ülke + vergi no tekildir (409 `TAX_ID_TAKEN`; eşzamanlı yarışta DB kısmi UNIQUE indeksi korur).
  - TR'de şirket 10 hane (VKN), şahıs 11 hane (TCKN). Kural DB'de de CHECK olarak var.
- **Adres ve yetkili listeleri:**
  - Güncellemede tam liste olarak verilir: `id`'li satır güncellenir, `id`'siz eklenir, listede olmayan silinir.
  - Her biri en çok 20 satır. Başka tarafın satır kimliği 422 (`UNKNOWN_ADDRESS` / `UNKNOWN_CONTACT`).
- **Kişisel veri:**
  - Yetkili ad, e-posta ve telefonu yalnız ayrıntıda döner.
  - Şahıs tarafın kimlik numarası listede `null` gelir, ayrıntıda görünür.
  - Okumalar `access_logs`'a yazılmaz (A-009, Q12 açık).
- **Vergi dairesi** (`tax_office`, Adım 08) isteğe bağlıdır; teklif çıktısına basılır.
- **Silme yok:** Taraf `active=false` ile pasife alınır.
- **Komutlar:** `Idempotency-Key`, iyimser kilit (409 `VERSION_CONFLICT`) ve audit. Alan, adres ve yetkili değişikliklerinin her biri ayrı audit kaydıdır.
- **Diğer modüllerin erişimi:** `index.js` → `buildPartyOperations(db)`, çağıranın transaction'ında `get` / `create` / `update` sağlar. Doğrulayıcılar (`partyCreateInput`, `partyUpdateInput`) ve `presentParty` de buradan açılır.

## Genel
İş kuralları için docs/v3/module-guide.md; eylem/izinler için contract.json; tablo alan ve FK için docs/v3/catalogs/tables.json.
