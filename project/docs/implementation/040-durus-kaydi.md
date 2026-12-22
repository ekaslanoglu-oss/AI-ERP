# Adım 40 — Tezgâh duruşu (K-126)
22 Aralık 2026 • Durum: **uygulandı** (dal `ekim-calisma`). Canlı Neon'a migration `20261222000400-downtime-logs` gönderimden önce uygulanır (`btree_gist` eklentisi gerekir; Neon'da var).

## Kararlar (kullanıcı, 22 Aralık)
- Açık duruşlu tezgâhta iş başlatma / yeni ayar yalnız onayla; onaysız 409 `MACHINE_DOWNTIME_OPEN`.
- Arıza ve bakım emirleri duruşu kendisi açar / kapatır; tablette ARIZA nedeni arıza emri (BKM) açar.
- Duruşu talaşlı yetkili personel açar (`starts_machining` veya `works_machining`).
- Neden listesi Yaren'in Tanımlar → Duruş nedenleri ekranından (`system.downtime_reasons`), tür ve "açıklama zorunlu" eklendi.

## Veri
- `mes.downtime_logs`: tezgâh, neden, kaynak (`shop_floor` / `office` / `maintenance`), açıklama, başlangıç + açan personel, bitiş + kapatan personel + bitiş kaynağı (`shop_floor` / `office` / `maintenance` / `operation_start`), bakım emri.
- Kısıtlar: tezgâhta tek açık duruş (`downtime_logs_open_unique`), aralık çakışması yok (`EXCLUDE USING gist`), bitiş > başlangıç, bakım kaynağı ⇔ bakım emri. Zamanlar milisaniyeye kırpılır (istemciye giden ISO ile DB değeri aynı; düzeltmede sınır çakışması olmaz).
- `system.downtime_reasons`: `category` (planned / unplanned), `note_required`, `system_role` (breakdown / maintenance, tekil). Sistem nedenlerinin kodu, türü ve etkinliği değişmez, silinmez (`SYSTEM_DEFINITION`); adı değişir. Tohum kayıtları audit'siz (önceki tohum tanımlarla aynı).
- İzinler `mes.downtime.read`, `mes.downtime.correct` (yalnız `system_admin` varsa eklenir; `ADMIN_PERMISSIONS`).

## Kurallar
- Bağımlılık yönü: production → machines → mes, settings → mes; mes hiçbir modülü içe aktarmaz. Duruş satırı adım / iş emri tutmaz.
- Kilit sırası: (iş emri) → tezgâh → duruş satırı. Tablet duruş komutu iş emri kilitlemez; tezgâhı FOR UPDATE kilitler (bakım komutlarıyla aynı). Atölye başlat / yeni ayarı tezgâhı bakım denetiminde FOR SHARE kilitler: eşzamanlı duruş ya kontrolden önce görünür ya da başlatmadan sonra açılır.
- Tablet (`/production/shop-floor/machines`, `.../:id/actions/start-downtime|end-downtime`): PIN, idempotent komut, terminal hesabı (`SHOP_TERMINAL_REQUIRED`), talaşlı yetki (`STAFF_NOT_AUTHORIZED_FOR_DOWNTIME`), etkin tezgâh (`INVALID_MACHINE`), etkin neden (`INVALID_REASON`), açıklama zorunluluğu (`DOWNTIME_NOTE_REQUIRED`), BAKIM seçilemez (`SYSTEM_REASON_FROM_MAINTENANCE`), ikinci açık duruş `DOWNTIME_ALREADY_OPEN`, açık duruş yoksa `NO_OPEN_DOWNTIME`, emre bağlıyı bitirme `DOWNTIME_LINKED_TO_MAINTENANCE`. ARIZA: arıza emri açılır (audit'te bildiren personel), önceki açık duruş kesintisiz arızaya devredilir.
- Başlat / yeni ayar: `end_downtime: true` verilmişse açık duruş `operation_start` ile kapanır (adımın audit'inde `downtime_closed`); emre bağlı duruşta `MACHINE_UNDER_MAINTENANCE` (bakım denetimi zaten engeller). Adım ayrıntısındaki tezgâh listesi açık duruşu taşır.
- Bakım emri: arıza açılınca duruş açar (neden verilmezse ARIZA; BAKIM rolündeki neden reddedilir), planlı bakım başlayınca BAKIM duruşu; tamamla / iptalde kapanır ve tezgâhı hâlâ durduran emir varsa onun duruşu aynı andan açılır.
- Ofis (`/api/v1/mes/downtime`): liste (tezgâh, neden, İstanbul günü aralığı, süren / biten; özet aralıkla kırpılmış dakika, neden bazında), ayrıntı, seçenekler; geçmişe kayıt (gelecek `DOWNTIME_IN_FUTURE`; tarayıcı saati farkı için en çok 2 dk ilerideki zaman sunucunun şimdisine çekilir, ters aralık `INVALID_PERIOD`, çakışma `DOWNTIME_OVERLAP`, sistem nedeni reddedilir); düzeltme (sürüm, gerekçe zorunlu, yeniden açılmaz `DOWNTIME_CANNOT_REOPEN`, emre bağlıda yalnız açıklama). Audit: `mes.downtime.started|ended|recorded|corrected`.
- Tanımlar: açık duruşlu tezgâh pasife alınmaz (`MACHINE_HAS_OPEN_DOWNTIME`).
- Pano: açık duruşlu ve arızada olmayan tezgâh `stopped` ("Duruşta"); arıza / bakım `down` önceliklidir.

## Ekran
- Atölye (tablet) → "Tezgâhlar": durum kartları, duruş başlat (neden düğmeleri, açıklama), duruşu bitir, "Arızaya çevir". Başlat ve yeni ayar formunda açık duruş uyarısı + onay kutusu; bakımdaki tezgâh uyarısı.
- Üretim → Duruşlar: süzgeçler, süre özeti (plansız / planlı, nedene göre), liste, geçmiş duruş kaydı, düzeltme.
- Ana Sayfa tezgâh kartı: "Duruşta" (turuncu), neden ve süre. Tanımlar → Duruş nedenleri: tür, açıklama zorunlu, sistem sütunu; sistem satırında kod ve tür kilitli.

## Testler
`tests/integration/downtime.test.js`: migration / tohumlar / izinler / foundation; tablet listesi ve yetkisi; doğrulama, hesap ve personel kuralları, yanlış PIN, pasif neden, tekrar istek, ikinci açık duruş ve eşzamanlı açma; başlatma ve yeni ayarda onay kuralı, adet kaydının etkilenmemesi, adım ayrıntısı; eşzamanlı yeni ayar × bitirme ve duruş × onaysız ayar (kilitlenme ve çakışma yok); tabletten arıza (BKM, kesintisiz devir, tezgâh kilidi, bakımla kapanma); ofis arızası + planlı bakım iç içe (yeniden açılma), iptal; ofis listesi / özet / yetki / geçmişe kayıt / çakışma / eşzamanlı kayıt; düzeltme (sürüm, gerekçe, emre bağlı satır, ofisten kapatma); tanım koruması ve tezgâh pasife alma; audit ve PIN sızmaması. Birim: `tests/unit/downtime.test.js` (girdiler, pano önceliği, başlatma kuralı).
