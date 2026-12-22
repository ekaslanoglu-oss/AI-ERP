# Adım 26 — Tedarikçi teklifleri: istek, cevap, karşılaştırma, siparişe çevirme (K-112)
18 Aralık 2026 • Durum: **uygulandı** (kod + Neon test branch'inde `neondb_test` entegrasyon testi). Canlı Neon'a migration `20261218000100-supplier-quotes`
gönderimden önce uygulanır.

Kaynak: ADMASOL kod ve modül incelemesi, Paket 07 ("Tedarikçi teklifleri"; model ve uçlar taslaktı, 501). İş kuralları kullanıcıya soruldu.

## Kararlar (18 Aralık 2026, kullanıcı)
- **Fiyat tedarikçiden gelince girilir**: teklif isteği fiyatsızdır; fiyat tedarikçinin cevabıyla kaydedilir.
- **Akış**: talep → teklif isteği → cevap → karşılaştırma → siparişe çevir.
- **Bütün kalem türleri**: malzeme, hazır parça, fason, dış proses, hizmet (K-111 ile aynı kurallar).
- **Siparişe fiyat yazılmaz** (K-110 korunur): sipariş teklife bağlanır, fiyat teklifte kalır; gerçekleşen fiyat yine teslimden sonra `set-prices` ile.
- **Seçim teklifin tamamı içindir**; seçilince gruptaki diğer açık teklifler "seçilmedi" olur.
- **Talep birden çok teklif isteğinde olabilir**; siparişe çevrilince mevcut kuralla tek siparişe bağlanır.

## Akış
1. **Teklif iste** (talepleri işaretleyip "Seçilenlerle teklif iste" veya "+ Teklif iste"): kalemler sipariş formuyla aynı editörde; 1–10 tedarikçi, cevap için son
   tarih, not. Her tedarikçiye ayrı teklif `TT-2026-0001`, `-0002`…; hepsinin `group_no`'su ilk teklifin numarası. Tedarikçi onayı aranmaz (etkin olmalı).
   Etkin bir sipariş kalemine bağlı talep konmaz (`PURCHASE_REQUEST_ON_ORDER`).
2. **Teklif talebi formu**: FRM-05 düzeni, "Teklif talebi" başlığı, fiyat / tutar basılmaz; cevap son tarihi özel şartlarda.
3. **İstendi**: istek tarihi (ileri tarih olamaz, cevap son tarihinden sonra olamaz).
4. **Cevabı gir / düzelt**: para birimi (TRY/USD/EUR), tedarikçi teklif no, geçerlilik (istek tarihinden önce olamaz), ödeme / teslim şartı; her kalem için birim fiyat
   (boş = teklif yok, 0 = bedelsiz) ve teslim süresi (gün). En az bir kalem fiyatlı. Düzeltmede eski ve yeni fiyatlar audit'te.
5. **Karşılaştırma**: kalem × tedarikçi tablosu; birim fiyat, tutar, teslim süresi, toplam, en geç teslim, şartlar. Aynı para birimindeki cevaplarda en düşük birim
   fiyat ve toplam işaretlenir (farklı para biriminde işaretlenmez). Cevap gecikmesi ve süresi dolmuş teklif gösterilir.
6. **Seç → sipariş**: cevaplanmış, geçerliliği geçmemiş teklif; grubun bütün teklifleri `ORDER BY id FOR UPDATE` ile kilitlenir (aynı anda iki seçimde tek kazanan,
   diğeri `SUPPLIER_QUOTE_GROUP_CLOSED`). Teklif verilen kalemlerle taslak SAS siparişi açılır (fiyatsız; para birimi, teklif no, ödeme / teslim şartı, not
   tekliften; talep bağı korunur), teklif "seçildi" + `order_id`, diğer açık teklifler "seçilmedi" (gerekçe: "TT-… seçildi (SAS-…)"). Sipariş bundan sonra
   normal akışta (onay → gönderim → mal kabul).
7. **İptal**: hazırlanıyor / istendi / cevaplandı teklif gerekçeyle; grubun diğerleri etkilenmez.
8. **Tedarikçi ekle**: gruba aynı kalemlerle yeni taslak (seçim yapılmışsa veya tedarikçinin gruptaki teklifi iptal dışındaysa reddedilir).

## Uçlar (`/api/v1/purchasing/supplier-quotes`)
| Uç | İzin |
|---|---|
| `GET /` (`status`: active (varsayılan) / durum / all, `supplier_id`, `group`, sayfalı) | `purchasing.supplier-quotes.read` |
| `GET /compare?group=TT-…`, `GET /:id`, `GET /:id/document` | `purchasing.supplier-quotes.read` |
| `POST /` `{supplier_ids, reply_by, notes, lines}` | `purchasing.supplier-quotes.create` |
| `POST /:id/actions/add-supplier` `{supplier_id}` | `purchasing.supplier-quotes.create` |
| `POST /:id/actions/request` `{version, requested_on}` | `purchasing.supplier-quotes.create` |
| `POST /:id/actions/answer` `{version, currency, supplier_reference, valid_until, payment_terms, delivery_terms, lines:[{id, unit_price, lead_days}]}` | `purchasing.supplier-quotes.create` |
| `POST /:id/actions/select` `{version}` | `purchasing.supplier-quotes.select` + `purchasing.orders.create` |
| `POST /:id/actions/cancel` `{version, reason}` | `purchasing.supplier-quotes.create` |

Komutlar Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir (`purchasing.supplier-quote.created|requested|answered|answer-corrected|selected|not-selected|cancelled`;
seçimde ayrıca `purchasing.order.created`, `after.supplier_quote`). Yanıtlar kısa (kimlik, numara, durum, sürüm; seçimde sipariş kimliği / numarası).

## Veri
- `purchasing.supplier_quotes`: durum `draft|requested|answered|selected|not_selected|cancelled`; istek / cevap / seçim / kapanış alanları CHECK ile tutarlı;
  `order_id` tekil (bir sipariş tek tekliften).
- `purchasing.supplier_quote_lines`: `kind_fields` CHECK sipariş kalemiyle aynı; `unit_price` / `lead_days` cevapta.
- Siparişler tablosu değişmedi; sipariş ayrıntısı `supplier_quote` (`supplier_quotes.order_id` üzerinden) döner.

## Bilinen sınırlar
- Sipariş sonradan iptal edilirse teklif "seçildi" kalır; yeniden fiyat için yeni teklif isteği açılır.
- Teklif kalemleri açıldıktan sonra değişmez; değişiklik için iptal + yeni istek.
- Teklif talebi e-postayla gönderilmez (form basılır / PDF alınır).

## Testler
- `tests/unit/supplier-quotes.test.js`: numara, istek ve cevap girdisi kuralları.
- `tests/integration/supplier-quotes.test.js` (`neondb_test`, 8/8): migration / izin / foundation; gruplu oluşturma, kalem kuralları, etkin siparişteki talep, tekrar istek;
  tedarikçi ekleme, istek tarihi kuralları, fiyatsız form; cevap, düzeltme (audit), geçerlilik; karşılaştırma toplamları ve süresi dolan; izinler (okuma, seçim için iki izin);
  süresi dolan seçilemez, **eşzamanlı iki seçimde tek sipariş**, diğerleri "seçilmedi", siparişte fiyat yok, talep bağı; iptal ve seçimin tekrar isteği.
- `external.test.js` ve `supplier-evaluations.test.js`'teki 501 denetimi `/purchasing/goods-receipts`'e taşındı.
