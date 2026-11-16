# Adım 11 — Atölye takibi, ilk parça onayı, ölçüm ve uygunsuzluk
13 Kasım 2026 • Durum: **uygulandı**; Neon migration `20261114000100-shop-floor` uygulandı. Ekranlar tarayıcıda/tablette henüz denenmedi.

4. dilimin dördüncü adımı: Teklif → Sipariş → İş emri hazırlığı → **operatör ve kalite**. FRM-10'un uygulamada doldurulan sütunları (gerçekleştiren, kontrol eden, tarih, adet, hatalı ürün, uygunsuzluk no) ve kumpas ölçüm formu tablet/telefondan dijital doldurulur (K-043). Kararlar K-044…K-050 (`decisions.md`). Gerçek müşteri verisi, kişi adları ve teknik resimler repoya, belgeye veya teste girmez; örnekler uydurmadır.

## Kararlar (13 Kasım 2026, kullanıcı)
- **K-044 Atölye terminali ve PIN:** tablet/telefon ortak bir kullanıcı hesabıyla ("Atölye terminali" rolü, `production.shop-floor.use`) açık kalır. Her işlemde personel listeden adını seçer ve kendi PIN'ini girer. PIN 4–6 rakam, scrypt ile özetlenir. Yönetici geçici PIN verir; personel ilk kullanımda kendi PIN'ini belirler. 5 yanlış denemede o personelin PIN'i 15 dakika kilitlenir; yönetici kilidi açabilir.
- **K-045 Kısmi aktarım:** bir adım, önceki miktarlı adımın en az bir sağlam parçası olunca başlar. Bir adımda girilen sağlam + hatalı toplam, önceki miktarlı adımın sağlam toplamını (ilk miktarlı adımda iş emri adedini) aşamaz. Sağlam adet operatörün girdiği değerdir; kalite onayı beklenmez (seçenek A).
- **K-046 Kontrol eden:** her adet kaydı, görevi **kalite** bölümünde olan bir personelin PIN'iyle onaylanır; kaydı gerçekleştiren kendi kaydını onaylayamaz. Kontrol türündeki adımlarda (girdi, ara, son kontrol, CMM) kaydı kalite personeli girer ve kayıt onaylı sayılır.
- **K-047 İlk parça onayı:** talaşlı (föylü) adım başlatılınca ilk parça ölçülür; kalite onaylamadan adet kaydı girilemez. Tezgâh, program veya bağlama değişince operatör **Yeni ayar** açar ve onay yeniden istenir (K-042). Red uygunsuzluk raporu açar; o ayarda üretim durur, yeni ayar gerekir.
- **K-048 Ölçüler:** karakteristikler (balon no, tanım, nominal, alt/üst limit, birim, ölçüm aleti; veya uygun/uygun değil türü) iş emrinin işlem adımında tanımlanır — talaşlı ve kontrol adımlarında. "Önceki iş emrinden kopyala" bunları da getirir. Ara ölçümler föydeki (yoksa kapaktaki) ölçüm oranına göre adet kaydıyla girilir; eksik ölçüm uyarılır. Tolerans dışı değer silinmez, kaydedilir ve o parça hatalı sayılmak zorundadır (B06).
- **K-049 Uygunsuzluk (UYG) raporu:** numara `UYG-2026-0001`. Hatalı adet girilince veya ilk parça reddedilince açılır; etkilenen adet bloke olur, iş emrinin kalanı devam eder (B04). Kalite karar verir: **Hurda**, **Yeniden işlem**, **Olduğu gibi kullan** (müşteri sapma onay no zorunlu), **İade**. Olduğu gibi kullanılan adet sağlama döner; yeniden işlemde kalite kontrolden sonra kabul edilen adet sağlama döner; hurda ve iade dönmez. Basılabilir.
- **K-050 Tesviye şablonda:** imalat şablonunda işlem sonrası dış proseslerden (yoksa son kontrolden) hemen önce **Tesviye** adımı gelir; planlamacı gereksizse siler.

