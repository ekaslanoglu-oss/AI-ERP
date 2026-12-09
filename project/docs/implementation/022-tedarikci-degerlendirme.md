# Adım 22 — Tedarikçi değerlendirme ve sertifikalar (K-100; admasol-erp-mes aktarımı)
8 Aralık 2026 • Durum: **uygulandı** (kod + Neon test branch'inde `neondb_test` entegrasyon testi). Canlı Neon'a migration `20261208000100-supplier-evaluations`
gönderimden önce uygulanır.

Kaynak: `admasol-erp-mes` projesinin `purchasing.supplier_evaluations` / `supplier_approvals` tabloları ([aktarım planı](../v3/admasol-erp-mes-aktarim.md)).
Kaynak proje bu bilgisayarda olmadığı için iş kuralları kullanıcıya soruldu (8 Aralık 2026); kod kopyalanmadı.

## Kararlar (8 Aralık 2026, kullanıcı)
- **Ölçütler: otomatik + elle.** Zamanında teslim ve kalite kabul oranı sistemden hesaplanır; fiyat ve iletişim / doküman uygunluğu 1–5 elle girilir.
  Ağırlıklar: kalite 40, teslim 30, fiyat 15, iletişim 15.
- **Dönem yıllık.** Tedarikçi + yıl için tek değerlendirme.
- **Onaya etkisi yok.** Puan ve sınıf (A ≥ 80, B ≥ 60, C < 60) yalnız kayıttır; onay durumu (K-075) ayrı yetkiyle elle değişir.
- **Kanıt: belge no + geçerlilik.** Tedarikçi kartında sertifika listesi; dosya eki Q08 kararından sonra (Adım 28).

## Akış
1. **Satın alma → Tedarikçi değerlendirme → + Yeni değerlendirme**: tedarikçi ve yıl seçilince o yılın otomatik ölçütleri gösterilir; fiyat ve iletişim puanı,
   not girilir. Kayıt **taslak** olarak açılır, puan ve sınıf hesaplanır.
2. **Düzenle / yeniden hesapla**: taslakta elle puanlar ve not değişir; otomatik ölçütler her kayıtta yeniden hesaplanır (ör. sonradan verilen GKK kararı yansır).
3. **Tamamla**: ölçütler son kez hesaplanır ve değerlendirme dondurulur; sonradan gelen kabuller onu değiştirmez.
4. **Tanımlar → Tedarikçiler → kart → Sertifikalar ve onay belgeleri**: AS9100 / ISO 9001 / NADCAP / ISO 14001 / Diğer (ad zorunlu); belge no, veren kuruluş,
   geçerlilik. Süresi geçen ve 30 gün içinde biten belge listede ve kartta uyarıyla görünür. Kaldırılan belge pasife alınır (geçmiş ve audit kalır).

## Otomatik ölçütler
| Ölçüt | Kaynak | Hesap |
|---|---|---|
| Zamanında teslim | Malzeme: `stock.lots` (mal kabul tarihi yıl içinde). Beklenen tarih: sipariş kalemi → sipariş → satın alma talebi. Dış proses: `external.receipts` (dönüş tarihi yıl içinde), beklenen: gönderimdeki beklenen dönüş | Beklenen tarihi bilinen kabullerden tarihinde veya önce gelenlerin oranı (kabul sayısı üzerinden) |
| Kalite kabul oranı | Malzeme lotu serbest / ret; dış proses GKK kabul / ret adedi | Kabul edilen adet / karar verilen adet. Karantinada veya GKK bekleyen kabul sayılmaz (ekranda ayrıca gösterilir) |

Puan = ağırlıklı ortalama (elle puan 1 → 0, 5 → 100). O yıl ölçülemeyen otomatik ölçütün ağırlığı diğerlerine oranla dağıtılır
(ör. hiç kabul yoksa puan yalnız fiyat ve iletişimden). Hesap tam sayı aritmetiğiyle, 2 ondalık; sınıf eşiği DB kısıtıyla da denetlenir.

## Yetki
| İzin | İş |
|---|---|
| `purchasing.evaluations.read` | Değerlendirme listesi, ayrıntı, otomatik ölçüt önizlemesi |
| `purchasing.evaluations.record` | Değerlendirme açma, taslak güncelleme, tamamlama |
| `purchasing.suppliers.read` | Tedarikçi kartında belgeleri ve uyarı özetini görme |
| `purchasing.suppliers.update` | Belge ekleme, güncelleme, kaldırma |

Migration izinleri yalnız `system_admin` rolüne verir; diğer rollere Yönetim → Roller'den atanır (Q13).

## Uçlar
`GET /purchasing/evaluations` (süzgeç: `supplier_id`, `year`, `status`, `grade`), `GET /purchasing/evaluations/metrics?supplier_id=&year=`,
`GET /purchasing/evaluations/:id`, `POST /purchasing/evaluations`, `POST /purchasing/evaluations/:id/actions/update|complete`,
`POST /purchasing/suppliers/:id/certificates`, `POST /purchasing/suppliers/:id/certificates/:certificateId/actions/update|remove`.
Komut yanıtları kısa (`id`, `status`, `version`, `score`, `grade`); ekran ayrıntıyı GET ile okur.

## Veri (migration `20261208000100-supplier-evaluations.js`)
- `purchasing.supplier_evaluations`: `UNIQUE (supplier_id, period_year)`; `criteria` JSONB (teslim, kalite, kabul sayıları, ağırlıklar); `score` NUMERIC(5,2);
  `grade` puandan türetilir (CHECK); tamamlanma alanları durumla tutarlı. Katalogdaki `period text` yerine `period_year INTEGER` kullanıldı (dönem yıllık).
- `purchasing.supplier_certificates`: etkin belgede `(supplier_id, kind, lower(document_no))` tekil; `kind='other'` ⇔ ad dolu; kaldırma alanları `active` ile tutarlı.
- Ölçüt sorguları için `stock.lots(supplier_id, received_on)` ve `external.receipts(received_on)` indeksleri.
- `purchasing.supplier_approvals` (katalog) açılmadı: onay durumu ve geçerlilik zaten `purchasing.suppliers`'ta (K-075); kanıt sertifika tablosunda.

## Varsayımlar (onay bekliyor)
- Zamanında teslim **kabul sayısı** üzerinden (adet ağırlıklı değil); kısmi teslimde her kabul ayrı sayılır.
- Hiç gelmemiş / gecikmede bekleyen sipariş puanı düşürmez (yalnız gelen kabuller ölçülür).
- Kalite oranı malzeme adedi ile dış proses parça adedini aynı toplamda birleştirir.
- Belge "yaklaşıyor" eşiği 30 gün; içinde bulunulan yıl da değerlendirilebilir ve yıl bitmeden tamamlanabilir.

## Testler
- `tests/unit/supplier-evaluations.test.js`: ağırlıklar, 1–5 → 0–100, sınıf sınırları (80.00 / 79.99 / 60.00 / 59.99), ölçülemeyen ölçütün ağırlık dağıtımı,
  girdi doğrulama (gelecek yıl, puan dışı, puanın istemciden gelmemesi), belge girdisi ve durum (süresi geçti / yaklaşıyor / geçerli / süresiz).
- `tests/integration/supplier-evaluations.test.js` (8 senaryo): migration ve izinler; siparişe bağlı ve bağsız kabuller, GKK kararları; ölçütler (yıl sınırı,
  karantina hariç); puan, tekrar istek, tedarikçi + yıl tekilliği ve eşzamanlı açma; taslak yeniden hesap, sürüm kilidi, eşzamanlı tamamlama, dondurma;
  belgeler (tekrar, uyarı özeti, güncelleme, kaldırma, başka tedarikçi yolu 404); yetkiler (salt okuma, tedarikçi okuyucu, kayıt); audit sırası.
- `tests/integration/external.test.js`: dış proses dönüşleri ve GKK kararlarının ölçütlere yansıması (modüller arası etki). `/purchasing/evaluations` 501
  denetimi `/purchasing/supplier-quotes`'a taşındı.
