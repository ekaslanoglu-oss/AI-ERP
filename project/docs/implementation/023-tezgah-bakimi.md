# Adım 23 — Tezgâh bakımı: bakım planı, bakım / arıza emri (K-106; admasol-erp-mes aktarımı)
13 Aralık 2026 • Durum: **uygulandı** (kod + Neon test branch'inde `neondb_test` entegrasyon testi). Canlı Neon'a migration `20261213000100-maintenance`
gönderimden önce uygulanır.

Kaynak: `admasol-erp-mes` projesinin `maintenance` modülü ([aktarım planı](../v3/admasol-erp-mes-aktarim.md)). Kaynak proje bu bilgisayarda olmadığı için
iş kuralları kullanıcıya soruldu (13 Aralık 2026); kod kopyalanmadı.

## Kararlar (13 Aralık 2026, kullanıcı)
- **Periyot yalnız gün aralığı.** "Her N günde bir"; çalışma saati sayacı yok (tezgâh çalışma verisi MES ile, Adım 27).
- **Tezgâh kilidi: engellensin.** Bakımdaki / arızalı tezgâhta atölyede iş başlatılamaz.
- **Durum akışı: Açık → Devam ediyor → Tamamlandı → Onaylandı** (açık / sürerken gerekçeli iptal).
- **Arıza kaydını ofis ekranından yetkili kullanıcı açar.** Atölye tableti bu adımda değişmez.

## Akış
1. **Üretim → Bakım → Bakım planları → + Yeni plan**: tezgâh, plan adı (ör. Yağ değişimi), aralık (gün), sıradaki tarih, talimat.
   Liste tarihi geçen / 7 gün içinde olan planları renkli gösterir; süzgeçle yalnız onlar listelenir.
2. **Plan → Bakım emri aç**: planlı bakım emri (`BKM-2026-0001`) açılır; tezgâh ve plan tarihi plandan gelir. Plan başına aynı anda tek açık / süren emir.
3. **Bakım / arıza emirleri → + Arıza bildir**: tezgâh + açıklama. **Kayıt anında tezgâh durur.**
4. **Emir → Başla** (planlı bakımda tezgâh bu anda durur) → **Tamamla** (yapılan iş + süre, dakika; tezgâh serbest kalır) → **Onayla**.
   Planlı bakım tamamlanınca planın sıradaki tarihi **tamamlanma günü + aralık** olur.
5. **İptal**: açık veya süren emir, gerekçeyle; tezgâh serbest kalır, plan tarihi değişmez.
6. **Tezgâh durumu** sekmesi: etkin tezgâhlar; çalışabilir / durdu, durduran emir, açık ve onay bekleyen emir sayısı, en yakın plan tarihi.

## Tezgâh kilidi
| Emir | Tezgâhı durdurur |
|---|---|
| Arıza: açık, devam ediyor | Evet |
| Planlı bakım: açık (başlamamış) | Hayır |
| Planlı bakım: devam ediyor | Evet |
| Tamamlandı, onaylandı, iptal | Hayır |

Atölyede **Başlat** ve **Yeni ayar** komutları seçilen tezgâh durmuşsa `409 MACHINE_UNDER_MAINTENANCE` döner (`production` → `machines` public index,
`buildMaintenanceGuard`). Denetim tezgâh satırını `FOR SHARE` kilitler; arıza açma / bakım başlatma aynı satırı `FOR UPDATE` kilitler: eşzamanlı istekte
atölye bakımı görmeden başlatamaz. Zaten süren adım durdurulmaz (arıza iş sırasında da bildirilebilir).

## Yetki
| İzin | İş |
|---|---|
| `machines.maintenance-plans.read` | Plan listesi ve ayrıntısı |
| `machines.maintenance-plans.create` / `.update` | Plan açma; düzenleme, pasife alma / etkinleştirme |
| `machines.maintenance-orders.read` | Emir listesi, ayrıntı, tezgâh durumu |
| `machines.maintenance-orders.create` | Arıza bildirimi, plandan emir açma, açık / süren emri iptal |
| `machines.maintenance-orders.start` / `.complete` | Başlama; yapılan iş ve süreyle tamamlama (bakım teknisyeni) |
| `machines.maintenance-orders.approve` | Tamamlanan emri onaylama |

Migration izinleri yalnız `system_admin` rolüne verir; diğer rollere Yönetim → Roller'den atanır (Q13).

## Uçlar
`GET /machines/status`, `GET /machines/maintenance-plans` (süzgeç: `machine_id`, `active`, `due=overdue|due_soon`), `GET /machines/maintenance-plans/:id`,
`POST /machines/maintenance-plans`, `POST /machines/maintenance-plans/:id/actions/update`, `GET /machines/maintenance-orders` (süzgeç: `machine_id`, `plan_id`,
`kind`, `status`; `status=active` açık + devam eden), `GET /machines/maintenance-orders/:id`, `POST /machines/maintenance-orders`,
`POST /machines/maintenance-orders/:id/actions/start|complete|approve|cancel`. `/machines/calendars` hâlâ 501.
Komut yanıtları kısa (`id`, `number`, `status`, `version`); ekran ayrıntıyı GET ile okur.

## Veri (migration `20261213000100-maintenance.js`)
- `system.maintenance_plans`: tezgâh zorunlu; `interval_days` 1–3650; `next_due_on` DATE; `(machine_id, lower(name))` tekil.
  Katalogdaki `interval_run_minutes`, `group_id` ve `next_due_at` alınmadı (periyot yalnız gün, plan tezgâh başına, tarih gün düzeyinde).
- `system.maintenance_orders`: `number` tekil (`BKM-YYYY-NNNN`, `core.number_counters`); planlı ⇔ `plan_id` ve `due_on` dolu; başlama / tamamlama
  (yapılan iş + süre) / onay / iptal (gerekçe) alanları durumla CHECK ile tutarlı; plan başına tek açık / süren emir (kısmi tekil indeks).
  Katalogdaki `done_by` yerine `started_by`, `completed_by`, `approved_by`, `cancelled_by`.
- Bakım kaydı olan tezgâh silinmez (FK RESTRICT; K-056 gereği pasife alınır).

## Varsayımlar (onay bekliyor)
- Açık (başlamamış) planlı bakım tezgâhı durdurmaz; yalnız başlayınca durdurur. Arıza açıldığı anda durdurur.
- Tezgâh **tamamlanınca** serbest kalır; onay yalnız kayıt kanıtıdır (onay beklenmeden üretim sürer).
- Onaylayan, tamamlayanla aynı kişi olabilir (küçük ekipte tek sorumlu).
- Plan tarihi, gecikmiş tarihten değil **tamamlanma gününden** ileri alınır; iptal tarihi değiştirmez.
- "Yaklaşıyor" eşiği 7 gün. Bakım süresi (dakika) yalnız kayıttır; OEE / duruş hesabı Adım 27'de.

## Testler
- `tests/unit/machine-maintenance.test.js`: numara biçimi, gün aritmetiği (ay / yıl / artık yıl), tarih durumu (7 gün), tezgâh kilidi kuralı, plan ve emir
  girdileri (aralık, tarih, kısmi güncelleme, arıza / planlı ayrımı, süre, gerekçe), izinlerin yönetici listesinde olması.
- `tests/integration/machine-maintenance.test.js` (8 senaryo): migration ve izinler; plan doğrulama, tekrar istek, ad tekilliği (eşzamanlı), tarih süzgeçleri,
  sürüm kilidi; arıza emri yaşam döngüsü, geçersiz geçişler, eşzamanlı başlama; plandan emir (eşzamanlı tek açık emir), açık plan pasife alınamaz,
  tamamlanınca plan tarihi; listeler; yetkiler (okuyucu, teknisyen onaylayamaz, yetkisiz); audit sırası; bakım kaydı olan tezgâh silinemez.
- `tests/integration/shop-floor.test.js` (modüller arası etki): açık arıza emrinde başlatma ve süren planlı bakımda yeni ayar `MACHINE_UNDER_MAINTENANCE`;
  emir iptal / tamamlanınca devam.