## Akış
1. Planlamacı iş emri planında talaşlı ve kontrol adımlarına **ölçüleri** girer (balon no, nominal, limitler…). Üretime açar (Adım 10).
2. **Atölye** ekranı (tablet): üretimdeki iş emirleri ve adımları; tezgâh grubuna göre süzülür.
3. **Başlat:** personel + PIN; tezgâh grubu olan adımda o gruptan gerçek makine seçilir. Talaşlı adımda ayar 1 açılır, ilk parça beklenir.
4. **İlk parça ölçümü:** ölçen kişi PIN'iyle her karakteristiğin değerini girer. **Kalite kararı:** kalite personeli PIN'iyle onaylar veya reddeder. Ölçümde tolerans dışı değer varsa onay verilemez. Red → UYG raporu (1 adet), ayar durur.
5. **Adet kaydı:** gerçekleştiren + PIN; sağlam adet, hatalı adet, not; ölçüm oranına göre örnek parça ölçümleri. Hatalı adet > 0 ise uygunsuzluk açıklaması zorunlu, UYG raporu açılır.
6. **Kontrol et:** kalite personeli PIN'iyle kaydı onaylar.
7. **Bitir:** önceki adımlar bitmiş, bütün kayıtlar onaylı, açık UYG ve bekleyen ilk parça yoksa adım tamamlanır. Son adım bitince iş emri **Tamamlandı**.
8. Sipariş ve yaşam döngüsü adımları (hammadde/parça/fason siparişi) miktarsızdır: yalnız başlat ve bitir.
9. **Kalite kutusu** (atölye ekranında): kontrol bekleyen kayıtlar, ilk parça kararları ve açık UYG raporları; karar formları.
10. **Uygunsuzluklar** sekmesi (ofis): liste, ayrıntı ve UYG raporu çıktısı.
11. FRM-10 çıktısında işlem sırası tablosu dolu (başlangıç, bitiş, adet, gerçekleştiren, hatalı, UYG no, kontrol eden) ve kumpas ölçüm formu ölçülerle ve değerlerle dolu basılır.

## Kurallar
- Başlama: önceki miktarsız adımlar bitmiş ve önceki miktarlı adımın sağlam adedi > 0 olmalı.
- Başlamış adım plandan değiştirilemez, silinemez, yeri değişemez; başlamamış adımlar serbest (gerekçe zorunlu, Adım 10).
- Herhangi bir adımı başlamış iş emri sipariş kalemi iptaliyle iptal edilemez.
- Kayıtlar silinmez: yanlış kayıt `production.operations.correct` izniyle gerekçeli iptal edilir. UYG raporu açılmış kayıt ve sonraki adımın kullandığı adet iptal edilemez.
- Ölçümler değişmez; ilk parçada yeniden ölçüm eklenebilir, eski değerler kalır.
- Her komut Idempotency-Key, tek transaction ve audit'lidir. PIN hatası sayaçla ayrı transaction'da işlenir (komut geri alınsa da sayılır).

## Tablolar (migration `20261114000100-shop-floor.js`)
- `system.staff`: `pin_hash`, `pin_temporary`, `pin_failed_attempts`, `pin_locked_until`, `pin_changed_at`.
- `production.operation_types`: Tesviye'ye sistem kodu `deburring`.
- `production.work_orders`: durum `completed`, `completed_at`.
- `production.work_order_operations`: durum `started` / `completed`; başlatan, bitiren (personel) ve zamanları; `first_piece_required` (başlarken dondurulur).
- `production.work_order_characteristics`: adımın ölçüleri (balon no, tanım, tür `variable`/`attribute`, nominal, alt/üst limit, birim, ölçüm aleti).
- `production.operation_setups`: ayar (makine, başlatan, ilk parça durumu `not_required`/`pending`/`approved`/`rejected`, karar veren).
- `production.operation_entries`: adet kaydı (gerçekleştiren, sağlam, hatalı, not, kontrol durumu `pending`/`approved`/`cancelled`, kontrol eden).
- `quality.measurements`: ölçüm (karakteristik, ilk parça veya örnek, parça no, değer veya uygun/uygun değil, sonuç, ölçen, alet).
- `quality.nonconformances`: UYG raporu (numara, iş emri, adım, ayar/kayıt, kaynak, adet, açıklama, tespit eden, durum `open`/`rework`/`closed`, karar, sapma no, karar veren, kurtarılan adet, kapanış).

