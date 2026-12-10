# Adım 08 — Teklif
5 Kasım 2026 • Durum: uygulandı; Neon migration 6 Kasım 2026'da uygulandı.

4. dilimin ilk adımı (K-031): Teklif → Sipariş → iş emri → rezerv → operatör. Teklif yalnız müşteriye (Adım 07) bağlıdır. Kalemler parça kartı gelmeden serbest metinle yazılır; parça revizyonuna bağ Adım 11'den sonra eklenir.

Kaynak: firmanın mevcut teklif formu FRM-04 (Rev 00). Formdaki bütün bilgiler ERP'de alan olarak yer alır, çıktı aynı düzende üretilir. Gerçek form ve müşteri verisi repoya, belgeye veya teste girmez; örnekler uydurmadır.

## Verilen kararlar (5 Kasım 2026)
- **Teklif numarası: müşteri ön eki + yıl + müşteri başına 4 haneli sıra.**
  - Örnek: müşteri kodu `ABC-003` → teklifler `ABC20260001`, `ABC20260002`…
  - Sayaç müşteri ön eki ve yıl başınadır (`core.number_counters`, kind `sales.quote:ABC`, year 2026). Her yıl 0001'den başlar.
  - Not: Aynı ön eki paylaşan iki müşteri (`ABC-001` ABC Makina, `ABC-002` ABC Kimya) aynı sayacı kullanır. Böylece numara çakışmaz. Bu durumda sıra, o ön ekteki müşterilerin toplamını gösterir.
  - Numara teklif oluşturulurken verilir, değişmez. İptal edilen teklif numarası boşa düşer; boşluk sadece iptal kaydıyla olur, iptal kaydı da silinmez.
- **Kalem sayısı eki çıktıda üretilir:** `ABC20260001-9KLM`. Numaranın parçası değildir.
- **Revizyon aynı teklif üzerinden yapılır.**
  - Yeni teklif kaydı açılmaz; numara ve ekran aynı kalır.
  - Gönderilmiş teklif "Revize et" ile tekrar taslağa döner, revizyon numarası artar (R0 → R1).
  - Müşteriye giden her sürümün o anki tam hâli değiştirilemez kayıt olarak saklanır (`sales.quote_revisions`). Eski revizyonlar ve çıktıları teklif ekranından görülür.
  - Çıktıda numara: R0 için `ABC20260001-9KLM`, R1 için `ABC20260001-R1-9KLM`.
- **İç onay yok.** Teklifi hazırlayan doğrudan müşteriye gönderir. Katalogdaki `submit` / `approve` eylemleri kaldırılır.
- **Müşteri onayı = kabul.** Formun altındaki "teklifi onaylayan firma" müşteridir. Sipariş ileride kabul edilen tekliften doğar.
- **Fiyat oluşturma isteğe bağlıdır** (kalem başına). Fiyat doğrudan da yazılabilir.
- **CNC işçiliği:** hazırlık (setup) saati parti başına, işleme süresi adet başına ayrı girilir.
- **Banka hesabı para birimi başına:** firma profilinde TRY, USD ve EUR için ayrı banka ve IBAN tutulur. Teklif, kendi para biriminin hesabını basar.
- **Maliyet ve kâr oranı ayrı izinle görülür** (`sales.quotes.costing`). İzni olmayan yalnız fiyatı görür.
- **Teklif başına tek para birimi** (TRY / USD / EUR). Kur takibi yok; farklı para birimindeki maliyeti kullanıcı çevirerek girer.
- **Adet kademeli fiyat gerekmez.** Her kalemde tek adet ve tek birim fiyat vardır. `sales.quote_price_tiers` kurulmaz.

