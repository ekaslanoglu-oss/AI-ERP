# Adım 07 — Cari ve müşteri
3 Kasım 2026 • Durum: uygulandı; Neon'a migration ve push yapılmadı (onay bekliyor).

3. dilimin ilk adımı. Teklif (K-031) yalnız müşteri kaydına bağlıdır; teklif kalemi parçaya bağlanmadan serbest metinle yazılabilir. Bu yüzden müşteri, teklifin ön koşuludur.

## Verilen kararlar (2 Kasım 2026)
- **Müşteri kodu: üç harfli ön ek + ön eke özel sıra numarası, `ASE-001` biçiminde.**
  - Sistem unvandan ön ek önerir. Türkçe harfler çevrilir (Ç→C, Ğ→G, İ/I→I, Ö→O, Ş→S, Ü→U); "A.Ş.", "Ltd.", "Şti." gibi ekler atlanır. Ör. "Aselsan A.Ş." → `ASE`.
  - Kullanıcı oluştururken ön eki değiştirebilir: tam 3 büyük harf A–Z.
  - Sıra numarası ön ek başına `core.number_counters`'ta tutulur ve iş transaction'ında artırılır. Ör. ABC Makina `ABC-001`, ABC Kimya `ABC-002`.
  - Geri alınan işlem numara harcamaz. 999'dan sonra 4 haneye geçilir (`ABC-1000`).
  - Kod oluştuktan sonra değişmez; unvan değişse de eski evrakla bağ korunur.
- **Vergi numarası isteğe bağlıdır.** Girildiyse **ülke + vergi no** tekildir (kısmi UNIQUE indeks). Şube senaryosu gerekirse ileride ayrı kayıt türü eklenir.
- **Mevcut müşteriler elle girilecek.** İçe aktarma aracı bu adımda yok.
- **Müşteri kalite/belge şartları bu adıma dahil.**

## Kaynaklar
- `data-model.md` "Cari kimliği", K-021: ortak taraf kimliği (`accounting.parties`), satış/satın alma bunun profilleri.
- `data-dictionary.md`:
  - `accounting.parties`, `party_addresses`, `party_contacts`;
  - `sales.customers`, `customer_requirements`;
  - `core.number_counters`.
- Katalog uçları ve izinleri:
  - `accounting.parties.read/create/update`;
  - `sales.customers.read/create/update`;
  - `sales.customer-requirements.read/create/update`.
- Örnek alınacak modül: `users` (komut, idempotency, audit, iyimser kilit).