## İzinler
- `production.shop-floor.use` — atölye ekranı ve PIN'li üretim işlemleri (başlat, yeni ayar, adet kaydı, bitir). Kalite izni olan hesap da bu ekranı açar (K-060).
- `quality.inspections.decide` — kalite işlemleri (K-055, migration `20261115000100-quality-decide`): ilk parça ölçümü ve kararı, kayıt kontrol onayı, kontrol adımı kaydı, uygunsuzluk kararı, yeniden işlem kontrolü. Hesapta bu izin, PIN sahibinde kalite bölümü birlikte aranır; "Atölye terminali" rolünde yoktur, kaliteci kendi hesabını kullanır.
- `production.operations.correct` — adet kaydını gerekçeyle iptal.
- `users.staff.pin` — personele geçici PIN verme, kilidi açma.
- `quality.nonconformances.read` — Uygunsuzluklar ekranı ve raporu.
- Migration ayrıca "Atölye terminali" rolünü açar (yalnız `production.shop-floor.use`).

## Kapsam dışı
- Kırılan takım, görseller ve balonlu teknik resim (dosya deposu Q08), CMM dosyası içe aktarma, süre/OEE raporu, operatör yetkinliği, tezgâh iş listesi ve planlama.
- UYG kök neden / düzeltici faaliyet (CAPA), müşteri bildirimi; fason/dış proses sevk belgeleri; stok ve mamul girişi; COC ve denetim (K-034, K-035) sevkiyat adımında.