## Plan gözden geçirmesi: düzeltmeler (5 Kasım 2026)
1. **Müşteri yetkilisine FK yok.** Müşteri güncellemesi yetkili listesini tam liste eşitler ve listede olmayanı siler. Teklif yetkiliye FK ile bağlansaydı silme FK hatasıyla 500 dönerdi. Teklif, seçilen yetkilinin adını ve e-postasını kendi alanlarına kopyalar (`contact_name`, `contact_email`); seçim ekranda carinin yetkililerinden yapılır, metin düzenlenebilir.
2. **Müşteri adresi de kopyalanır.** Taslakta adres canlı okunur (fatura adresi, yoksa ilk adres); gönderimde dondurulan kayda yazılır.
3. **Teklif tarihi gönderimde konur.** `quote_date` her gönderimde o günün tarihi (Europe/Istanbul) olur, `valid_until = quote_date + validity_days`. Taslakta tarih boştur, ekranda "gönderimde" görünür. Geriye tarihli teklif çıkmaz; revizyonun tarihi kendi gönderim günüdür.
4. **Numara yılı oluşturma günüdür** (Europe/Istanbul). Süre dolma kontrolü de İstanbul tarihine göredir (DB UTC çalışır).
5. **Komut yanıtları kısadır.** Idempotency kaydı yanıtı en çok 64 KB saklar; 100 kalemli, maliyet satırlı bir teklif bunu aşabilir. Komutlar `{item: {id, number, revision, status, version}}` döner; ekran ayrıntıyı `GET` ile yeniden okur.
6. **Audit özet tutar.** Kalem içerikleri audit'e tek tek yazılmaz (64 KB sınırı); güncelleme audit'i değişen başlık alanlarını ve eklenen/değişen/silinen kalem numaralarını yazar. Gönderilen her sürümün tam içeriği zaten `quote_revisions`'tadır.
7. **Sınırlar:** teklif başına en çok 100 kalem, kalem başına en çok 20 maliyet satırı.
8. **Çıktı belgesi tek yerde üretilir.** Sunucudaki aynı fonksiyon hem gönderimde dondurulan kaydı hem taslak ön izlemesini üretir (`GET /:id/document`). Ekran ayrı bir birleştirme yapmaz; firma profilini okumak için ayrıca `settings` izni gerekmez.
9. **`costing` izni olmayan kullanıcının kalem güncellemesi:** var olan kalemin maliyet satırları ve kâr oranı korunur. Fiyatı hesaplanan bir kalemin fiyatını değiştirirse kalem elle fiyata (`manual`) döner. Yeni kalem yalnız elle fiyatla eklenir. Maliyet satırı göndermek 403 `COSTING_FORBIDDEN`. Dondurulmuş sürümlerde de maliyetler bu izin olmadan gösterilmez.
10. **Hesaplanan fiyatın kaynağı sunucudur.** `price_source = calculated` kalemde gelen `unit_price` yok sayılır; sunucu maliyet satırları ve kâr oranından hesaplar. Hesaplanan kalemde en az bir maliyet satırı ve kâr oranı zorunlu (422 `COSTING_INCOMPLETE`).
11. **Para ve miktar girdileri string'dir** (`"16.50"`); float kabul edilmez. Birim fiyat ve maliyet en çok 4 ondalık, miktar en çok 4 ondalık, oranlar 2 ondalık.
12. **IBAN** boşluksuz saklanır, mod-97 kontrolünden geçer.
13. **Ödeme koşulu varsayılan metni:** vade 0 ise "Peşin", değilse "Fatura tarihinden itibaren N gün içerisinde".

## Formdan alanlara
| Form | ERP |
|---|---|
| Yüklenici firma bilgileri (unvan, adres, vergi dairesi/no, e-posta, banka, IBAN) | Firma profili (`settings`), gönderimde teklife kopyalanır |
| İlgili kişi (yüklenici) | Teklifi hazırlayan kullanıcının adı |
| Teklif verilen firma (unvan, adres, vergi dairesi/no) | Müşterinin cari kaydı; gönderimde kopyalanır |
| İlgili kişi, mail (müşteri) | Carinin yetkililerinden seçilir |
| Teklif no, tarih, geçerlilik süresi | `number`, `quote_date`, `validity_days` → `valid_until` |
| Termin tarihi ("60 iş günü içerisinde") | `lead_time_value` + `lead_time_unit` (iş günü / takvim günü / hafta) |
| Teslimat yeri | `delivery_place` (metin) |
| Nakliye bilgisi ("tarafımıza ait") | `freight_by`: `supplier` / `customer` |
| Ödeme koşulları | `payment_terms` (metin); varsayılan müşterinin vadesinden: "Fatura tarihinden itibaren 30 gün içerisinde" |
| Kalem no, parça no, açıklama, adet, birim fiyat, toplam | `quote_lines` (+ isteğe bağlı teknik resim revizyonu) |
| Genel toplam, KDV dahil (%20) | Hesaplanır; `vat_rate` teklif başına (varsayılan 20, ihracatta 0) |
| Ek bilgi | `notes` (çok satırlı); varsayılan metin firma profilindeki şablondan |
| "… nolu teklif isteğine istinaden" | `customer_rfq_no` |
| FRM-04, yayın tarihi, Rev No | Firma profilinde form kodu / yayın tarihi / form revizyonu; çıktının başlığına basılır |
| Teklif veren / onaylayan firma imza alanları | Çıktıda boş imza blokları; imzalı formun yüklenmesi Adım 10 (dosya temeli) |

