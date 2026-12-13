# Adım 25 — Planlama: çalışma takvimi, tezgâh çizelgesi, elle sıra, termin riski (K-108)
13 Aralık 2026 • Durum: **uygulandı** (kod + Neon test branch'inde `neondb_test` entegrasyon testi). Canlı Neon'a migration `20261213000300-planning`
gönderimden önce uygulanır.

Kaynak: `admasol-erp-mes` projesinin `planning` modülü ([aktarım planı](../v3/admasol-erp-mes-aktarim.md)). Kaynak proje bu bilgisayarda olmadığı için iş kuralları
kullanıcıya soruldu (13 Aralık 2026); kod kopyalanmadı.

## Kararlar (13 Aralık 2026, kullanıcı)
- **Çalışma saatleri değişken**: ekrandan girilir (haftalık saatler + tatil / özel günler). Önceki sabit "hafta içi 08:00'den 8 saat" varsayımı kalktı;
  başlangıç takvimi aynı (Pzt–Cum 08:00–16:00).
- **İş sırası: otomatik + elle düzeltme.** Sistem önerir; planlamacı tezgâhın sırasını değiştirir ve aynı gruptaki başka tezgâha iş alır.
- **Atölye: yalnız sıra gösterilir.** Tablette adımın yanında "Plan: CNC-201 · 1. sıra"; plan dışı iş başlatılabilir.
- **Uyarılar: termine yetişmeyecek işler; bakım / arıza kapasiteden düşülür.** Tezgâh grubu doluluk yüzdesi istenmedi.

## Ekranlar
- **Üretim → Planlama**
  - *Çizelge*: tezgâh başına çubuklar (çalışan, sıradaki, 📌 elle sıralı, acil, termine yetişmeyen kırmızı çerçeve, süre bilinmiyor kesikli), bakım / arıza
    taralı. Bir çubuğa tıklayınca iş emrinin bütün adımları işaretlenir. Altında **termin riski** tablosu (tahmini bitiş, yetişiyor / yetişmiyor / ufuk dışı)
    ve tezgâh bulunamayan adımlar.
  - *Sıra düzenle*: tezgâh seçilir; planlı işler ▲▼ ile sıralanır, aynı gruptaki diğer tezgâhlardan iş alınır; **Sırayı kaydet** listedeki bütün işleri bu
    tezgâhta sabitler. **Elle sırayı kaldır** işleri otomatik sıraya döndürür.
  - *Çalışma takvimi*: gün başına bir veya birden çok aralık (öğle arası: 08:00–12:00 + 13:00–17:00; gece vardiyası iki güne bölünür, bitiş en geç 24:00);
    tatil (kapalı) veya o güne özel saat.
- **Ana Sayfa → Makine çizelgesi**: aynı hesap (ortak grafik `features/production/schedule-chart.jsx`); arızalı tezgâh "Arızalı / bakımda".
- **Atölye tableti**: planlı adımın planlanan tezgâhı ve sırası.

## Hesap (`production/schedule-engine.js`, saf fonksiyonlar; her okumada yeniden)
- **Ufuk**: bugünden 90 takvim günü. Saat dilimi Türkiye (UTC+3, yaz saati yok).
- **Takvim**: özel gün varsa o günün yerine geçer (kapalı = çalışılmaz); yoksa haftanın günü aralıkları. Bütün tezgâhlar aynı takvimle çalışır.
- **Bakım / arıza düşümü**: açık / süren arıza ve süren planlı bakım, şimdiden o (ya da sıradaki) çalışma gününün sonuna kadar tezgâhı kapatır (onarım süresi
  bilinmez; her okumada yenilenir). Etkin bakım planı tarihinde (geçmişse bugün) ve aralıkla tekrarlarında, günün başından itibaren o planın son 5 tamamlanan
  emrinin ortalama süresi kadar (geçmiş yoksa bütün gün) kapalıdır.
- **Süre**: föyden ayar + kalan adet × birim süre (başlamış adımda ayar yok); birim süre yoksa 60 dk sayılır ve "süre bilinmiyor" işaretlenir.
- **Tezgâh**: başlamış adım son ayarın tezgâhında; elle sıralanan kendi tezgâhında; kalan planlı adım planın tezgâhında, plan yalnız grup seçmişse grubunda
  **işin en erken bitebileceği** tezgâhta (bakım / arıza dahil). Grupta etkin tezgâh yoksa "tezgâh bulunamayan adımlar".
- **Sıra**: başlamış → elle sıralanan (konum) → otomatik (acil → termin → iş emri → adım).
- **Bağımlılık**: adım, tezgâhındaki önceki işten ve iş emrindeki önceki tezgâh adımından sonra başlar. Elle sıra buna ters düşerse (sonraki adım önce
  sıralanmışsa) o adımda bağımlılık yok sayılır ve uyarı gösterilir. Tezgâhsız adımlar (tesviye, kontrol, dış proses) süre almaz.
- **Termin riski**: iş emrinin son tezgâh adımının tahmini bitiş günü, kalem (yoksa sipariş) termininden sonraysa "yetişmiyor"; ufku aşarsa "bilinmiyor".

## Atölyede planlanan tezgâh
Elle sıraya konan planlı adımda tabletteki "planlanan tezgâh" sıradaki tezgâhtır (yoksa iş emri planındaki). Başlatmada farklı tezgâh seçmek önceki gibi
gerekçe ister (`MACHINE_CHANGE_REASON_REQUIRED`); sıra başlatmayı engellemez.

## Yetki
| İzin | İş |
|---|---|
| `production.schedule.read` | Çizelge ve termin riski (Planlama ekranı) |
| `production.schedule.update` | Tezgâh sırasını kaydetme / kaldırma |
| `machines.calendars.read` | Çalışma takvimini görme |
| `machines.calendars.update` | Haftalık saatler, tatil / özel gün ekleme ve silme |

Ana Sayfa makine panosu önceki gibi `production.work-orders.read` ister. Migration izinleri yalnız `system_admin` rolüne verir (Q13).

## Uçlar
`GET /production/schedule`, `POST /production/schedule/machines/:id/actions/save` (`{version, operation_ids}`; ilk kayıtta `version: null`, boş liste elle sırayı
kaldırır), `GET /production/machine-board` (aynı biçim), `GET /machines/calendars/default`,
`POST /machines/calendars/default/actions/update-week|add-exception|remove-exception` (`version` takvim sürümü). Tablet `GET /production/shop-floor/work-orders`
adımlarında `schedule: {machine_code, position, start, pinned}`.

## Veri (migration `20261213000300-planning.js`)
- `system.work_calendars` (tek varsayılan "Firma takvimi", `Europe/Istanbul`; sürüm kilidi bütün takvim değişikliklerinde), `system.calendar_shifts`
  (gün 1–7, başlangıç < bitiş), `system.calendar_exceptions` (gün tekil; saat yoksa kapalı).
- `production.machine_schedules` (tezgâh başına sıra başlığı, sürüm kilidi), `production.schedule_slots` (adım tekil, sıra içinde konum tekil).
  Katalogdaki `starts_at` / `ends_at` / `locked` alınmadı: zaman her okumada hesaplanır. Bir adım başka tezgâhın sırasına alınınca eski sıradan silinir ve
  o sıranın sürümü artar.

## Varsayımlar (onay bekliyor)
- Takvim bütün tezgâhlar için tek (tezgâh başına vardiya yok).
- Açık arıza onarım süresi bilinmediği için tezgâh şimdiden o çalışma gününün sonuna kadar kapalı görünür; çizelge her okumada yeniden hesaplandığından arıza emri
  tamamlanınca (veya iptal edilince) tezgâhın kalan saatleri hemen yeniden kullanılır, gün sonu beklenmez. Ertesi gün arıza sürüyorsa yine o gün kapatılır (kullanıcı kararı, 13 Aralık 2026).
- Elle sıralanan işler tezgâhta otomatik işlerin önündedir (acil iş bile elle sıranın arkasına gelir).
- Planlı bakım günün başında yapılır.

## Testler
- `tests/unit/machine-board.test.js` (çizelge hesaplayıcısı): takvim (tatil, özel gün, bölünmüş vardiya, 24:00, ufuk), bakım engelleri (arıza, gecikmiş ve
  tekrarlanan plan, ortalama süre, süren bakım), süre, sıra (başlamış, acil, termin), grup ataması (arızalı tezgâhtan kaçınma), elle sıra önde, bağımlılık
  ve çelişen elle sıra, ufuk dışı, girdiler ve izinler.
- `tests/integration/planning.test.js`: migration ve varsayılan takvim; takvim komutları (çakışma, sürüm, tekrar istek, tatil / yarım gün, silme, audit);
  otomatik çizelge ve termin riski; elle sıra (uyumsuz tezgâh, planlanamayan adım, tekrar istek, sürüm, tezgâhlar arası taşıma, eşzamanlı kayıt, kaldırma,
  audit); arıza tezgâhı durdurur; tablette planlanan tezgâh ve sıra; yetkiler.