## Plan gözden geçirmesi: düzeltmeler (3 Kasım 2026)
1. **Çift sürüm.** Müşteri güncellemesi taraf alanlarını da değiştirir. Taraf ayrıca accounting ucundan düzenlenebildiği için gövde iki sürüm taşır: `{version, party: {version, …}}`. Eski ekran, başka uçtan yapılmış değişikliği ezemez.
2. **Adres ve yetkili listeleri tam liste olarak eşitlenir.** `id`'li satır güncellenir, `id`'siz eklenir, listede olmayan silinir. Başka hiçbir tablo bu satırlara FK ile bağlanmıyor; sevk belgeleri adresi kopyalayacak. Başka tarafın satır kimliği 422 döner. Her değişiklik ayrı audit kaydıdır.
3. **Pasife alma** katalogda ayrı eylem değil; güncelleme gövdesindeki `active` alanıyla yapılır (audit eylemi `accounting.party.deactivated`).
4. **TCKN kişisel veridir.** Şahıs tarafın kimlik numarası listede `null` döner, yalnız ayrıntıda görünür.
5. **Kod ön izleme ucu** `/customers/code-preview`, `/:id` rotasından önce tanımlandı. İzni `sales.customers.create`.
6. **Müşteri izni birleşik komutu kapsar.** Müşteri oluşturma ve güncelleme tarafı da yazar, ama ayrıca `accounting.parties.*` izni istemez.
7. **Ortak yardımcılar.** `core/validation.js` (girdi doğrulayıcıları) ve `core/command.js` (Idempotency-Key + tek transaction + tekillik ihlalinin alan bazlı 409'a çevrilmesi) eklendi. `users` modülü kendi eşdeğer kopyasını kullanmaya devam ediyor.
8. **Tekillik yarışı.** Eşzamanlı iki istekte DB kısıtı kazananı belirler; kaybeden alan bazlı kod alır (`TAX_ID_TAKEN`, `PARTY_ALREADY_CUSTOMER`, `REQUIREMENT_CODE_TAKEN`).

## Plan
1. **Migration `20261104000100-parties-customers.js`**
   - Şemalar: `accounting`, `sales` (yoksa oluşturulur).
   - `core.number_counters`:
     - `(kind, year)` tekil; yılsız sayaçlar için `year = 0`. Müşteri kodunda `kind = 'sales.customer:ASE'` (ön ek başına sayaç).
     - Sayaç `INSERT … ON CONFLICT DO UPDATE … RETURNING` ile satır kilidi altında artar.
   - `accounting.parties`:
     - `kind` (`company` / `individual`), `legal_name`, `country_code` (ISO 3166-1 alpha-2), `tax_id?`, `active`, `version`.
     - Kısmi UNIQUE `(country_code, tax_id) WHERE tax_id IS NOT NULL`.
   - `accounting.party_addresses`: `kind` (`billing` / `shipping` / `other`), `address`, `city`, `country_code`.
   - `accounting.party_contacts`: `name`, `email?`, `phone?`.
   - `sales.customers`:
     - `party_id` tekil: bir tarafın tek müşteri profili olur.
     - `code` tekil, CHECK `^[A-Z]{3}-[0-9]{3,}$`; güncelleme ucu kodu değiştirmez. `payment_term_days` 0–365.
   - `sales.customer_requirements`: `code`, `description`, `required`, `active` (plandan fark: geçersiz şart silinmez, pasife alınır). `(customer_id, code)` tekil.
   - Bütün FK'ler RESTRICT; silme ucu yok.
   - 9 izin yalnız `system_admin` varsa eklenir ve audit'e yazılır; `ADMIN_PERMISSIONS`'a da eklenir. Modeller, `associations.js`, `model-registry.json` ve `foundation.json` aynı değişiklikte güncellenir.
2. **`core/numbering`:** `nextNumber(transaction, kind, {year})` sıradaki değeri döndürür; transaction zorunlu. Biçimleme çağıranda yapılır.
   - **Müşteri kodu:** `customerCodePrefix(legalName)` unvandan ön eki önerir.
     - Harf çevirisi uygulanır; şirket türü ekleri ve harf dışı karakterler atlanır.
     - Unvanda 3 harf yoksa öneri yapılmaz; kullanıcı ön eki girer.
   - Sunucu, gelen ön eki doğrular. Sonra `ön ek + '-' + sıra numarası` (en az 3 hane, sıfır dolgulu) üretir.
   - Ön izleme ucu: `GET /sales/customers/code-preview?prefix=ASE` bir sonraki kodu gösterir. Kesin numara kayıt anında verilir; aynı anda açılmış iki form farklı kod alır.
3. **`accounting` modülü (yalnız parties):**
   - Public servis fonksiyonları transaction alır: `createParty`, `updateParty`, adres ve yetkili listesini eşitleme.
   - Uçlar:
     - `GET /accounting/parties` (arama, etkinlik süzgeci);
     - `GET /:id`;
     - `POST /accounting/parties`;
     - `POST /:id/actions/update`.
   - Vergi no biçimi:
     - TR'de şirket 10 hane (VKN), şahıs 11 hane;
     - diğer ülkelerde harf/rakam en çok 30 karakter.
     - Çakışma 409 `TAX_ID_TAKEN`.
4. **`sales` modülü (customers, customer-requirements):**
   - **Müşteri oluşturma tek komuttur:** yeni taraf bilgisi (adres ve yetkililer dahil) **veya** var olan `party_id` alır.
     - Taraf, müşteri profili, numara, audit ve idempotency kaydı aynı transaction'dadır.
     - Taraf, accounting modülünün public `index.js`'i üzerinden yazılır.
   - **Müşteri güncelleme:** ödeme vadesi; taraf alanları accounting servisi üzerinden.
     - İki sürüm kontrol edilir: müşteri ve taraf `version`.
   - **Pasife alma:** taraf `active=false`. Pasif müşteriye ileride teklif/sipariş açılamaz; kural teklif adımında uygulanır.
   - **Şartlar:** oluşturma ve güncelleme (açıklama, zorunluluk, etkinlik).
   - Bütün komutlar `Idempotency-Key`, iyimser kilit (409 `VERSION_CONFLICT`) ve audit kullanır.
5. **Kişisel veri:**
   - Yetkili ad, e-posta ve telefonu yalnız ayrıntı yanıtında döner; listede yoktur.
   - Bu adımda yetkili okumaları `access_logs`'a yazılmaz. A-009 (kişisel veri envanteri) açık; saklama ve anonimleştirme Q12 ile ele alınacak.
6. **Olay:** Katalogda cari olayı yok; outbox'a olay yazılmaz.
7. **Frontend:** "Müşteriler" sekmesi.
   - Liste: ad/kod/vergi no araması, etkin/pasif süzgeci.
   - Oluşturma formu: firma, vergi, adresler, yetkililer, ödeme vadesi.
   - Kod ön eki unvan yazılınca önerilir ve düzenlenebilir. Sıradaki kod ön izlenir.
   - Ayrıntı: düzenleme, pasife alma, şartlar listesi.
8. **Testler**
   - Birim:
     - ön ek önerisi ("Aselsan A.Ş." → ASE, "Şahin Öztürk Ltd. Şti." → SAH, Türkçe harfler, 3 harften kısa unvan);
     - ön ek doğrulaması; vergi no biçimi (TR/yabancı); kitlesel atama reddi; presenter (listede yetkili yok), HTTP izin sırası.
   - Entegrasyon (`neondb_test`):
     - Müşteri oluşturma tek transaction: son adım hata verirse taraf, numara ve audit yarım kalmaz.
     - Aynı ön ekle 10 eşzamanlı müşteri oluşturmada kodlar tekil ve boşluksuz (`ABC-001`…`ABC-010`). Farklı ön ekler birbirini etkilemez.
     - Geri alınan oluşturma numara harcamaz.
     - Aynı ülke + vergi no ile eşzamanlı iki oluşturmada tek kazanan, diğeri 409.
     - Aynı anahtarla tekrar → aynı yanıt; farklı içerik → 409.
     - Eski sürümle güncelleme → 409; eşzamanlı güncellemede tek kazanan.
     - Bir tarafa ikinci müşteri profili açılamaz.
     - İzinsiz kullanıcı 403; okuma izni yazmaya yetmez.
9. **Belgeler:** modül README'leri, bu belge, `implementation-status.md`, `CLAUDE.md` Durum bölümü.

## Test sonuçları
- `npm test`: 52/52. Yeni `customers.test.js` 7 test içeriyor; `http.test.js`'teki 501 örneği uygulanmamış bir modüle taşındı.
- `npm run test:integration` (`neondb_test`): 61/61, yaklaşık 13 dakika. Bunların 11'i yeni `customers.test.js` içinde: 1 ana test ve 10 alt test.
- Frontend: `npm run build` hatasız. Ekran tarayıcıda elle denenmedi.

## Sınırlar
- **Türkçe arama:** ILIKE Türkçe "İ/ı" büyük-küçük harf eşleşmesinde sınırlı. Ör. "istanbul" araması "İSTANBUL"u bulmayabilir.
- **Kişisel veri envanteri:** Yetkili bilgileri audit'te (önce/sonra) de saklanır. Saklama ve anonimleştirme A-009/Q12 ile ele alınacak.
- **Sayfalama:** Müşteri listesi offset sayfalamalıdır; büyük listelerde anahtar tabanlıya geçilebilir.

## Kapsam dışı
- Tedarikçi profili (`purchasing.suppliers`, V2). Aynı taraf ileride tedarikçi de olabilir; tasarım buna hazır.
- Muhasebe bakiyesi, hesap bağlantısı, e-belge (Q10).
- Toplu içe aktarma.
- Para birimi ve fiyat listesi: teklif adımında.

## Açık noktalar (varsayım olarak uygulanır, itiraz edilirse değişir)
- Ödeme vadesi varsayılanı 30 gün.
- Varsayılan ülke `TR`.
- İzinler geçici olarak yalnız `system_admin`'de (Q13).

## Canlıya alma sırası
Önceki adımlardaki gibi: önce Neon migration (onayla), sonra push.