## Fiyat oluşturma
Her kalemde isteğe bağlı maliyet satırları (`sales.quote_cost_components`):

| Tür | Girdi | Dayanak |
|---|---|---|
| `setup` CNC hazırlık | saat × saat ücreti | parti |
| `machining` CNC işleme | adet başı saat × saat ücreti | adet |
| `material` Malzeme | tutar | adet veya parti (ör. çubuk malzeme partiye alınır) |
| `external_process` Dış proses | proses adı + tutar (kaplama, ısıl işlem, NDT…) | adet veya parti |
| `other` Diğer | açıklama + tutar | adet veya parti |

- Birim maliyet = Σ(adet başı satırlar) + Σ(parti satırları) / adet.
- Önerilen birim fiyat = birim maliyet × (1 + kâr oranı / 100), kuruşa yuvarlanır. Kâr oranı kalemdedir (`margin_percent`).
- Önerilen fiyat yalnız öneridir: kalemin `unit_price` alanı kullanıcının kabul ettiği ya da yazdığı fiyattır. Kalem, fiyatın nereden geldiğini tutar (`price_source`: `manual` / `calculated`).
- Hesap sunucuda PostgreSQL `NUMERIC` ile yapılır; ekran yalnız anlık tahmin gösterir, kayıtta sunucunun hesabı geçerlidir. Para değerleri API'de string döner (AGENTS.md: NUMERIC string korunur).

## Durum akışı
```
taslak (draft) ──gönder──▶ gönderildi (sent) ──kabul──▶ kabul edildi (accepted)
   ▲                          │  └──ret──▶ reddedildi (rejected)
   └──────revize (R+1)────────┘◀──revize────┘
taslak / gönderildi ──iptal──▶ iptal (cancelled)
```
- Yalnız taslak düzenlenir.
- **Gönder:** en az bir kalem, her kalemde fiyat > 0, firma profili ve teklifin para birimi için banka hesabı tanımlı olmalı. Gönderim anında başlık, kalemler, müşteri ve firma bilgileri, banka, toplamlar ve maliyet satırları `quote_revisions`'a değiştirilemez olarak yazılır.
- **Süresi doldu** ayrı durum değildir: `sent` ve `valid_until` geçmişse ekranda "Süresi doldu" görünür. Süresi dolmuş teklif kabul edilemez (422 `QUOTE_EXPIRED`); revize edilip geçerlilik uzatılarak yeniden gönderilir.
- **Kabul:** müşterinin sipariş/onay referansı (isteğe bağlı) ve not. Kabul edilen teklif revize edilemez; değişiklik siparişte yapılır.
- **Ret ve iptal** gerekçe ister. Reddedilen teklif revize edilip yeniden gönderilebilir.

