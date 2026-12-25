# Adım 43: Doküman yönetimi (K-130)

PDF Bölüm 4 quality "documents"; AS9100 7.5. Migration `20261225000100-documents`: `core.files`, `quality.documents`, `quality.document_revisions`; izinler `quality.documents.read|create|release|obsolete`.

## Kurallar
- Kendi belgelerimiz, müşteri şartnamesi, standart ve teknik resim. Tür listesi kodda (`DOCUMENT_CATEGORIES` ve `document-labels.js`), sonradan değişebilir.
- Revizyonu ekleyenden **başka biri** onaylar (servis + DB CHECK). Onaylanınca eski revizyon geçersiz olur; o ana kadar eskisi geçerlidir. Ret gerekçelidir, aynı revizyon adı yeniden kullanılabilir.
- Belge başına tek geçerli ve tek onay bekleyen revizyon.
- Gözden geçirme aralığı (ay) isteğe bağlı; süresi geçince uyarı, engel yok. Onay da gözden geçirme sayılır.
- Yalnız okuma izni olan geçerli revizyonu görür ve indirir; onay bekleyen, reddedilen ve eski revizyonlar yönetenlere açıktır (varsayım).
- Teknik resimde parça revizyonu zorunludur; müşteri parçadan gelir (varsayım).

## Dosyalar
- `files/store.js`: içerik `FILE_STORAGE_DIR` klasöründe (tam yol), kimlik `core.files`'ta. Ayar boşsa yükleme kapalıdır (`FILE_STORAGE_DISABLED`), dosyanın yeri yazılır.
- PDF, Word, Excel, JPG, PNG 25 MB; DWG, STEP 100 MB. Uzantı ve içerik imzası denetlenir.
- Canlıda (Render) **kapalı kalır**: disk kalıcı değil. Yerel sunucuya geçince klasör tanımlanır ve `BACKUP_DOCUMENT_DIR` aynı klasörü gösterir.
- Bağlanmamış yüklemeler 24 saat sonra, sıradaki yüklemede silinir. `core.files`'a bağlanan yeni tablo `store.js`'teki `UNUSED` koşuluna eklenmelidir (denetim dosyaları K-131 ekli).

## Modül bağlantıları
| Yer | Bağ |
|---|---|
| Parça revizyonu | `linked?part_revision_id` |
| İş emri planı, atölye tableti | `linked?work_order_id` (parçanın belgeleri + müşterinin parçaya bağlı olmayan belgeleri) |
| Müşteri | `linked?customer_id` |
| Kalite ana ekranı | onay bekleyen / süresi geçen (`view=attention`) |
| Yönetim gözden geçirmesi | `figures.documents` (`documentSummary`) |

Atölye terminali rolüne `quality.documents.read` verilmezse tablette bölüm görünmez.

## Testler
`tests/integration/documents.test.js`, birim `documents`; bütün entegrasyon dosyaları yerelde geçti. Tarayıcıda yükleme, onay ve bağlı ekranlar denendi.