## Uygulama (13 Kasım 2026)
- **Migration** `20261114000100-shop-floor.js`: personel PIN alanları; Tesviye'ye `deburring` kodu; iş emri `completed` ve `completed_quantity`; işlem adımında `short_close_reason`; işlem adımı `started`/`completed` ve başlatan/bitiren; 5 tablo (ölçüler, ayarlar, adet kayıtları, ölçümler, UYG raporları); 4 izin ve "Atölye terminali" rolü (yalnız `system_admin` varsa).
- **Backend:**
  - `users/pin.js`: PIN özeti (scrypt), zayıf PIN reddi, doğrulama (hatalı deneme ayrı transaction'da), kendi PIN'ini belirleme, yönetici geçici PIN ve kilit açma (`/users/staff/:id/actions/set-pin|unlock-pin`).
  - `production/shop-floor.*`: pano, adım ayrıntısı, kalite kutusu ve PIN'li komutlar (`/production/shop-floor/...`); kısmi aktarım hesabı; iş emri kilidiyle sıralı işlem; ofis için `/work-orders/:id/progress` ve `/operation-entries/:id/actions/cancel`.
  - `quality/nonconformances.js` (UYG raporu, `/quality/nonconformances`), `quality/measurements.js` (sonuç DB'de limitlerle hesaplanır).
  - Plan: ölçüler adımda (talaşlı ve kontrol adımları; balon no adımda tekil); başlamış adımlar kilitli, yöntem kilitli; imalat şablonunda Tesviye; FRM-10 verisine uygulama sütunları ve kumpas formu verisi; başlamış adımı olan iş emri iptal edilemez.
- **Frontend:** Atölye sekmesi (iş listesi, adım ekranı, kalite kutusu, PIN değiştir); iş emri ayrıntısında ölçü düzenleyici, üretim takibi ve kayıt iptali; FRM-10 işlem sırası ve kumpas formları dolu; Uygunsuzluklar sekmesi ve UYG raporu çıktısı; Tanımlar → Personel'de PIN durumu, PIN verme, kilit açma; iş emirleri listesinde sıradaki adım ve "Tamamlanan" süzgeci.

### Plandan farklar ve varsayımlar
- **K-051 (13 Kasım 2026, kullanıcı):** ilk parça yalnız CNC (tezgâh gruplu) talaşlı adımda istenir; taşlama, honlama, erozyon gibi grupsuz adımlarda istenmez (bunlar fasona gider). Kontrol türündeki adımlarda kaydı kalite personeli girer ve kayıt ikinci onay beklemeden onaylı sayılır (onaylandı).
- **İlk ürün (FAI) adımları yan adımdır:** ilk ürün adımları bitmeden seri adım başlamaz. **İlk ürünler kafileye dahildir (K-052):** ilk ürün üretimi kafileden planlanan adedi kadar alır (kafileyi aşamaz), kontrolünün sınırı üretiminin sağlamıdır. İlk ürünlerin tükettiği adet sonraki ilk seri adımdan düşülür (kafile 10, ilk ürün 2 → seri talaşlı adımlar 8). Kabul edilen ilk ürünler, içeride talaşlı olmayan ilk seri adımda (tesviye, dış proses, kontrol) kafileye geri katılır (8 + 2 = 10); reddedilen ilk ürün katılmaz. **Katılma adımı planda seçilir (K-054):** ilk ürün yalnız ilk operasyondan geçtiyse planlamacı "İlk ürünler hangi adımda kafileye katılır?" alanında seriyle birlikte devam edeceği adımı seçer (`first_articles_join`; tek adım, ilk ürün üretiminden sonraki seri adım); seçilmezse otomatik kural (talaşlı olmayan ilk seri adım) geçerlidir.
- **İlk parça onayını kapatma (K-053):** iş emri planında CNC adımının "İlk parça onayı" kutusu kaldırılırsa (`first_piece_waived`) o adımda ilk parça istenmez. Yalnız planlamacı (`production.work-orders.update`) yapar; atölyede kapatılamaz. Kapatılan adım numaraları plan audit kaydına yazılır; başlamış adımda değişmez; "önceki iş emrinden kopyala" bu işareti taşımaz.
- **Eksik kapatma:** kalan adedi olan adım yalnız gerekçeyle bitirilir (`short_close_reason`, audit); sonraki adımlar sağlam adetle sürer; iş emri tamamlanınca `completed_quantity` (son seri adımın sağlamı) kaydedilir ve listede "eksik" görünür.
- Sipariş adımları (hammadde/parça/fason siparişi) miktarsızdır; sonraki adım bunlar **bitmeden** başlayamaz.
- Adet tam sayıdır (parça). Ara ölçüm eksikliği yalnız uyarıdır; adımı bitirmeyi engellemez.
- Uygunsuzluk raporu açılmış adet kaydı iptal edilemez; raporun kendisi iptal edilmez (kalite kararıyla kapanır).
- Ölçüm aleti serbest metin (ör. KMP-05); makine/ekipman listesine bağlanması ve kalibrasyon kontrolü sonraki adımda.
- "Atölye terminali" rolü migration'la açılır; terminal kullanıcısını yönetici Kullanıcılar ekranından bu rolle oluşturur.

### Testler
- Birim: `tests/unit/shop-floor.test.js` (ondalık birim, kısmi aktarım hesabı, PIN kuralları ve özet, atölye girdileri, ölçü şeması).
- Entegrasyon: `tests/integration/shop-floor.test.js` (10 bölüm; 10. bölüm ilk ürün yan adımı, CNC dışı adımda ilk parça istenmemesi, eksik kapatma ve tamamlanan adet) — migration ve izinler; PIN (geçici, zorunlu değişiklik, zayıf PIN, 5 hatada kilit, açma, sızıntı yok); şablonda Tesviye; ölçü kuralları; miktarsız sipariş adımı; kontrol adımında kalite personeli; kısmi aktarım sınırı ve eşzamanlı kayıt; ilk parça (makine, tolerans dışı ölçüm saklanır, red → UYG, yeni ayar, ölçülmeden onay yok); tolerans dışı parça hatalı sayılmalı; kontrol eden kalite ve farklı kişi; tekrar istek; UYG kararları ve kurtarılan adet; başlamış adım ve yöntem kilidi; iş emri iptal kısıtı; kayıt iptali ve kullanılmış adet; iş emrinin tamamlanması; FRM-10 ve kumpas verisi; audit'te personel kimliği, PIN yok.
- Test DB sıfırlaması `quality` şemasını da siler.
- Ekranlar tarayıcıda elle denenmedi; frontend derlemesi temiz.