## Plan
1. **Migration `20261105000100-quotes.js`**
   - `accounting.parties` + `tax_office` (isteğe bağlı, ≤100). Müşteri ve cari formlarına eklenir.
   - **Firma profili** (`settings` modülü sahibi, şema `core`):
     - `core.company_profile`: tek satır (`id = 1` CHECK). Unvan, kısa ad (form başlığı), adres, vergi dairesi, vergi no, e-posta, telefon, form kodu (FRM-04), form yayın tarihi, form revizyonu, varsayılan ek bilgi metni, `version`.
     - `core.company_bank_accounts`: `currency` (TRY/USD/EUR) tekil, banka, şube, IBAN (TR IBAN biçim kontrolü), `version`.
   - `sales.quotes`:
     - `customer_id`, `number` tekil, `year`, `sequence`, `revision` (0'dan), `status` (`draft` / `sent` / `accepted` / `rejected` / `cancelled`).
     - `quote_date`, `validity_days` (1–365), `valid_until`, `currency`, `vat_rate` (0–100), `lead_time_value`, `lead_time_unit`, `delivery_place`, `freight_by`, `payment_terms`, `customer_rfq_no`, `contact_id?` (carinin yetkilisi), `notes`, `prepared_by` (kullanıcı).
     - Kabul/ret/iptal bilgisi: `decided_at`, `decided_by`, `decision_reference`, `decision_reason`.
   - `sales.quote_lines`: `quote_id`, `line_no` (teklif içinde tekil), `part_no`, `description?`, `drawing_revision?`, `quantity` (NUMERIC(18,4) > 0), `unit_price` (NUMERIC(18,4) ≥ 0), `price_source`, `margin_percent?`, `part_revision_id` (eklenmez; Adım 11).
   - `sales.quote_cost_components`: `quote_line_id`, `kind`, `description?`, `basis` (`per_piece` / `per_lot`), `quantity` (saat veya 1), `unit_cost`, `sort_order`. Taslaktaki `amount`/`basis json` yerine açık alanlar; tutar `quantity × unit_cost` olarak hesaplanır.
   - `sales.quote_revisions`: `quote_id`, `revision`, `snapshot` (jsonb), `sent_at`, `sent_by`, toplamlar. `(quote_id, revision)` tekil. **Salt-ekleme** (`core.reject_append_only_change` trigger'ı).
   - `sales.quote_price_tiers` kurulmaz (kademeli fiyat gerekmez); model dosyası ve katalog kaydı "gerekmez" notuyla kalır.
   - FK'ler RESTRICT; silme ucu yok.
   - İzinler (yalnız `system_admin` varsa, audit'li; `ADMIN_PERMISSIONS`'a da):
     - `sales.quotes.read`, `create`, `update`, `revise`, `send`, `accept`, `reject`, `cancel`, `costing`;
     - `settings.company-profile.read`, `settings.company-profile.update`.
   - Modeller, `associations.js`, `model-registry.json`, `foundation.json` aynı değişiklikte; katalog ve `contract.json` güncellenir (`submit`/`approve` çıkar, `update`/`cancel`/`costing` girer). `data-dictionary.md`'deki teklif tabloları V3 → V1 düzeltilir.
2. **Firma profili uçları** (`settings` modülü):
   - `GET /api/v1/settings/company-profile` (profil + banka hesapları), `POST /api/v1/settings/company-profile/actions/update` (tam liste banka eşitlemesi, Adım 07'deki adres modeliyle aynı).
   - İlk kayıt da aynı uçla yapılır (profil yoksa oluşturulur). Profil yoksa teklif gönderilemez (422 `COMPANY_PROFILE_REQUIRED`).
3. **Teklif uçları** (`/api/v1/sales/quotes`):
   - `GET /` (`q`: numara/müşteri/RFQ no, `customer_id`, `status`, `year`, sayfalama), `GET /:id` (kalemler; maliyet satırları yalnız `costing` izniyle), `GET /:id/revisions`, `GET /:id/revisions/:revision` (çıktı için dondurulmuş sürüm).
   - `POST /` (taslak: başlık + kalemler [+ maliyet satırları]). Varsayılanlar: tarih bugün, geçerlilik 3 gün, para birimi TRY, KDV 20, ödeme koşulu müşterinin vadesinden, ek bilgi firma profilinden.
   - `POST /:id/actions/update` (yalnız taslak; `version`; kalemler ve maliyet satırları tam liste eşitlenir). `costing` izni olmayan kullanıcı maliyet satırı gönderemez; gönderdiği kalemin mevcut maliyet satırları korunur.
   - `POST /:id/actions/send | revise | accept | reject | cancel` (`version` + gerekçe/referans).
   - Hepsi `Idempotency-Key`, iyimser kilit ve audit'li (`core/command.js`). Pasif müşteriye teklif açılmaz (422 `CUSTOMER_INACTIVE`).
4. **Hesaplar:** satır toplamı `round(adet × birim fiyat, 2)`, ara toplam bunların toplamı, KDV `round(ara toplam × oran / 100, 2)`, genel toplam. Sunucuda SQL `NUMERIC` ile; yanıtta string.
5. **Frontend:**
   - **Teklifler** sekmesi: liste (numara, müşteri, tarih, durum, tutar; süresi dolanlar işaretli), arama ve süzgeçler.
   - Teklif ekranı: başlık alanları, kalem tablosu (satır ekle/sil/sırala), kalem başına açılır "Fiyat oluştur" bölümü (yalnız `costing` izniyle), toplamlar, durum düğmeleri, revizyon geçmişi.
   - **Çıktı:** FRM-04 düzeninde yazdırma sayfası (logo, iki firma bloğu, kalem tablosu, toplamlar, ek bilgi, imza blokları). Tarayıcının "PDF olarak kaydet"i ile alınır. Çıktı her zaman dondurulmuş revizyondan üretilir; taslak çıktısında "TASLAK" filigranı olur.
   - **Firma bilgileri** sekmesi (`settings.company-profile.*`): profil ve banka hesapları.
   - Müşteri formuna vergi dairesi alanı.
6. **Testler**
   - Birim: numara biçimi, maliyet ve önerilen fiyat hesabı (parti/adet, yuvarlama), toplam ve KDV yuvarlaması, girdi doğrulamaları.
   - Entegrasyon:
     - Aynı müşteriye eşzamanlı 10 teklif → `0001…0010` boşluksuz; başka ön ekli müşterinin sayacı ayrı; yıl değişince yeniden 0001.
     - Gönderim dondurur: gönderimden sonra firma profili, müşteri unvanı veya fiyat değişse de R0 kaydı aynı kalır; `quote_revisions` UPDATE/DELETE reddedilir.
     - Revize: R0 → R1, taslağa döner, R0 kaydı durur; kabul edilmiş teklif revize edilemez.
     - Durum geçişleri: taslak dışında düzenleme 409; süresi dolmuş teklif kabulü 422; ret/iptal gerekçesiz 400.
     - `costing` izni olmayan kullanıcı maliyet satırı görmez, gönderemez, mevcutları silinmez.
     - Idempotency tekrar isteği, sürüm çakışması, audit kayıtları, rollback (son adım hata verirse numara harcanmaz).

## Kapsam dışı (sonraki adımlara bırakıldı, 5 Kasım 2026)
- Tekliften siparişe dönüşüm: Adım 08'in hemen ardından, sipariş tablolarıyla birlikte.
- Sunucu tarafı PDF, teknik resim eki ve imzalı formun yüklenmesi: dosya temeli adımında (Q08).
- Parça kartına bağlama: parça/revizyon adımında.
- E-posta ile gönderim: "Gönder" yalnız durumu ve dondurulmuş kaydı oluşturur; e-postayı kullanıcı kendi programından atar.
- Döviz kuru, maliyet politikası sürümleri (Q06).

## Uygulama sonucu (6 Kasım 2026)
- **Migration** `20261105000100-quotes.js`: 6 tablo (`core.company_profile`, `core.company_bank_accounts`, `sales.quotes`, `sales.quote_lines`, `sales.quote_cost_components`, `sales.quote_revisions`), `accounting.parties.tax_office`, 11 izin. `quote_revisions` salt-eklemedir (trigger). `quote_lines (quote_id, line_no)` tekilliği DEFERRABLE (sıra değişiminde çakışmaz).
- **Backend:** `settings/company-profile.*` (profil + banka hesapları; `buildCompanyProfileReader` sales'e açılır), `sales/quotes.*` (schemas, repository, service, presenter); ortak `core/command.js` ve `core/numbering` kullanılır.
- **Frontend:** "Teklifler" sekmesi (liste, taslak açma, düzenleme, fiyat oluşturma, durum eylemleri, revizyon geçmişi, FRM-04 çıktısı), "Firma bilgileri" sekmesi, müşteri formunda vergi dairesi.
- **Plan dışı küçük değişiklikler:**
  - `lib/api.js`'te `REASON_REQUIRED` ve `INVALID_REASON` mesajları genelleştirildi (önceden yalnız teslim yeniden başlatmaya göreydi).
  - `tests/unit/customers.test.js`: "teklif 501" beklentisi "teklif izni yoksa 403, sipariş 501" oldu.

## Test sonuçları
- `npm test`: 57/57 (5'i yeni: numara biçimi, string ondalık, girdi kuralları, maliyet alanı gizleme, IBAN).
- `tests/integration/quotes.test.js` (Neon `neondb_test`): 11/11, ~4,5 dk:
  - migration, izinler, salt-ekleme trigger'ı, kademeli fiyat tablosunun kurulmaması;
  - firma profili: version 0 ile oluşturma, IBAN/mod-97, para birimi başına tek hesap, eski sürüm 409, audit;
  - aynı ön ekli iki müşteriye eşzamanlı 10 teklif → `ABC2026 0001…0010` boşluksuz; başka ön ek ayrı sayaç;
  - kalem eşitleme, sıra takası, DB'de hesaplanan fiyat (170 → %20 → 204,00) ve toplamlar, float reddi;
  - maliyet izni olmadan gizleme / 403 / maliyetlerin korunması;
  - gönderimde dondurma: sonradan değişen firma unvanı ve müşteri unvanı R0 belgesini değiştirmez; UPDATE/DELETE DB'de reddedilir;
  - aynı kayıtta R1, ikinci dondurulmuş sürüm, `-R1-2KLM` çıktı numarası;
  - süresi geçmiş teklifin kabul reddi, kabul/ret/iptal ve audit sırası;
  - tekrar istek, aynı anahtarla farklı gövde, aynı sürümle eşzamanlı 3 gönderimden tek kazanan;
  - son adım hatasında teklif, numara ve idempotency kaydının birlikte geri alınması.
- Tüm entegrasyon seti (`npm run test:integration`, 7 dosya, 76 test): 71 geçti. Düşen 5 test müşteri dosyasındaydı: bir alt test bilgisayar uykudayken ~11,7 saat bekledi, sonrakiler süresi dolan oturumla 401 aldı. Müşteri dosyası tek başına yeniden çalıştırıldı: 11/11.
- Frontend `npm run build` hatasız. Ekranlar tarayıcıda elle denenmedi.
- **Gözlem:** İlk deneme koşusunda (test verisi hatalıyken) tek bir gönderim isteği ~35 dk yanıt vermedi ve 500 döndü. Aynı kod yolu o koşuda hemen önce hızlı çalışmıştı; sonraki tam koşularda tekrarlanmadı. Neon bağlantısında takılma olduğunu düşünüyorum ama kanıtlayamadım. Önlem olarak DB bağlantısına `statement_timeout` / `idle_in_transaction_session_timeout` eklenmesi ayrıca değerlendirilmeli.

## Sınırlar
- Logo yok: çıktı başlığında firma kısa adı yazar. Logo gelince çıktıya eklenir.
- Ekrandaki tutarlar ve önerilen fiyat tarayıcıda tahmindir; kayıtta sunucu hesaplar.
- Para girişinde binlik ayraç kullanılamaz (`1234,50` geçerli, `1.234,50` değil).
- Müşteri seçimi ilk 100 etkin müşteriden yapılır (arama yok); müşteri sayısı artınca aramalı seçim gerekir.
- Teklif okuma izni müşteri adını/kodunu da gösterir; ayrıca `sales.customers.read` aranmaz.

## Ek (6 Kasım 2026): iş akışı belgesine göre
- **Logo:** `frontend/src/assets/admasol-logo.png` (firmanın "logo rev 16.12.2025-arkaplanyok.png" dosyasından kırpılıp 900 px'e küçültüldü). Teklif çıktısının sol üst kutusunda ve çalışma alanı üst çubuğunda; koyu zeminli giriş ekranında yok.
- **Maliyet türleri:** `tooling` (takım) ve `overhead` (genel gider) eklendi. Genel gider tutar (adet/parti) veya **doğrudan birim maliyetin yüzdesi** (`basis = percent`) olabilir. Birim maliyet = (adet başı + parti / adet) × (1 + genel gider % / 100). Migration `20261106000100-quote-cost-kinds.js` CHECK kısıtlarını genişletir; yüzde yalnız genel giderde ve ≤ 1000 (DB kısıtı da korur).
- **RFQ'yu Excel'den yapıştırma:** teklif ekranında "Excel'den yapıştır". Sütun sırası parça no · açıklama · resim rev. · adet · birim fiyat; 2/3/4 sütunlu tablolar da eşlenir, başlık satırı atlanır. Sayılar: "1.234,50", "$ 185,00", "16,00 TL" okunur; virgülsüz "1.280" binlik gruplu sayılır (1280), "0.125" ve "3.5" ondalıktır. Fiyatı boş kalem taslakta 0 kaydedilir (gönderim fiyat > 0 ister).
- **Testler:** `npm test` 57/57; teklif entegrasyon 12/12 (yeni alt test: 60 doğrudan → %15 genel gider 69 → %10 kâr 75,90; yüzdenin yalnız genel giderde olması, DB kısıtı).
- **Test ortamı düzeltmesi:** yerel `.env`'e `PROXY_SIGNING_SECRET` eklenince imzasız test istekleri 403 alıyordu. `tests/unit/http.test.js` ve 6 entegrasyon dosyası `createApp`'e `proxySigning: {secret: null}` verir; imza davranışı `proxy-signature.test.js`'te sınanır.

## Kullanıcıdan beklenen
- ~~Firma logosu~~ eklendi (6 Kasım 2026).
