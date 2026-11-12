# Adım 10 — İş emri hazırlığı: FRM-10, işlem sırası ve üretime açma
12 Kasım 2026 • Durum: **uygulandı**; Neon migration `20261112000100-work-order-routing` 12 Kasım 2026'da uygulandı.

4. dilimin üçüncü adımı: Teklif → Sipariş → **iş emri hazırlığı → üretime açma** → operatör. Kaynaklar: İş akış şeması 1, firmanın iş emri formu **FRM-10** (Rev 00) ve kararlar K-039…K-043 (`decisions.md`). Gerçek form, müşteri verisi, kişi adları ve teknik resimler repoya, belgeye veya teste girmez; örnekler uydurmadır.

Bu adım, FRM-10'un **planlama tarafından doldurulan** bölümlerini ERP'ye taşır ve formu basar: kapak sayfası, işlem sırası, talaşlı imalat operasyon föyleri ve boş kumpas ölçüm formu. Satırların uygulamada doldurulan kısımları (gerçekleştiren, kontrol eden, tarih, adet, hatalı ürün, uygunsuzluk no, ölçüm değerleri) bu adımda **basılı formda elle**, Adım 11'de tablet/telefondan dijital doldurulur (K-043).

## Kararlar (12 Kasım 2026)
- İş emri numarası değişmez: `IE-2026-0001`, kalem `IE-2026-0001-001`. FRM-10'daki "26-001" biçimine geçilmez.
- **İlk ürün (FAI) aynı iş emrinde adımdır.** İş emrinde "ilk ürün gerekli" işareti varsa işlem sırasına "İlk ürün üretimi" ve "İlk ürün kontrolü" adımları eklenir; formda kalem no yanına "(FAI)" basılır. İlk ürün adımının adedi ayrı girilir (ör. 2).
- **Üretime açmayı tek kişi yapar** (planlama sorumlusu, `production.work-orders.release` izni). Kapaktaki dört imza (proje yöneticisi, üretim müdürü, kalite müdürü, üretim planlama mühendisi) basılı formda elle atılır; adları kapakta yazar.
- **Görseller sonraki adımda:** kapaktaki parça görseli, operasyon görüntüsü ve parça bağlama şekli alanları boş basılır. Dosya deposu kararı (Q08) verilince eklenir.
- Süreler dakika; operasyon türleri, dış proses türleri ve makineler sonradan birlikte detaylandırılır.

## Akış
1. İş emirleri ekranında iş emri açılır (durum **Planlandı**). Ayrıntı ekranında üç bölüm var: **Kapak**, **İşlem sırası**, **Operasyon föyleri**.
2. **İmalat yöntemi** seçilir (K-040); seçim işlem sırasını şablonla doldurur:
   - **Hazır alım:** Parça siparişi → Girdi kontrol → Son kontrol → Paketleme → Sevkiyat. Bu sabit adımlar dışında operasyon eklenemez (kaplama dahil).
   - **İmalat:** Hammadde siparişi → Hammadde girdi kontrol → [İlk ürün üretimi → İlk ürün kontrolü] → (siparişteki işlem öncesi dış prosesler) → *kullanıcının ekleyeceği operasyonlar* → (işlem sonrası dış prosesler) → Son kontrol → Paketleme → Sevkiyat.
   - **Fason:** Fason sipariş → Girdi kontrol → … aynı sona; içeride CNC operasyonu ve dış proses eklenebilir.
   Şablon adımları da düzenlenebilir (silinebilir, sırası değişebilir); hazır alımdaki kısıt hariç.
