# 26 Aralık 2026 — Kritik ölçü takibi ve kritik parça (K-145, Adım 57)
Migration `20261226000700-critical-measurements` (canlı Neon'a uygulanmadı). Ayrıntı: `../implementation/057-kritik-olcu-takibi.md`.

# 26 Aralık 2026 — Satın almada kalite şartları (K-144, Adım 56)
Migration `20261226000600-purchase-quality-requirements` (canlı Neon'a uygulanmadı). Ayrıntı: `../implementation/056-satin-almada-kalite-sartlari.md`.

# 26 Aralık 2026 — Taranmış resimden ölçü okuma (K-143, Adım 55)
Balon listesinde taranmış PDF tarayıcıda okunur; her ölçü tek tek onaylanır. Migration yok. Ayrıntı: `../implementation/055-taranmis-resimden-olcu.md`.

# 26 Aralık 2026 — Müşteri şikâyetleri (K-142, Adım 54)
Migration `20261226000500-customer-complaints` (canlı Neon'a uygulanmadı). Ayrıntı: `../implementation/054-musteri-sikayetleri.md`.

# 26 Aralık 2026 — Eğitim kayıtları (K-140, Adım 53)
Migration `20261226000300-trainings`, `20261226000400-training-documents` (belge, K-141) (canlı Neon'a uygulanmadı). Ayrıntı: `../implementation/053-egitim-kayitlari.md`.

# 26 Aralık 2026 — Sistem ayarları (K-139, Adım 52)
Migration `20261226000200-app-settings` (canlı Neon'a uygulanmadı). Ayrıntı: `../implementation/052-sistem-ayarlari.md`.

# 26 Aralık 2026 — Görünüm (K-138, Adım 51)
Yumuşatılmış arka plan, işine göre buton renkleri, bütün "Yenile" butonlarında geri bildirim, Hesabım'da üç alt başlık (Hesap bilgileri, Erişim izinlerim, Şifre ve güvenlik), parola değiştirmede Caps Lock göstergesi, sabit yazıda imleç yok. Migration yok.

# 26 Aralık 2026 — Raporlar (K-137, Adım 50; sütunlar bekliyor)
Migration `20261226000100-report-permissions` (yalnız iki izin; canlı Neon'a uygulanmadı). Beş rapor çalışıyor; elle hazırlanan raporlar 29 Aralık'ta gelince sütunlar onlara göre gözden geçirilecek. Ayrıntı: `../implementation/050-raporlar.md`.

# 25 Aralık 2026 — Adım atlama (K-136, Adım 49)
Migration `20261225000600-operation-skips` (canlı Neon'a uygulanmadı). Ayrıntı: `../implementation/049-adim-atlama.md`.

# 25 Aralık 2026 — Genel arama (K-135, Adım 48)
Migration yok. Ayrıntı: `../implementation/048-genel-arama.md`. 38 entegrasyon dosyası, birim, ekran ve uçtan uca testler geçti; tarayıcıda denendi.

# 25 Aralık 2026 — Bildirimler (K-134, Adım 47)
Migration `20261225000500-notification-reads` (`core.notification_reads`). Ayrıntı: `../implementation/047-bildirimler.md`. 37 entegrasyon dosyası, birim, ekran ve uçtan uca testler geçti; zil tarayıcıda denendi. Canlı Neon'a uygulanmadı.

# 25 Aralık 2026 — Kod incelemesi kapanışı (Adım 46)

Teklif e-postası, ana sayfa sayıları ve tarayıcı akışı testleri; şüpheli malzeme listesinde süzgeç düzeltmesi; işi başka dosyada yapılmış 133 boş taslak silindi. Ayrıntı: `docs/implementation/046-kod-incelemesi-kapanisi.md`. Migration yok.

# 25 Aralık 2026 — Kalite hedefleri (K-133, Adım 45)
Migration `20261225000400-quality-objectives` (`quality.objectives`, `objective_checks`, `objective_misses`, `corrective_actions.objective_miss_id`). Ayrıntı: `../implementation/045-kalite-hedefleri.md`. 35 entegrasyon dosyası, birim ve ekran testleri geçti; akış tarayıcıda denendi. Canlı Neon'a uygulanmadı.

# 25 Aralık 2026 — Bitmiş ürün deposu ve fazla üretim (K-132, Adım 44)
Migration `20261225000300-finished-goods` (`stock.finished_lots`, `stock.finished_requests`, `operation_entries.extra_quantity`). Ayrıntı: `../implementation/044-bitmis-urun-deposu.md`. 34 entegrasyon dosyası, birim ve ekran testleri geçti; akış tarayıcıda denendi. Canlı Neon'a uygulanmadı.

# 25 Aralık 2026 — Denetim dosyaları ve ana ekran bölümü (K-131)
Migration `20261225000200-audit-files` (`quality.audit_files`). `quality/audits.js` (`add-file`, `remove-file`, `status=attention`), ortak `file-picker.jsx`. CMM sütun eşleme ekranı "CMM rapor ayarı" adıyla Tanımlar altında.

# 25 Aralık 2026 — Adım 43: Doküman yönetimi (K-130)
Migration `20261225000100-documents`. `quality/documents.js`, `files/store.js` (`FILE_STORAGE_DIR`). Ekran Kalite → Dokümanlar; parça, iş emri, atölye, müşteri, Kalite ana ekranı ve YGG bağlantıları. Kalite 501'i: yalnız `inspections`. Ayrıntı: [043](../implementation/043-dokuman-yonetimi.md).

# 25 Aralık 2026 — Hazır stok türleri silinebilir (K-129)
Migration yok. `stock/item-kinds.js`: kartı olmayan hazır tür silinir. `stock/tools.js` ve plan kopyalama, takımı sabit anahtar yerine türün kullanımından (`usage='tool'`) tanır; lot yanıtında `item.kind_usage`.
Testler: `tests/integration/stock.test.js`, birim `tools`.

# 24 Aralık 2026 — Adım 42: Şüpheli malzeme (K-128)
Migration `20261224000100-suspect-material`: `quality.suspect_material_cases` (`SML-YYYY-NNNN`), `suspect_material_clearances`, `suspect_material_notifications`; `stock.lots` GKK öncesi de kilitlenebilir; izinler `quality.suspect-material.read|create|decide`.
`quality/suspect-material.js` (`/quality/suspect-material`: liste, `options`, ayrıntı, açma, `decide`, `clear-work-order`, `notify`); sevkiyat kapısı `buildSuspectMaterialGate` (kalite onayı ve sevk, `SUSPECT_MATERIAL`); hurda `scrapLot`. Ekran Kalite → Şüpheli malzeme. Kalite 501'leri: `documents`, `inspections`.
Düzeltme: hazır gelen parçada depodayken reddedilen adet artık sevk edilebilir sayılmaz. Ayrıntı: [042](../implementation/042-supheli-malzeme.md).

# 22 Aralık 2026 — Adım 39: Hurda (K-125)
Migration `20261222000300-scrap`: `quality.scrap_records` (`HRD-YYYY-NNNN`), `quality.scrap_sales` (`HST-YYYY-NNNN`); `stock.movements` 'scrap' türü; izinler `quality.scrap.read|manage|sales`.
`quality/scrap.js` (`/quality/scrap`: liste, `options`, `lots`, `report`, `sales` (liste / kayıt / iptal), ayrıntı, stoktan hurda, hurda alanı, imha, maliyet). UYG hurda kararı ve yeniden işlem reddi `scrapFromNonconformance` ile kayıt açar (`nonconformances.js`). Ekran Kalite → Hurda (kayıtlar, satışlar, rapor); stok hareket defterinde "Hurda".
Testler: `tests/integration/scrap.test.js`, birim `scrap`. 501 denetimleri `/quality/suspect-material`'e alındı. Ayrıntı: [039](../implementation/039-hurda.md).

# 22 Aralık 2026 — Adım 38: Risk ve fırsat kaydı (K-124)
Migration `20261222000200-risks`: `quality.risks` (`RSK-YYYY-NNNN`), `quality.risk_reviews` (değiştirilemez), `quality.risk_actions`; `quality.corrective_actions.risk_action_id` (DÖF kaynağı 'risk'); izinler `quality.risks.read|manage|close`.
`quality/risks.js` (`/quality/risks`: liste (seviye, tür, kaynak, geciken süzgeçleri), `summary`, `staff`, ayrıntı, ekle, düzelt, gözden geçir, önlem ekle / düzelt / tamamla, kapat). Önlemden DÖF; DÖF kapanınca önlem tamamlanır (`closeRiskActionByCapa`). YGG rakamlarına `risks` özeti (`riskSummary`). Ekran Kalite → Risk ve fırsatlar.
Testler: `tests/integration/risks.test.js`, birim `risks`. `quality-audits` / `management-reviews` son 501 denetimi `/quality/scrap`'e alındı. Ayrıntı: [038](../implementation/038-risk-kaydi.md).

# 22 Aralık 2026 — Adım 37: Yönetim gözden geçirmesi (K-123)
Migration `20261222000100-management-reviews`: `quality.management_reviews` (`YGG-YYYY-NNNN`), `quality.management_review_participants`, `quality.management_review_actions`; `quality.corrective_actions.management_review_action_id` (DÖF kaynağı 'management_review'); izinler `quality.management-reviews.read|create|record|close`.
`quality/management-reviews.js` (`/quality/management-reviews`: liste, `actions` (bütün kararlar, gecikmiş süzgeci), `staff`, ayrıntı, planla, düzelt, iptal, yorum kaydet, yapıldı, karar ekle / düzelt / tamamla, kapat). Rakamlar `computeFigures` (planlıyken canlı, yapıldıda `figures`'a dondurulur). Karardan DÖF; DÖF kapanınca karar tamamlanır (`closeActionByCapa`). Komut yanıtı kısa (kimlik, durum, sürüm). Ekran: Kalite → "Yönetim gözden geçirmesi"; DÖF ekranında kaynak YGG kararı.
Testler: `tests/integration/management-reviews.test.js`, birim `management-reviews`. `quality-audits.test.js` son 501 denetimi `/quality/risks`'e alındı (holds K-121'de uygulandı). Ayrıntı: [037](../implementation/037-yonetim-gozden-gecirmesi.md).

# 21 Aralık 2026 — Adım 36: Müşteri / denetçi muayenesi (K-122)
Migration `20261221000100-customer-inspection`: `sales.order_lines.customer_inspection_required`; `sales.shipments.presented_quantity|rejected_quantity|nonconformance_id`; `sales.shipment_measurements`; UYG kaynağı 'customer_inspection'. İzin eklenmedi.
`sales/shipments.js`: denetim örnek parça ölçüleri ve reddedilen adet alır, reddedilen adet için UYG açar (sağlamdan düşer; kabulde sevk adedi azalır); şartsız kalemde kalite onaylı sevkiyat doğrudan sevk edilir, şartlıda `INSPECTION_REQUIRED`. Ayrıntıda muayene formu balonları ve kaydedilen ölçüler. Ekran: Siparişler (kalem kutusu), Sevkiyat (muayene formu).
Testler: `tests/integration/customer-inspection.test.js`, birim `customer-inspection`. Ayrıntı: [036](../implementation/036-musteri-muayenesi.md).

# 19 Aralık 2026 — Adım 35: Kalite blokajı (K-121)
Migration `20261219000400-quality-holds`: `quality.quality_holds` (`BLK-YYYY-NNNN`); `stock.lots.status` 'held'; `stock.wip_lots.rejected_quantity`; UYG kaynağı 'quality_hold'; izinler `quality.holds.read|create|release`.
`quality/holds.js` (`/quality/holds`: liste, adaylar, ayrıntı, kilitle, karar). Lot blokajında lot serbest değildir (çıkış / ayırma yok); yarı mamul blokajında üretime verilmez (`QUALITY_HOLD`); sevk blokajında adet sevk edilebilirden düşer (production `shippableTotals`). Red: lot reddedilir (açık ayırma varsa `LOT_RESERVED`); yarı mamul / sevkte hatalı adet için UYG açılır, adet sağlamdan düşer (`computeFlow`). Ekran: Kalite → "Kalite blokajları"; Depo ekranında lot durumu ve yarı mamul rozeti.
Testler: `tests/integration/quality-holds.test.js`, birim `quality-holds`. Ayrıntı: [035](../implementation/035-kalite-blokaji.md).

# 19 Aralık 2026 — Adım 34: CMM sütun eşleme (K-120)
Migration `20261219000300-column-mappings`: `quality.column_mappings`; izinler `quality.column-mappings.read|manage`.
`quality/column-mappings.js` (`/quality/column-mappings`: liste, ayrıntı, ekle, düzenle / pasife al). Atölye personel listesi etkin şablonları taşır (`cmm_mappings`). Tablet: ilk parça ölçümü ve adet kaydında "CMM raporundan doldur" (CSV / TXT dosyası ya da Excel'den yapıştırma, tarayıcıda okunur, sunucuya gitmez; balon no'dan eşleşir; bir rapor bir parça). Ekran: Kalite → "CMM sütun eşleme" (örnek raporla deneme).
Testler: `tests/integration/column-mappings.test.js`, birim `column-mappings`; frontend `tests/cmm-import.test.js`. Ayrıntı: [034](../implementation/034-cmm-sutun-esleme.md).

# 19 Aralık 2026 — Adım 33: CMM programları (K-119)
Migration `20261219000200-cmm-programs`: `quality.cmm_programs`; izinler `quality.cmm-programs.read|manage`.
`quality/cmm-programs.js` (`/quality/cmm-programs`: liste, seçenekler, ayrıntı, kaydet, düzelt, geçersiz yap). Atölye: adında "CMM" geçen kontrol adımı, parça revizyonunun geçerli programı yoksa başlamaz (`CMM_PROGRAM_MISSING`). Takip tablosu "CMM programlama" sütunu dolar. Dosya yükleme yok (Q08 bekliyor). Ekran: Kalite → "CMM programları".
Testler: `tests/integration/cmm-programs.test.js`, birim `cmm-programs`, `tracking`. Ayrıntı: [033](../implementation/033-cmm-programlari.md).

# 19 Aralık 2026 — Adım 32: İç ve dış denetimler (K-118)
Migration `20261219000100-quality-audits`: `quality.audits`, `quality.audit_findings`; `quality.corrective_actions.audit_finding_id` (DÖF kaynağı UYG ya da bulgu); izinler `quality.audits.read|create|record-finding|close`.
`quality/audits.js` (`/quality/audits`: liste, denetçi seçenekleri, ayrıntı, planla / düzelt / iptal, yapıldı, bulgu ekle / düzelt / notla kapat, kapat). DÖF bulgudan açılır (`audit_finding_id`), kapanınca bulgu kapanır. Ekran: Kalite → "Denetimler".
Testler: `tests/integration/quality-audits.test.js`, birim `quality-audits`, `corrective-actions`. Ayrıntı: [032](../implementation/032-denetimler.md).

# 18 Aralık 2026 — Adım 31: Personel yetkinlikleri, duruş / hurda nedenleri (K-117)
Migration `20261218000600-skills-reasons`: `system.operator_skills`, `system.downtime_reasons`, `system.scrap_reasons`; `quality.nonconformances.reason_id`, `system.maintenance_orders.downtime_reason_id`; izinler `users.skills.read|manage`, `settings.definitions.read|update`.
`users/skills.js` (`/users/skills`: liste + süre durumu, ekle, güncelle, geri al); atölye personel listesinde yetkinlikler ve hurda nedenleri (tablette uyarı, işlem durmaz). `/settings/definitions/downtime-reasons|scrap-reasons`; UYG kararında `reason_id`, arıza bildiriminde `downtime_reason_id`.
`/settings/settings` ve `/settings/retention-policies` bilinçli olarak 501 (kullanıcı: gerek yok). Ekran: Tanımlar → "Personel yetkinlikleri", "Duruş nedenleri", "Hurda nedenleri".
Testler: `tests/integration/shop-floor.test.js` (K-117 alt testi). Ayrıntı: [031](../implementation/031-yetkinlik-neden-listeleri.md).

# 18 Aralık 2026 — Adım 30: Parça revizyonu, standart rota, reçete (K-116)
Migration `20261218000500-part-revisions-routings-boms`: `production.part_revisions` durum (taslak / yayında / geçersiz); `production.routings`, `production.boms`, `production.bom_lines`; izinler `production.part-revisions.manage`, `production.routings.manage`, `production.boms.manage`.
`production/engineering.js`: revizyon aç / düzenle / yayınla (öncekini geçersiz kılar) / geçersiz kıl; rota (iş emri planından kopya) ve reçete; `GET /work-orders/:id/material-requirements`. Şablon kaynağı `source=routing`. Taslak / geçersiz revizyonla sipariş onaylanmaz.
`/part-revisions`, `/routings`, `/boms` 501'den çıktı; `/operations` atla / aktar 501 (Q15). Ekran: Tanımlar → "Revizyon, rota, reçete"; iş emri planında standart rota ve malzeme ihtiyacı.
Testler: `tests/unit/part-engineering.test.js`, `tests/integration/shop-floor.test.js` (K-116 alt testi). Ayrıntı: [030](../implementation/030-parca-revizyon-rota-recete.md).

# 18 Aralık 2026 — Adım 29: Müşteri iadesi (K-115)
Migration `20261218000400-sales-returns`: `sales.returns`; `quality.nonconformances` kaynağına `customer_return`; izinler `sales.returns.read|create|receive`.
`sales/returns.js`: liste, ayrıntı, `GET /sales/returns/shipments` (iade edilebilir sevkiyatlar), kayıt, `receive` (UYG açar, satırı yeniden açar), `close`, `cancel`; `/sales/returns` 501'den çıktı.
`production` `buildShippingOperations().returnStep`. Ekran: Kalite → "Müşteri iadeleri". Testler: `tests/integration/shop-floor.test.js` (iade alt testi).
Ayrıntı: [029](../implementation/029-musteri-iadesi.md).

# 18 Aralık 2026 — Adım 28: Dış proses siparişleri, proses türleri, tedarikçiye e-posta (K-114)
`/external/orders` (+ `/:id`): fason / dış proses / hazır parça kalemli SAS siparişleri, fiyatsız (`purchasing` `buildExternalOrderReader`). `/external/process-types`: settings servisi
(`buildProcessTypesService`). Migration `20261218000300-supplier-emails`: `external.process_emails`; izinler `external.emails.read|send`. `external/process-emails.js`:
`GET /external/emails` (belge geçmişi), `GET /external/emails/preview`, `POST /external/emails`, `POST /external/emails/:id/actions/resolve`. `/external/unmatched-emails` 501 (Q11).
Ekran: Dış proses → "Siparişler" sekmesi; sipariş ayrıntısı, teklif karşılaştırması ve gönderim ayrıntısında "Tedarikçiye e-posta". Testler: `tests/unit/process-emails.test.js`,
`tests/integration/external-orders-emails.test.js`. Ayrıntı: [028](../implementation/028-dis-proses-siparis-eposta.md).

# 18 Aralık 2026 — Adım 27: Tedarikçi proses onay kayıtları (K-113)
Migration `20261218000200-supplier-approvals`: `purchasing.supplier_approvals`; izinler `purchasing.supplier-approvals.read|create|revoke` (onay / ret mevcut `.approve`).
`purchasing/supplier-approvals.js`: liste (`status`, `supplier_id`, `process_type_id`), ayrıntı, talep, `approve`, `reject`, `revoke`; `/purchasing/supplier-approvals` 501'den çıktı.
Tedarikçi kartında proses türü başına `approval` (`state`: approved / expiring / missing, `valid_until`, `pending`). Gönderimi engellemez (Q14).
Ekran: tedarikçi ayrıntısında "Proses onayları" bölümü. Testler: `tests/integration/supplier-approvals.test.js`. Ayrıntı: [027](../implementation/027-tedarikci-proses-onaylari.md).

# 18 Aralık 2026 — Adım 26: Tedarikçi teklifleri (K-112; PDF Paket 07)
Migration `20261218000100-supplier-quotes`: `purchasing.supplier_quotes` (`TT-YYYY-NNNN`, `group_no`, durum, cevap alanları, `order_id`) ve `purchasing.supplier_quote_lines`
(sipariş kalemiyle aynı türler + `unit_price` / `lead_days`); izinler `purchasing.supplier-quotes.read|create|select`. `purchasing/supplier-quotes.js`: liste, ayrıntı,
`compare?group=`, `:id/document`, oluşturma (tedarikçi başına teklif), `add-supplier`, `request`, `answer`, `select` (fiyatsız taslak SAS; `purchase-orders.js`
`createDraftInTransaction` / `checkLinesInTransaction`), `cancel`. `/purchasing/supplier-quotes` 501'den çıktı. Sipariş ayrıntısında `supplier_quote`.
Ekran: Talepler ve siparişler içinde "Tedarikçi teklifleri" bölümü (karşılaştırma tablosu), taleplerde "Seçilenlerle teklif iste", "+ Teklif iste".
Testler: `tests/unit/supplier-quotes.test.js`, `tests/integration/supplier-quotes.test.js`. Ayrıntı: [026](../implementation/026-tedarikci-teklifleri.md).

# 14 Aralık 2026 — Satın alma kalem türleri: fason, dış proses, hizmet (K-111, 1. aşama)
Migration `20261214000300-purchase-order-line-kinds`: `purchasing.order_lines` kind / work_order_id / operation_id / description / material_from / completed_at,
`external.dispatches.purchase_order_line_id` + `material_from`. `GET /purchasing/orders/step-options`, `POST /purchasing/orders/:id/actions/complete-service`;
`POST /external/dispatches` isteğe bağlı `purchase_order_line_id` / `material_from`; `/external/dispatches/ready` adıma bağlanabilecek kalemleri döner.
Sipariş formu (FRM-05) taslakta "teklif talebi". 2. aşama: hazır parça kalemi ("Parça siparişi" adımı; `computeFlow` adımın depodan verilen adedini sonraki
miktarlı adıma kafile yapar, `externalChanged` adımı bitirir; `isOfficeDriven`). Testler: `tests/integration/purchase-line-kinds.test.js`.

# 14 Aralık 2026 — Satın alma: talepler + siparişler tek ekran, siparişte fiyat yok (K-110)
Menüde "Satın alma talepleri" ve "Satın alma siparişleri" yerine "Talepler ve siparişler" (`orders.page.jsx` içinde `requests.page.jsx` talepler bölümü). Talepler
işaretlenip "Seçilenlerle sipariş oluştur" ile sipariş formuna kalem olarak gelir. Siparişte fiyat yok: ekran ve sipariş formu birim fiyat / tutar / toplam / para birimi
göstermez (sunucu para birimini TRY varsayılanıyla saklar). Gerçekleşen fiyat: `POST /purchasing/orders/:id/actions/set-prices` (`purchasing.orders.create`,
yalnız `received`; audit `purchasing.order.prices-set`); ayrıntıda birim fiyat / tutar / gerçekleşen toplam yalnız teslim alınmış siparişte. Migration `20261214000200-purchase-order-optional-price`: `unit_price` NULL olabilir.
Eski "Siparişe çevir" (`/purchasing/requests/:id/actions/order`) ekranda yok, uç duruyor.

# 14 Aralık 2026 — Stok türleri ve raf içeriği (K-109)
Depo → Stok kartları → "Stok türleri": depo kendi türünü ekler (ad, kod ön eki, kullanım; `stock/item-kinds.js`, `/api/v1/stock/item-kinds`, ortak tanım kalıbı).
Tablo `stock.item_kinds` (migration `20261214000100-stock-item-kinds`); `stock.items.kind` sabit CHECK yerine bu tabloya yabancı anahtar. Mevcut dört tür sistem türü olarak
aynı anahtar ve ön ekle taşındı, kartlar değişmedi. Kart kodu türün ön ekinden (`YM-0001`); "hammadde gibi" türde çubuk / levha ölçüsü, iş emri planının malzeme
araması `usage=raw_material`; föy takım listesi "takım gibi" türlerden. İzin eklenmedi (okuma `stock.items.read`, yazma `stock.items.manage`).
Raflar: rafa tıklayınca içerik (`GET /stock/locations/:id`: raftaki reddedilmemiş, bakiyesi olan lotlar + üretime verilmemiş yarı mamul; malzeme özeti).

# 13 Aralık 2026 — Sevkiyat tanımlama etiketi
Sevkiyat ayrıntısında "Etiket yazdır" (`frontend/src/features/sales/shipment-labels.jsx`): firmanın Word şablonları ("SEVKİYAT TANIMLAMA ETİKETİ /
SHIPMENT IDENTIFICATION LABEL") tarayıcıda çizilir. Büyük biçim A4'e 4 (105 × 148 mm; 10 satır, kalite onay / paketleyen kutusu), küçük biçim A4'e 8
(105 × 74 mm; 7 satır); etiket sayısı ve sayfada başlangıç yeri seçilir. Varsayılanlar sevkiyattan (firma kısa adı, müşteri PO, kalite onay günü, parça /
revizyon / kafile / adet); hepsi yazdırmadan önce düzeltilir, kayda yazılmaz. Kenar boşluksuz A4 (`index.css` `@page label`). Backend değişmedi.

# 13 Aralık 2026 — Adım 25: Planlama (K-108; admasol-erp-mes aktarımı)
Firma çalışma takvimi (`machines/calendars.js`: haftalık aralıklar, tatil / özel gün; `/api/v1/machines/calendars/default`, 501 kalktı) ve tezgâh çizelgesi
(`production/schedule-engine.js`, `planning.js`): takvim, föy süresi, bakım / arıza düşümü, iş emri adım bağımlılığı; otomatik sıra (acil → termin) + tezgâh
başına elle sıra (`POST /production/schedule/machines/:id/actions/save`); termin riski. Ana Sayfa makine panosu aynı hesabı kullanır; tablet planlı adımda tezgâh
ve sırayı gösterir, elle sıradaki tezgâh "planlanan tezgâh" olur. Tablolar `system.work_calendars`, `system.calendar_shifts`, `system.calendar_exceptions`,
`production.machine_schedules`, `production.schedule_slots` (migration `20261213000300-planning`, 4 izin). Ekran: Üretim → Planlama.
Ayrıntı: [Adım 25](../implementation/025-planlama.md).

# 13 Aralık 2026 — Adım 24: İlk Ürün Muayene Raporu (FAI; K-107, Q05; admasol-erp-mes aktarımı)
`quality/fai-reports.js`: "İlk ürün" işaretli iş emri başına tek geçerli FAI raporu (`FAI-YYYY-NNNN`; AS9102 Form 1/2/3 JSONB). Açılışta iş emri, balon listesi,
son ölçümler, verilen malzeme lotları ve dış proses sertifikalarından doldurulur; taslakta düzeltilir / yeniden doldurulur; onaya gönder → onay veya gerekçeli
taslağa döndürme; iptal. Sevkiyat kapısı: onaylı FAI yoksa kalite onayı (COC) ve sevk `409 FAI_NOT_APPROVED` (`sales` → `quality` public index, `buildFaiGate`).
Tablo `quality.fai_reports` (migration `20261213000200-fai-reports`, 4 izin). Ekran: Kalite → FAI raporları (yazdırma dahil).
Ayrıntı: [Adım 24](../implementation/024-fai.md).

# 13 Aralık 2026 — Adım 23: Tezgâh bakımı (K-106; admasol-erp-mes aktarımı)
`machines/maintenance.js`: tezgâh başına periyodik bakım planı (gün aralığı, sıradaki tarih; tarihi geçen / 7 gün içinde uyarısı) ve bakım / arıza emri
(`BKM-YYYY-NNNN`; açık → devam ediyor → tamamlandı (yapılan iş + süre) → onaylandı; gerekçeli iptal). Planlı emir tamamlanınca plan tarihi tamamlanma günü +
aralık. Tezgâh kilidi: açık / süren arıza ve süren planlı bakım atölyede başlatmayı ve yeni ayarı `409 MACHINE_UNDER_MAINTENANCE` ile engeller
(`production` → `machines` public index). Tablolar `system.maintenance_plans`, `system.maintenance_orders` (migration `20261213000100-maintenance`, 8 izin).
`/api/v1/machines` bağlandı (takvimler 501). Ekran: Üretim → Bakım (tezgâh durumu, emirler, planlar). Ayrıntı: [Adım 23](../implementation/023-tezgah-bakimi.md).

# 8 Aralık 2026 — Müşteri PO'su sonradan gelebilir (K-105)
`sales.orders.customer_po` boş olabilir (migration `20261208000400-order-po-optional`). Teklif → sipariş dönüşümünde ve taslakta PO boş bırakılabilir
("PO bekleniyor"); sipariş PO'suz onaylanır, iş emri açılır, üretim yürür. PO gelince onaylı (veya tamamlanmış) siparişe bir kez girilir:
`POST /sales/orders/:id/actions/set-po` (`sales.orders.update`; müşteri başına tekil, audit `sales.order.customer-po-set`; dolu PO değişmez →
`CUSTOMER_PO_ALREADY_SET`). PO girilmeden sevk edilemez (`CUSTOMER_PO_REQUIRED`); kalite onayı, COC ve ana yüklenici denetimi yapılabilir.
Ekranlarda boş PO "PO bekleniyor" olarak görünür; sipariş formunda "sipariş numaranızı (PO) iletmenizi rica ederiz" yazar.

# 8 Aralık 2026 — Teklif / sipariş taslağında kaydedilmemiş değişiklikler korunur
Teklif ve sipariş ayrıntısında kaydedilmemiş form, başka ekrana geçip dönünce kaybolmaz: kayıt kimliği ve sürümüyle oturum boyunca bellekte tutulur
(`frontend/src/shared/unsaved-drafts.js`; tarayıcı deposuna yazılmaz). Aynı kayıt yeniden açılınca sunucudaki sürüm değişmemişse geri yüklenir ve ekran
"Kaydedilmemiş değişiklikleriniz geri yüklendi" der; kayıt bu arada başka yerden değiştiyse değişiklikler uygulanmaz ve bu söylenir. "Değişiklikleri geri al"
düğmesi kayıtlı hâle döner. Çıkışta / oturum bitince silinir; değişiklik varken sayfa yenilenir veya kapatılırsa tarayıcı onay ister.

# 8 Aralık 2026 — Dış proses adımı depodan üretime verilmeden bitmez (K-104)
Dış proses / fason adımı, GKK kararları bitse de kabul edilen parçaların tamamı yarı mamul depodan üretime verilene kadar "başladı"da kalır
(`externalChanged`: `waiting>0` iken tamamlanmaz; depodan son parti verilince kendiliğinden biter). Önceden GKK kararlarıyla adım tamamlanıyor, atölye
iş listesi sıradaki adımı güncel adım gösteriyordu (sunucu başlatmayı yine `STOCK_ISSUE_PENDING` ile reddediyordu). Atölyede: parça depodayken sıradaki
adımda "Başlat" yerine "X adet yarı mamul depoda; Üretime ver yapılmadan başlatılamaz" uyarısı, iş listesindeki adım kartında "X adet yarı mamul depoda".

# 8 Aralık 2026 — Depo: tam hareket defteri ve PIN'li teslim (K-103)
Hareket defteri (`GET /stock/ledger`, `stock.items.read`) depodaki bütün olayları tek listede gösterir: stok kartı açılışı, mal kabul, GKK serbest / ret (karar veren
personel), tahsis ve tahsis iptali, çıkış fişi (teslim alan), iade, sayım düzeltmesi, yarı mamul depo girişi ve üretime verme, kalibrasyon. Her satırda zaman,
işlemi yapan hesap, malzeme, GKK / fiş / lot, işaretli adet, iş emri, teslim alan / ilgili ve açıklama; olay, malzeme ve tarih aralığı süzgeci.
Depodan çıkışta (malzeme çıkış fişi ve yarı mamul üretime verme) teslim alan serbest isim değil: personel listeden seçilir (`GET /stock/receivers`, PIN'i
belirlenmiş etkin personel) ve kişi kendi atölye PIN'ini girer; doğrulama atölyeyle aynı deneme sınırı ve kilitle (users `buildStaffPins`), komut
transaction'ından önce yapılır. `stock.issues` / `stock.wip_issues.received_by_staff_id` (migration `20261208000300-stock-issue-receiver`); `received_by`
metni personelin adıyla doldurulur. Eski kayıtlar değişmez.

# 8 Aralık 2026 — Depo: Mal kabul bekleyenler
Depo → Lotlar / GKK sekmesinin üstünde "Mal kabul bekleyenler" listesi: gönderilmiş satın alma siparişlerinin kalanı olan kalemleri (SAS no, tedarikçi, kalan,
beklenen tarih = kalem veya sipariş tarihi, gecikme), sipariş verilmiş ama siparişe bağlı olmayan satın alma talepleri ve hiç mal kabulü olmayan etkin stok kartları
(`stock.items` yanıtında `has_receipts`). "Mal kabul yap" formu malzeme, sipariş kalemi / talep, tedarikçi ve kalan adetle doldurur; ilk kabulden sonra satır düşer.
`GET /purchasing/orders/receivable-lines` artık `item_id` olmadan da çalışır (fiyatsız; `due_on`, `late`, `order.expected_on`).

# 8 Aralık 2026 — Teklif kaleminde malzeme cinsi ve ölçü (K-102)
`sales.quote_lines.material_grade`, `material_size` (migration `20261208000200-quote-line-material`). Teklif ekranında her kalemin altında "Malzeme cinsi"
(Tanımlar → Malzeme fiyatları adlarından öneri, serbest de yazılır) ve "Biçim ve ölçü" (Çubuk / Levha / Serbest; ortak ölçü bileşeni). Fiyat oluşturmadaki
malzeme satırı kalemin cins ve ölçüsünden, fiyat listesindeki yoğunluk ve kg fiyatıyla ağırlığı (kg, adet başı) ve tutarı kendisi yazar; cins listede yoksa,
ölçü serbestse veya teklif TL değilse elle girilir. Teklif siparişe dönüşünce sipariş kaleminin malzeme cinsi ve ölçüsü teklif kaleminden, boşsa parça kartından
gelir. Teklif formunda kalem açıklamasının altında malzeme yazılır.

# 8 Aralık 2026 — Stok kartı: otomatik kod ve hammadde biçimi (K-101)
Yeni stok kartında kod türden otomatik verilir: Hammadde `HM-0001`, Kesici takım `KT-0001`, Tutucu `TT-0001`, Sarf `SM-0001` (tür başına ayrı sıra; `PREFIX-NNNN`
biçimindeki en büyük numara + 1, aynı anda açılan kartlar sıraya girer). Ekran türe göre kod önizlemesi gösterir (`GET /stock/items/code-preview?kind=`,
`stock.items.manage`). Hammaddede boyut teklif / siparişteki ölçü bileşeniyle girilir (Çubuk Ø çap x boy mm / Levha kalınlık x en x boy / Serbest); bileşen
`frontend/src/shared/components/material-size.jsx`'e taşındı. API'de elle kod verilmesi hâlâ kabul edilir. Migration yok.

# 8 Aralık 2026 — Adım 22: Tedarikçi değerlendirme ve sertifikalar (K-100; admasol-erp-mes aktarımı)
`purchasing/supplier-evaluations.js`: yıllık değerlendirme (tedarikçi + yıl tekil); zamanında teslim ve kalite kabul oranı mal kabul / dış proses dönüşlerinden,
fiyat ve iletişim 1–5 elle; ağırlık 40/30/15/15, puan 0–100, sınıf A/B/C (onayı değiştirmez); taslak → tamamlandı. `purchasing/supplier-certificates.js`: tedarikçi
belgeleri (AS9100, ISO 9001, NADCAP, ISO 14001, diğer; belge no, veren, geçerlilik; süresi geçen / 30 gün içinde biten uyarısı). Tablolar
`purchasing.supplier_evaluations`, `purchasing.supplier_certificates` (migration `20261208000100-supplier-evaluations`, 2 izin). Ekran: Satın alma → Tedarikçi
değerlendirme; Tanımlar → Tedarikçiler → kart → Sertifikalar. Ayrıntı: [Adım 22](../implementation/022-tedarikci-degerlendirme.md).

# 7 Aralık 2026 — Adım 21: Satın alma siparişi (K-099; admasol-erp-mes aktarımı)
`purchasing/purchase-orders.js`: `SAS-YYYY-NNNN` sipariş belgesi (kalemler, birim fiyat, para birimi, ödeme / teslim şartı); taslak → onay (onaylı tedarikçi) → gönderim
(bağlı talepler "sipariş verildi") → mal kabul (Depo'da kalem seçilerek; `stock.lots.purchase_order_line_id`, kalem adedi aşılamaz) → teslim alındı; iptal (mal kabulü yoksa,
talepler yeniden açılır); yazdırılabilir sipariş formu. Tablolar `purchasing.orders`, `purchasing.order_lines` (migration `20261207000100-purchase-orders`, 3 izin).
Ekran: Satın alma → Satın alma siparişleri. Aktarım planı: [admasol-erp-mes-aktarim.md](admasol-erp-mes-aktarim.md). Ayrıntı: [Adım 21](../implementation/021-satin-alma-siparisi.md).

# 1 Aralık 2026 — Dış proses: beklenen dönüş tarihi isteğe bağlı
`external.dispatches.expected_return_on` NULL olabilir (migration `20261201000400-dispatch-return-optional`); boşsa gecikme hesaplanmaz,
listede "Dönüş tarihi yok", FM-036'da basılmaz. Tanımlar: Müşteriler ve Tedarikçiler Tanımlar altında; "Görevler (Atölye)".

# 1 Aralık 2026 — Malzeme fiyat listesi ve teklifte malzeme hesabı (K-098)
Tanımlar → Malzeme fiyatları (`settings/material-prices`, tablo `sales.material_prices`, migration `20261201000200-material-prices`, 2 izin).
Teklif → Fiyat oluştur → Malzeme: listeden malzeme + Çubuk/Levha ham ölçü → kg × kg fiyatı (`GET /sales/quotes/material-prices`, `sales.quotes.costing`).
Çubuk/Levha ölçü girişi ortak bileşen: `frontend/src/features/sales/components/material-size.jsx` (sipariş ve teklif).

# 1 Aralık 2026 — Sipariş formu ve sipariş ekranı düzenlemeleri (K-097)
`GET /api/v1/sales/orders/:id/document` (`sales.orders.read`): sipariş formu verisi (sipariş, firma, müşteri cari, form kodu; şahıs müşteride
`core.access_logs`). Ekran: Siparişler → sipariş → "Sipariş formu" (`order-document.jsx`). Firma bilgileri'ne sipariş formu kodu/yayın/revizyon
(migration `20261201000100-order-form-code`). Sipariş ekranında fiyat (birim fiyat, ara toplam, liste tutarı) kaldırıldı; malzeme ölçüsü
Çubuk/Levha/Serbest; dış proses aşaması "Talaşlı imalat öncesi / sonrası".

# 28 Kasım 2026 — Adım 20: DÖF (CAPA, K-094)
`quality/corrective-actions.js`: UYG raporundan DÖF açma, 8D adımları (içerik + tamamlanma), kanıt notu (dosyasız), etkinlik kararı (etkin değil → D4),
kapanış/iptal; konu/sorumlu/termin. Tablolar `quality.corrective_actions`, `quality.corrective_action_steps`, `quality.capa_evidence`, `quality.corrective_action_reviews`
(migration `20261128000300-corrective-actions`, 6 izin). Ekran: Kalite → DÖF (CAPA) (8D raporu çıktısı); Uygunsuzluklar → rapor → "DÖF aç".
PDF balonlama: PDF açılınca ölçüler otomatik bulunur. Ayrıntı: [Adım 20](../implementation/020-dof-capa.md).

# 28 Kasım 2026 — Adım 19: PDF otomatik balonlama (K-091)
Kalite → Balon listeleri → revizyon → "PDF'ten balonla": PDF tarayıcıda açılır (pdf.js), vektör PDF'te ölçüler otomatik bulunur (`balloon-detect.js`),
tıklayarak balon, sürükleme, yeniden numaralama; balonlu PDF yalnız bilgisayara indirilir (`balloon-export.js`, pdf-lib). Konumlar ve PDF adı/özeti
kaydedilir (migration `20261128000200-balloon-positions`). Resim sunucuya gitmez. Ayrıntı: [Adım 19](../implementation/019-pdf-balonlama.md).

# 28 Kasım 2026 — Adım 18: Balon listesi (K-090)
`quality/control-plans.js`: parça revizyonu başına balonlu ölçü listesi (`quality.control_plans`, `quality.characteristics`), bütün listenin sürüm kilitli kaydı,
audit'te önceki/yeni liste. İş emri planı yanıtında `balloon_list`; plan ekranında "Balon listesinden ekle" (satır kopyalanır) ve atanmamış balonlar.
Ekran: Kalite → Balon listeleri (Excel'den yapıştırma, `balloon-import.js`). Migration `20261128000100-control-plans`, 2 izin.
Ayrıntı: [Adım 18](../implementation/018-balon-listesi.md).

# 27 Kasım 2026 — Adım 16: Dış proses dönüşü → yarı mamul depo → sonraki adım (K-078, K-088)
`stock/semi-finished.js`: GKK kabulü yarı mamul olarak rafa alınır (depo girişi), parça parça üretime verilir; sonraki adım yalnız verilen adedi kullanır, depoda parça
varken sonraki adım kapanmaz (`STOCK_ISSUE_PENDING`). Üretim akışı (`computeFlow`) depoda bekleyen adedi (`held_in_stock`) gösterir. Migration `20261127000100-semi-finished-stock`.
Ekran: Depo → Yarı mamul. Ayrıntı: [Adım 16](../implementation/016-yari-mamul-depo.md).

# 25 Kasım 2026 — Adım 15: Depo çekirdeği (K-079…K-082)
`stock/stock.js`: stok kartı, mal kabul (lot; firmanın lot / heat no'su, sertifika; GKK no; karantina), GKK kararı (sertifikasız serbest yok),
iş emrine tahsis, çıkış fişi `MCF-2026-0001` (stok çıkış fişiyle düşer), iade, sayım düzeltmesi, salt ekleme hareket defteri. Tahsisli iş emrinde ilk talaşlı adım
çıkış fişi olmadan başlamaz. Migration `20261125000100-stock-core`. Ekran: Depo (stok kartları, lotlar / GKK, tahsis ve çıkış, hareket defteri).
Ayrıntı: [Adım 15](../implementation/015-depo-cekirdegi.md).

# 24 Kasım 2026 — Adım 14: Tedarikçi kartı, dış proses gönderimi ve dönüş / GKK (K-075…K-078; B05)
`purchasing/suppliers.js` (tedarikçi kartı, onay durumu), `external/dispatches.js` (gönderim `DP-2026-0001`, dönüş = GKK kaydı `GKK-2026-0001`, GKK kararı,
ret → UYG), dış proses / fason adımının ofisten ilerlemesi (`production` shop-floor akışı). Migration `20261124000100-suppliers-external-dispatches`.
Ekranlar: Satın alma → Tedarikçiler; Üretim → Dış proses (dışarıdaki parçalar tablosu, gönderilecekler, GKK bekleyenler, FM-036 formu). Yeni arayüz
(arka plan görselli cam tema). Ayrıntı: [Adım 14](../implementation/014-tedarikci-dis-proses-gkk.md).

# 19 Kasım 2026 — Ana Sayfa makine durumu ve çizelgesi; sipariş malzeme standardı; koyu/açık tema
- `GET /production/machine-board` (`production.work-orders.read`, `production/machine-board.js`): etkin tezgâhlar, atölyede başlamış adım (son ayarın
  makinesi), plandaki sıradaki adımlar (acil → termin → iş emri → adım) ve tahmini çizelge. Süre föyden (ayar + adet × birim süre). **Varsayım:** vardiya/takvim
  tanımı yok; hafta içi 08:00'den günde 8 saat (Türkiye saati, `SHIFT`). Adımlar arası bekleme ve önceki adım bağımlılığı hesaba katılmaz.
- Sipariş kaleminde malzeme standardı (migration `20261119000300`); tezgâh grubu seçiliyse makine yalnız o gruptan.
- Arayüz: koyu/açık tema (üst çubukta düğme, tarayıcıda saklanır), giriş arka planındaki slogan düzeltildi.
- Üretim → **Takip tablosu** (`GET /production/tracking`, `production/tracking.js`): firma "Üretim / Parça Takip Tablosu"; her iş emri bir satır, hücreler
  adımlardan, ölçümlerden ve sevkiyatlardan türetilir; Excel (CSV) indirme. Alınan/gönderilen firma, GKK no, CMM programlama ve fatura sütunları ilgili
  modüller gelene kadar boş. Ana Sayfa "Aktif iş emirleri"ne yüklenici adı, revizyon ve sevkiyat durumu eklendi (iş emri listesinde `shipped_quantity`).

# 19 Kasım 2026 — Görsel kontrolde ölçü yok (K-073)
İşlem türlerine "Ölçü alınır" işareti eklendi (migration `20261119000200-operation-type-measurable`). Görsel kontrol adımında planda "Ölçüler"
düğmesi çıkmaz ve ölçü kaydedilemez (`CHARACTERISTICS_NOT_ALLOWED`); önceki iş emrinden kopyada ölçüleri gelmez. Teklif çıktısı yeni FRM-04
tasarımına (ADMASOL TEKLİF FORMU 2) geçti.

# 19 Kasım 2026 — Güvenlik ve hata düzeltmeleri
Tam proje incelemesinin bulguları düzeltildi: atölye komutlarının 64 KB yanıt sınırını aşması (kısa yanıt + GET), kısmi sevkiyatın kalemi erken
kapatması, scrypt'in DB bağlantısı tutması (doğrulama transaction dışında, eşzamanlılık sınırı), yetki yükseltme (K-072), giriş ve PIN kilitlerinin
kötüye kullanımı (K-071; migration `20261119000100-staff-pin-lockouts`), Netlify güvenlik başlıkları, deploy preview imzası, 500 teşhis logu,
teknik kayıt temizliği, abonesiz outbox, TCKN okumasının hassas okuma kaydı, ortak yardımcılar. Ayrıntı: [013](../implementation/013-guvenlik-duzeltmeleri.md).

# 17 Kasım 2026 — Adım 12
Sevkiyat, COC ve ana yüklenici denetimi uygulandı: `sales/shipments.js` (hazırla → kalite onayı + COC no → denetim → sevk et; kısmi sevk), `sales.shipments` tablosu
(migration `20261116000400-shipments`), Satış → Sevkiyat ekranı ve sade COC çıktısı. Sevk kaydı plandaki sevkiyat adımını ilerletir; bütün adet sevk edilince iş emri,
sipariş kalemi ve sipariş kapanır. Aynı günlerde: tanım/rol silme (K-056, K-057), işlem türü yapılışı (K-058), dış proses aşaması (K-059), atölye yetkileri (K-060…K-063),
ana başlıklı menü. Kapsam ve sınırlar: [Adım 12](../implementation/012-sevkiyat-coc.md).

# 13 Kasım 2026 — Adım 11

Atölye takibi, ilk parça onayı, ölçüm ve uygunsuzluk uygulandı (K-044…K-050):
- Atölye ekranı (tablet/telefon): ortak terminal hesabı + personel PIN'i (geçici PIN, zorunlu değişiklik, 5 hatada 15 dk kilit).
- Adım başlatma (tezgâh seçimi), adet kaydı (sağlam/hatalı), kısmi aktarım sınırı, kontrol eden onayı (kalite bölümü, farklı kişi), adımı bitirme; son adım iş emrini tamamlar.
- İlk parça: talaşlı adımın her ayarında ölçüm + kalite kararı; red → uygunsuzluk raporu, yeni ayar.
- Ölçüler iş emri adımında (balon no, nominal, limitler / uygun-uygun değil); ara ölçümler ölçüm oranına göre; tolerans dışı değer saklanır ve parça hatalı sayılır.
- Uygunsuzluk raporu UYG-YYYY-NNNN: etkilenen adet bloke; hurda / yeniden işlem / olduğu gibi kullan (sapma no) / iade; Uygunsuzluklar sekmesi ve rapor çıktısı.
- FRM-10 işlem sırası ve kumpas ölçüm formu atölye kayıtlarıyla dolu basılır; imalat şablonunda Tesviye.
- Tablolar: `production.work_order_characteristics`, `operation_setups`, `operation_entries`, `quality.measurements`, `quality.nonconformances`.

Kapsam ve sınırlar: [Adım 11](../implementation/011-atolye-kalite.md).

# 12 Kasım 2026 — Adım 10

İş emri hazırlığı uygulandı (K-039…K-043, FRM-10):
- İş emrinde imalat yöntemi (hazır alım / imalat / fason), ilk ürün adımı, FRM-10 kapak bilgileri ve dört sorumlu (personel listesinden).
- İşlem sırası: yapılış şekli (içeride / fason / dış proses), işlem türü, tezgâh grubu, makine/ekipman, doküman no, adet; talaşlı adımda operasyon föyü (kalıp, mengene, CAM programı, birim/ayar süresi dk, ham malzeme, alt operasyonlar).
- Şablonlar (yönteme göre; siparişteki dış prosesler yerinde) ve önceki iş emrinden kopyalama; Üretime aç (yöntem, işlem sırası, tezgâh grubu, kafile no, malzeme hazır beyanı).
- FRM-10 çıktısı: kapak, işlem sırası, operasyon föyleri, boş kumpas ölçüm formları (uygulama sütunları elle; Adım 11'de dijital).
- Tanımlar sekmesi: personel, görevler, makine ve ekipman, tezgâh grupları, işlem türleri, dış proses türleri.

Kapsam ve sınırlar: [Adım 10](../implementation/010-rota.md).

# 9 Kasım 2026 — Adım 09

Sipariş ve iş emri açılışı uygulandı (4. dilimin ikinci adımı; K-032, K-033):
- Sipariş yalnız kabul edilmiş tekliften açılır, müşterinin sipariş numarasıyla (PO) tanınır; iç sipariş numarası yok.
- Onayda parça kartı (müşteri + parça no) ve revizyonu otomatik açılır; siparişe `IE-2026-0001` verilir, her kalem `IE-2026-0001-001` iş emrini alır.
- Kalemde termin (ilk termin saklanır), kafile no, malzeme cinsi/ölçüsü, işlem öncesi/sonrası dış prosesler.
- "Teklifi kopyala"; dış proses türleri (settings); iş emirleri ekranı sipariş bazlı gruplu, acil önce.
- Tablolar: `external.process_types`, `production.parts`, `part_revisions`, `work_orders`, `sales.orders`, `order_lines`, `order_line_processes`.
- Rota, üretime açma, malzeme çıkışı, iş emri formu çıktısı sonraki adımlarda.

Ek: termin siparişin üst kısmında (kalem termini isteğe bağlı), sipariş termini ayrı komutla değişir; onaylı siparişe kalem eklenmez. Migration `20261110000100-order-due-date`.

Kapsam ve sınırlar: [Adım 09](../implementation/009-siparis.md).

# 6 Kasım 2026 — Adım 08

Teklif uygulandı (K-031, 4. dilimin ilk adımı):
- Tablolar: `sales.quotes`, `quote_lines`, `quote_cost_components`, `quote_revisions` (salt-ekleme); firma profili `core.company_profile` ve `core.company_bank_accounts`; cariye vergi dairesi.
- Numara müşteri kodu + ön ek başına sıra (`ABC-001`, K-074; eski kayıtlarda `ABC20260001`); çıktıda `-R1-9KLM`.
- Revizyon aynı teklif üzerinde; gönderilen her sürüm değiştirilemez olarak saklanır. İç onay yok; kabul/ret müşteri kararıdır.
- İsteğe bağlı fiyat oluşturma (CNC hazırlık/işleme, malzeme, dış proses, kâr oranı); maliyetler ayrı izinle görünür.
- Frontend: "Teklifler" ve "Firma bilgileri" sekmeleri; FRM-04 düzeninde yazdırılabilir çıktı.
- Kademeli fiyat gerekmez. Siparişe dönüşüm, sunucuda PDF ve imzalı form yükleme sonraki adımlarda.

Ek (iş akışı belgesi, 6 Kasım 2026): logo, takım ve genel gider (yüzde dahil) maliyet türleri, RFQ'nun Excel'den yapıştırılması; migration `20261106000100-quote-cost-kinds`.

Kapsam ve sınırlar: [Adım 08](../implementation/008-teklif.md).

# 5 Kasım 2026 — Giriş sınırı düzeltmesi

Giriş ve parola değiştirme sınırı artık yalnız başarısız ve henüz sonuçlanmamış denemeleri sayar (15 dakikada hesap başına 10, IP başına 50). Başarılı girişler sınırı doldurmaz; böylece fabrikada tek IP'den giren tabletler vardiya başında kilitlenmez. Eşzamanlı deneme koruması korunur. Migration yok. Testler: başarılı girişlerin sınırı aşabilmesi, başarılı girişin önceki hataları sıfırlamaması, IP sınırının hesaplar arası sayımı, 20 eşzamanlı denemeden tam 10'unun parola kontrolüne ulaşması. Boşta kalma süresi ve tablet oturumu Q13 ile operatör ekranında ele alınacak. Ayrıntı: [Adım 02](../implementation/002-auth-six-features.md).

# 3 Kasım 2026 — Adım 07

Cari ve müşteri uygulandı (3. dilimin ilk adımı):
- Tablolar: `accounting.parties` (ortak ticari taraf, K-021), adresler ve yetkililer; `sales.customers`, `sales.customer_requirements`; `core.number_counters`.
- Müşteri kodu üç harf ve tekil (`ASE`, K-074). Unvandan önerilir ve düzenlenebilir; dolu kodda unvandan başka üç harf önerilir.
- Ülke + vergi no tekildir; TR'de VKN/TCKN biçim kuralı vardır.
- Müşteri oluşturma tek transaction'dadır: taraf, kod, profil ve audit birlikte yazılır.
- Güncellemede müşteri ve taraf sürümü ayrı kontrol edilir; müşteri silinmez, pasife alınır.
- Frontend: "Müşteriler" sekmesi.
- Teklif (K-031) Adım 08'de uygulandı.

Kapsam ve sınırlar: [Adım 07](../implementation/007-cari.md).

# 3 Kasım 2026 — Adım 06

Outbox altyapısı uygulandı:
- Tablolar: `core.outbox_events` ve `core.processed_events` salt-eklemedir; `core.event_deliveries` abone başına teslim tutar.
- Olay yazma: `appendEvent`, olayı iş transaction'ında yazar. Payload'da hassas anahtar varsa olayı reddeder.
- İşleme: PostgreSQL kuyruğu kullanılır (`FOR UPDATE SKIP LOCKED`, kiralama ve `lease_token`). Abonenin etkisi ve işlenme kanıtı tek transaction'dadır. 8 denemeden sonra teslim `dead` olur. Sıra koruması (B10) vardır.
- İşleyici API sürecinde çalışır; `OUTBOX_RUNNER=off` ile kapatılabilir.
- `settings` modülü "başarısız teslimler" uçlarını sunar: liste, ayrıntı ve gerekçeli, idempotent, audit'li yeniden deneme.
- Frontend: "Teslim hataları" sekmesi.

Gerçek abone yok: olay üreten modüller henüz yazılmadı. `external_deliveries`, `worker.js` ve Redis kapsam dışı. Kapsam ve sınırlar: [Adım 06](../implementation/006-outbox.md).

# 2 Kasım 2026 — Adım 05

Kullanıcı, rol ve izin yönetimi uygulandı:
- Kullanıcı tarafı: `/api/v1/users/*` ile kullanıcı oluşturma, güncelleme, pasife alma, yeniden etkinleştirme ve geçici parola verme.
- Rol tarafı: rol oluşturma, güncelleme ve izin atama; izin kataloğu.
- Ortak altyapı: `core.idempotency_records` ile `Idempotency-Key` tekrar koruması.
- Parola: `system.users.must_change_password` ve `POST /api/v1/auth/password/change`. Geçici parolayla giren kullanıcı, parolasını değiştirene kadar izinli işlem yapamaz.
- Oturumlar: rol veya izin değişince ilgili oturumlar anında düşer (B17).
- Korumalar: son yönetici ve korunan `system_admin` rolü.
- Frontend: "Kullanıcılar" ve "Roller" sekmeleri.

Operatör yetkinlikleri (skills) PLANLANDI. Kapsam ve sınırlar: [Adım 05](../implementation/005-users.md).

# 31 Ekim 2026 — Adım 04

İmzalı Netlify proxy: doğrudan Render erişimi kapalı, istemci IP'si imzalı başlıktan okunuyor. Ayrıntı: [Adım 04](../implementation/004-proxy-signature.md).

# 30 Ekim 2026 — Adım 03

Audit modülü uygulandı: `core.audit_logs` ve `core.access_logs` (salt-ekleme, DB trigger), iş transaction'ında yazan `appendAudit`/`appendAccess`, okuma API'si (`/api/v1/audit/*`) ve frontend "Denetim kayıtları" / "Hassas okumalar" sekmeleri. İlk yönetici kurulumu, giriş ve çıkış audit'e yazılıyor. Testler gerçek PostgreSQL'de (Neon test branch) çalıştırıldı. Kapsam ve sınırlar: [Adım 03](../implementation/003-audit.md).

# 29 Ekim 2026 — Adım 02

7 model ve 2 migration uygulandı. İlk yönetici, giriş/çıkış, sunucu oturumu, izin denetimi ve React giriş/hesap ekranı eklendi. Canlı DB/deploy değiştirilmedi. Güncel kapsam: [Adım 02](../implementation/002-auth-six-features.md). Aşağıdaki kayıtlar tarihsel durumdur.

# 29 Ekim 2026 — Adım 01 güncellemesi

İlk 5 kimlik modeli, ilişkileri ve migration artık gerçek uygulamadır. DB'ye otomatik uygulanmadı. Güncel kapsam ve testler: [Adım 01](../implementation/001-identity-foundation.md). Aşağıdaki metin önceki mimari teslimin tarihsel durumudur; bu beş model için güncel değildir.

# Teslim ve uygulama sınırı

Bu mimari paketinde çalışan parçalar: ekle.mjs, kontrol.mjs, paket davranış testleri, PlannedFeatureError ve transaction taşıma yardımcısı. Event sabitleri, JSON şeması, model tanımlayıcıları ve kataloglar sözleşmedir. HTTP auth, iş servisleri, SQL repository, gerçek Sequelize Model.init, migration SQL, ekran veri bağlantıları, worker/Edge adaptörleri ve deploy pipeline henüz kodlanmamıştır.

Tablo sayısı model sözleşmesi sayısıdır; kurulmuş DB tablosu değildir. Endpoint sayısı hedef eylem envanteridir; OpenAPI body/response şemaları tamamlanmış değildir. 109 sayfa taslağı kaynak bazlı ekran envanteridir; login, tablet ve dashboard için gerçek UX tasarımı ayrıca uygulanır. Fazlar ve muhasebenin V3e ayrılması öneridir; V1 müşteri onayı anlamına gelmez.

Mevcut çalışan backend/src/app.js, server.js, config/database.js ve frontend App.jsx/main.jsx dosyaları bu pakette yeniden üretilmedi; mevcut projeden korunur. Yeni worker.js taslağı tek başına çalıştırıldığında worker başlatmaz; bootstrap kodlanana kadar deploy start komutu yapılmaz. Gerçek paketler incelenmeden sürüm ve lock üretmek yerine package planı verildi.

Aday veri sözlüğü bütün iş alanlarının son onayı değildir. Çok amaçlı polymorphic entity_id alanlarında normal FK yok; servis owner/varlık/sürüm kontrolünü yapar. Listelenen 292 FK yalnız açık ilişki alanlarıdır; common created_by politikası ayrıca migrationda tanımlanır. Ölçüm hassasiyetleri, vergi ve muhasebe hesap kuralları açık kararlardır.