3. **Kapak** bilgileri: ölçüm aralığı (%), kafile no ve miktarı (siparişten), teknik resim rev. (siparişten), CAM rev. no, CAM arşivi, tasarım arşivi, iş emri başlatma ve hedef tarihi, proje yöneticisi, üretim müdürü, kalite müdürü, üretim planlama mühendisi — **Personel listesinden seçilir**. Son üçü Firma bilgilerindeki varsayılanlardan gelir, iş emrinde değiştirilebilir.
4. **İşlem sırası** satırları: sıra, işlem tanımı (operasyon türü + isteğe bağlı açıklama), yapılış şekli (içeride / fason / dış proses), tezgâh grubu, **makine/ekipman no** (planlanan; boş bırakılabilir), doküman no (varsayılan: parça no; sipariş adımlarında sipariş no), planlanan adet (varsayılan iş emri adedi; ilk ürün adımında ayrı), açıklama.
5. **Talaşlı imalat operasyon föyü:** tezgâh gerektiren her adımda föy bilgileri girilir: operasyon sıra adı ("1. Operasyon"), makine no, kalıp no, mengene no, CAM no / program no / rev., birim parça süresi (dk), ayar süresi (dk), ham malzeme ölçüsü (varsayılan: siparişteki malzeme ölçüsü), ölçüm aralığı (%), notlar ve **alt operasyonlar** listesi (ör. mengene bağlama, kaba boşaltma, finiş).
6. "Önceki iş emrinden kopyala": aynı parça ve revizyonun son iş emrinin işlem sırası ve föyleri gelir (pasif tür/makine atlanır).
7. **Üretime aç** (K-039). Şunlar sağlanmadan çalışmaz: yöntem seçili; işlem sırası geçerli (tezgâhlı adımda tezgâh grubu, dış proseste tür, "Diğer"de açıklama); **kafile no**; **malzeme hazır** beyanı (stok modülüne kadar; kim/ne zaman audit'te). Durum **Üretimde**; açan ve tarih kaydedilir.
8. **Yazdır (FRM-10):** firmanın düzeninde, başlıkta logo, "İŞ EMRİ FORMU", Dök.No / Yayın tarihi / Rev (Firma bilgilerinde iş emri formu için ayrı tutulur).
   - **Kapak sayfası:** üst tablo (iş emri no, üretici firma, sözleşme/sipariş no, sözleşme termin tarihi, toplam sipariş miktarı, kalem no; risk seviyesi alanı boş), sol sütun (parça tanımı, parça no, kafile no, kafile miktarı, ölçüm aralığı), sağ sütun (müşteri ve dört sorumlu), alt satır (teknik resim rev., CAM rev., CAM arşiv, tasarım arşiv, başlatma, hedef, tamamlanma tarihi); ortada görsel alanı boş.
   - **İşlem sırası:** planlanan sütunlar dolu (işlem no, tanım, makine/ekipman no, doküman no); uygulama sütunları boş (başlangıç, bitiş, adet, gerçekleştiren ad/imza, hatalı ürün, uygunsuzluk no, kontrol eden ad/imza, açıklama — planlama açıklaması varsa basılır).
   - **Talaşlı imalat operasyon föyü:** her tezgâhlı adım için bir sayfa; alt operasyonlar satır olarak, tarih/adet/operatör sütunları boş; üretilen/uygunsuz miktar, kırılan takım, atölye sorumlusu boş; notlar dolu; görsel alanları boş.
   - **Kumpas ölçümü formu:** her tezgâhlı adım için boş sayfa (operasyon no ve ölçüm aralığı dolu). Balon/nominal/limit satırları kalite adımında karakteristiklerden dolacak.
   - Kullanma talimatı sayfası basılmaz (kontrollü doküman olarak firmada kalır).

## Kurallar
- Üretime açıldıktan sonra işlem sırası ve föy değişikliği gerekçe ister, audit'e yazılır. Adım 11'de başlamış adım değiştirilemez.
- İmalat/fason → hazır alım geçişi yalnız kullanıcı adımı yokken.
- Üretimdeki iş emri, hiçbir adım başlamadıysa sipariş kalemi iptaliyle gerekçeli iptal edilir (Adım 11'de kısıt gelir).
- İş emri listesinde yöntem, işlem özeti (ör. "Freze 1.op → Freze 2.op → Tesviye → Markalama → Kaplama") ve durum görünür.

## Tablolar (yeni migration `20261112000100-work-order-routing.js`)
**`system.machine_groups` — tezgâh grupları:** `code`, `name`, `active`. Başlangıç: 3 eksen, 4 eksen, 5 eksen, Torna.

**`system.machines` — makine ve ekipman:** `code` (ör. CNC-002, CMM-001, LZR-001, KMP-05), `name`, `kind` (`machine` | `measuring` | `other`), `machine_group_id` (yalnız tezgâhlarda), `active`. Ölçüm aletlerinin kalibrasyon takibi sonraki adımlarda. Başlangıç listesi boş; yönetici girer.

**`production.operation_types` — işlem türleri:** `name`, `category` (`lifecycle` | `machining` | `manual` | `inspection`), `requires_machine_group`, `active`. Başlangıç (sonradan detaylandırılacak):
- yaşam döngüsü: Hammadde siparişi, Parça siparişi, Fason sipariş, Hammadde girdi kontrol, Girdi kontrol, Paketleme, Sevkiyat;
- talaşlı (tezgâh grubu zorunlu): İlk ürün üretimi, Tornalama, Frezeleme, Delik delme, Diş açma / kılavuz, Taşlama, Honlama, Tel erozyon, Dalma erozyon, Lazer markalama;
- elle: Tesviye, Elle markalama, Yıkama / temizleme, Montaj, Diğer (açıklama zorunlu);
- kontrol: İlk ürün kontrolü, Ara kontrol, Görsel kontrol, Son kontrol, CMM ölçüm.

**`production.work_orders` eklemeleri:** `method` (`purchase` | `in_house` | `subcontract`), `first_article_required`, `measurement_ratio`, `cam_revision`, `cam_archive`, `design_archive`, `planned_start_date`, `target_date`, `project_manager_id`, `production_manager_id`, `quality_manager_id`, `planning_engineer_id` (Personel kaydı; formda o anki ad basılır), `material_ready_confirmed_at/by`, `released_at/by`; `status` listesine `released` (Üretimde).

**`production.work_order_operations` — işlem sırası:** `work_order_id`, `step_no`, `operation_type_id`, `execution` (`in_house` | `subcontract` | `external_process`), `process_type_id` (dış proses), `machine_group_id`, `machine_id`, `description`, `document_no`, `planned_quantity`, `notes`, `status` (`planned`; `started`/`completed` Adım 11).

**`production.work_order_operation_sheets` — talaşlı imalat föyü (tezgâhlı adım başına 1):** `operation_id`, `sequence_label`, `fixture_no` (kalıp), `vise_no` (mengene), `cam_program_no`, `cam_program_revision`, `cycle_minutes`, `setup_minutes`, `raw_material_size`, `measurement_ratio`, `notes`, `sub_operations` (sıralı metin listesi, en çok 20).

**`core.company_profile` eklemesi:** iş emri formu için `wo_form_code`, `wo_form_published_on`, `wo_form_revision`; varsayılan üretim müdürü, kalite müdürü ve planlama mühendisi (Personel kaydı).

**`system.job_titles` — görevler (yönetilebilir):** `name`, `department` (`production` | `quality` | `planning` | `sales` | `warehouse` | `purchasing` | `management` | `other`), `active`. Başlangıç: Operatör, Tesviye operatörü, Kalite kontrol teknisyeni, Kalite mühendisi, Kalite müdürü, Üretim müdürü, Atölye sorumlusu, Üretim planlama mühendisi, Proje yöneticisi, Depo sorumlusu, Satın alma sorumlusu.

**`system.staff` — personel:** `full_name`, `employee_no` (sicil no, isteğe bağlı, tekil), `job_title_id`, `user_id` (giriş hesabı; isteğe bağlı, tekil), `active`. Kişisel veri en azda tutulur (ad, sicil, görev); telefon/adres yok. Operatörün tablet PIN'i Adım 11'de.

## İzinler
- `production.work-orders.update` — kapak, yöntem, işlem sırası ve föyler.
- `production.work-orders.release` — üretime açma.
- `settings.machines.read/update` (tezgâh grupları ve makineler), `settings.operation-types.read/update`.
- `users.staff.read`, `users.staff.update` (personel ve görevler).

## Uçlar
- `POST /api/v1/production/work-orders/:id/actions/update-plan` — kapak + yöntem + işlem sırası + föyler tam belge (sürüm kilitli, idempotent; üretimdeyse gerekçe zorunlu).
- `POST /api/v1/production/work-orders/:id/actions/release` — `{version, material_ready: true}`.
- `GET /api/v1/production/work-orders/:id/plan-template?source=previous|method` — şablon veya önceki iş emri.
- `GET /api/v1/production/work-orders/:id/document` — FRM-10 verisi.
- `GET/POST /api/v1/settings/machine-groups`, `/machines`, `/operation-types` ve `.../:id/actions/update`.
- `GET/POST /api/v1/users/staff`, `/users/job-titles` ve `.../:id/actions/update`; `GET /api/v1/users/staff/options` (seçim listesi; iş emri düzenleme izniyle).

## Ekranlar
- **İş emirleri:** satırdan ayrıntı: Kapak, İşlem sırası (ekle/sil/sırala, şablon, önceki iş emrinden kopyala), Operasyon föyleri; Üretime aç; Yazdır (FRM-10).
- **Tanımlar** sekmesi (tek yerde, alt başlıklarla): Personel, Görevler, Makine ve ekipman, Tezgâh grupları, İşlem türleri, Dış proses türleri (ayrı sekmeden buraya taşınır). Her liste kendi izniyle; kullanılmış kayıt silinmez, pasife alınır; her değişiklik audit'li.
- Kullanıldığı yerden hızlı ekleme: iş emri işlem sırasında "+ Yeni makine" (izni varsa).
- Firma bilgilerine iş emri formu doküman bilgileri ve varsayılan sorumlular (Personel listesinden).
- Kullanıcılar ekranında hesabın bağlı olduğu personel görünür.

## Testler
- Şablonlar: hazır alımda yalnız sabit adımlar ve ek adım reddi; imalat/fasonda siparişteki dış proseslerin yerinde gelmesi; ilk ürün işaretiyle iki adım.
- Doğrulama: tezgâhlı adımda tezgâh grubu, dış proseste tür, "Diğer"de açıklama; föy yalnız tezgâhlı adımda; makine pasifse seçilemez.
- Üretime aç: eksiklerde 422 (yöntem, kafile, işlem sırası, malzeme beyanı); başarıda `released`; tekrar istek tek kayıt; eşzamanlı iki açmadan biri.
- Üretimde değişiklik: gerekçe ve audit.
- Önceki iş emrinden kopyalama.
- FRM-10 verisi: kapak alanları, işlem sırası, föy ve ölçüm sayfası sayısı; fiyat yok.
- Yetki: üretim rolü düzenler ve basar, fiyat görmez; izinsiz 403.

## Kapsam dışı (sonraki adımlar)
- **Adım 11 (MES ve kalite):** işlem sırasının tablet/telefondan doldurulması (başlat/bitir, gerçekleştiren ve kontrol eden onayı, adet, hatalı ürün), ilk parça kontrol ve kumpas/CMM ölçüm değerleri (balon no, nominal, limitler), uygunsuzluk formu, kırılan takım.
- Risk seviyesi (Faz 2).
- Görseller ve teknik resim (dosya deposu, Q08); sertifikalar; girdi kontrol formu; operatör ayar kontrol formu; kesici takım listesi.
- Tezgâh iş listesi ve operatör ataması (planlama); stok modülü (Faz 1) ve satın alma; fason/dış proses gönderimi.

## Ek kararlar (12 Kasım 2026)
- **Risk seviyesi Faz 2'de;** formda alan boş basılır.
- **Hazır alım şablonu:** Parça siparişi → Girdi kontrol → Son kontrol → Paketleme → Sevkiyat.
- **Tanımlar ve Personel bu adımda** (seçenek a): ekranda tek "Tanımlar" bölümü, arka planda her liste kendi modülünde ve kendi izniyle; kapaktaki sorumlular Personel listesinden seçilir.

## Uygulama (12 Kasım 2026)
- **Migration** `20261112000100-work-order-routing.js`: 7 tablo (tezgâh grupları 4 kayıt, makineler, işlem türleri 27 kayıt, görevler 11 kayıt, personel, işlem sırası, operasyon föyü); iş emrine yöntem, ilk ürün, kapak, sorumlu, malzeme beyanı ve üretime açma alanları; `status` listesine `released`; firma profiline iş emri formu bilgisi ve varsayılan sorumlular; 8 izin.
- **Backend:**
  - `core/definitions.js`: tanım listeleri için ortak servis (liste, ekle, güncelle/pasife al; audit, sürüm, idempotency) ve HTTP bağlayıcı.
  - `settings/definitions.js` (tezgâh grupları, makineler, işlem türleri; sistem türünün kategorisi değişmez), `users/staff.js` (görevler, personel; giriş hesabı isteğe bağlı ve tekil).
  - `production/plan.*`: plan okuma, seçenekler, yöntem şablonu ve önceki iş emrinden kopyalama, kaydetme (üretimdeyse gerekçe), üretime açma, FRM-10 verisi.
  - Üretimdeki iş emri sipariş kalemi iptaliyle iptal edilebilir; acil işareti üretimde de kullanılabilir. İş emri listesine yöntem, ilk ürün ve işlem özeti eklendi.
- **Frontend:** "Tanımlar" sekmesi (Personel, Görevler, Makine ve ekipman, Tezgâh grupları, İşlem türleri, Dış proses türleri — eski ayrı sekme buraya taşındı); iş emri ayrıntısı (kapak, işlem sırası, föy, şablon, kopyalama, üretime aç); FRM-10 çıktısı (kapak, işlem sırası, operasyon föyleri, boş kumpas formları); Firma bilgilerinde iş emri formu bilgisi ve varsayılan sorumlular.

### Plandan farklar
- Tezgâh grubu zorunluluğu kayıtta değil **üretime açmada** denetlenir (taslak plan eksik kaydedilebilir). Zorunlu türler: İlk ürün üretimi, Tornalama, Frezeleme, Delik delme, Diş açma; taşlama/honlama/erozyon için grup yok (gruplar sonra detaylandırılınca işaretlenebilir).
- Lazer markalama "elle / diğer" kategorisinde (föy yok); makinesi (LZR-…) seçilebilir.
- Kullanıcılar ekranında bağlı personel gösterilmedi; bağ Personel listesinde (giriş hesabı sütunu) görünür.
- İş emri formu kullanma talimatı sayfası basılmaz (kontrollü doküman firmada).
- "+ Yeni makine" hızlı ekleme yok; makine Tanımlar'dan eklenir.

### Testler
- Birim: `npm test` 66/66 (yeni `tests/unit/routing.test.js`).
- Entegrasyon: `tests/integration/routing.test.js` 8/8 — migration ve izinler; tanım listeleri (tekil kod/ad/sicil, giriş hesabı tekilliği, sistem türü kategorisi, audit); firma profilinde varsayılan sorumlular; yöntem şablonu (yaşam döngüsü, ilk ürün, siparişteki dış prosesler yerinde); hazır alım/föy/makine–grup/ondalık doğrulaması; tekrar istek ve değişmeyen planda sürümün artmaması; üretime açma kapıları (malzeme beyanı, kafile, tezgâh grubu) ve eşzamanlı açma; üretimde gerekçe ve audit; önceki iş emrinden kopyalama (pasif makine boşalır); hazır alım iş emrinin açılması; FRM-10 verisi (fiyat yok); yalnız okuma izniyle 403; üretimdeki iş emrinin kalem iptaliyle iptali.
- Ekranlar tarayıcıda elle denenmedi; frontend derlemesi temiz.
