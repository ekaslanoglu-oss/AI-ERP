# Yerel AI entegrasyonu — teknik tasarım

Tarih: 22 Aralık 2026. Durum: **PLANLANDI** (kod, tablo ve uç yok). Buradaki tablo, uç, izin ve görev adları tasarım adayıdır; K / Adım numarası uygulama başlarken verilir.

## 1. Kararlar ve öneriler

Kullanıcı kararı:

- Her şey yerelde tutulur; Netlify, Render ve Neon hedef kurulumda yoktur. AI da yerel sunucuda çalışır.
- Tekrarlı kayıt, girdi, dokümantasyon ve takip işlerini AI üstlenir.
- Yerel bilgisayar internete açık olacak (yalnız çıkış mı, dışarıdan erişim de mi: §13, 1. soru).

Tasarım önerisi (onay bekler):

- AI, ERP/MES'ten ayrı fiziksel sunucuda çalışır.
- ERP'ye ayrı `ai` modülü ve ayrı `ai-worker` süreci eklenir.
- AI iş kaydı oluşturmaz, **öneri** üretir; kaydı onaylayan kullanıcının yetkisiyle mevcut ERP komutu yapar.
- İş bölümünü AI değil, ERP'nin iş kuyruğu yönetir.

Geçiş yapılana kadar bugünkü bulut kurulum canlı ortamdır.

## 2. Mimari

```text
Ofis PC / tablet ── HTTPS ──> ERP SUNUCUSU                          AI SUNUCUSU (GPU)
                              ├─ Caddy (ekran + /api)
                              ├─ ERP API (Express)
                              │   ├─ modules/sales, quality, mes...
                              │   └─ modules/ai
                              ├─ PostgreSQL (+ pgvector, sonra)
                              ├─ Belge deposu
                              └─ ai-worker ───── iç ağ, HTTP ─────> vLLM
```

| Parça | Görevi | Yapmayacağı |
|---|---|---|
| `modules/ai` | Öneri listesi, yetki, görev kaydı, kuyruğa iş ekleme | Model çağırmaz |
| `ai-worker` | İşi alır, veriyi hazırlar, modeli çağırır, sonucu doğrular | İş tablolarına yazmaz |
| vLLM | Metin / görüntü alır, JSON döner | ERP'yi ve veritabanını tanımaz |

`ai-worker` aynı kod deposunda, ERP sunucusunda ayrı süreçtir; uzun model işlemleri ERP API'sini yavaşlatmaz. AI kapalıyken ERP ve MES normal çalışır, işler kuyrukta bekler.

### Sunucu seçimi

| Seçenek | Ne zaman |
|---|---|
| Ayrı fiziksel AI sunucusu, sanal makinesiz (Ubuntu + Docker) | Kalıcı kurulum (öneri) |
| Tek makinede ERP ve AI için iki sanal makine, GPU yalnız AI'da | Bütçe tek makineye yetiyorsa; makine arızası ikisini de durdurur |
| Aynı işletim sistemi | Yalnız deneme |

ERP sunucusunda sanal makine güncelleme öncesi anlık görüntü ve taşıma için yararlıdır; veritabanı yedeğinin yerine geçmez.

### Donanım (başlangıç tahmini, pilotta ölçülür)

| Makine | Öneri |
|---|---|
| ERP | 8–16 çekirdek, 64 GB ECC RAM, 2 × 2 TB NVMe (RAID 1) |
| AI, başlangıç | 32 GB GPU, 64–128 GB RAM, 2 TB NVMe |
| AI, yoğun kullanım | 96 GB GPU, 128 GB RAM |
| Yedek | NAS + çevrimdışı / bina dışı şifreli kopya; UPS |

## 3. Bağlantılar

**a) `ai-worker` → AI sunucusu.** vLLM'in OpenAI uyumlu ucu: `POST http://ai-server:8000/v1/chat/completions`, iç anahtarla. Port güvenlik duvarında yalnız ERP sunucusuna açılır; ağ paylaşımlıysa TLS eklenir.

**b) Ekran → ERP.** Mevcut oturum, `requirePermission` ve `Idempotency-Key` kurallarıyla:

```text
GET  /api/v1/ai/suggestions?status=ready&task=sales.rfq-extract
GET  /api/v1/ai/suggestions/:id
POST /api/v1/ai/suggestions/:id/actions/reject
POST /api/v1/ai/jobs
POST /api/v1/ai/jobs/:id/actions/retry
```

**c) Onay → mevcut iş ucu.** Örnek: `POST /api/v1/sales/quotes` gövdesine isteğe bağlı `ai_suggestion_id` eklenir. Bugünkü şema (`quotes.schemas.js`, `plainBody`) tanımadığı alanı reddeder; alan şemaya eklenmelidir. İş kaydı, audit, idempotency ve önerinin `applied` olması tek transaction'dadır. Kullanıcıda ilgili iş izni aranır.

## 4. Veri modeli

| Tablo | Temel alanlar |
|---|---|
| `core.files` (Adım 28, Q08) | dosya özeti (SHA-256), sürüm, tür, yol, bağlı kayıt |
| `ai.jobs` | `task`, `priority`, `status`, `source_type` / `source_id`, `parent_job_id`, `dedupe_key` (tekil), `attempts`, `lease_until`, kiralama kimliği |
| `ai.suggestions` | `job_id`, `payload`, `evidence`, `warnings`, `status`, `target_type` / `target_id` / `target_version`, `decided_by`, kullanıcı düzeltmesi |
| `ai.runs` | model, istem sürümü, süre, kullanım, hata kodu (belge metni yok) |
| `ai.embeddings` (sonra) | kaynak kayıt, metin, `vector(1024)`, içerik özeti |

- İş: `pending → processing → done | failed → dead`
- Öneri: `ready → applied | rejected | superseded`
- `target_version` güncel değilse mevcut `VERSION_CONFLICT` kuralı eski önerinin uygulanmasını engeller.
- Kuyruk PostgreSQL'dedir; `core/outbox/dispatcher.js` içindeki `FOR UPDATE SKIP LOCKED` + süreli kiralama deseni örnek alınır. Redis gerekmez.

## 5. İş bölümü: görev tanımları

Her görevli ayrı bir model değil, kayıtlı bir **görev tanımıdır**; hepsi aynı modeli farklı talimat, veri ve yetkiyle kullanır.

| Alan | Örnek: Teklif asistanı |
|---|---|
| Görev adı | `sales.rfq-extract` |
| Girdi | Mail metni + ekler |
| Verilen ERP bilgisi | Müşteri ve malzeme listesi; maliyet yok |
| Talimat | Sürümlü istem |
| Çıktı şeması | Teklif formunun alanları |
| Doğrulayıcı | Adet, revizyon, malzeme, kaynak |
| Görme izni | `sales.quotes.create` |
| Öncelik / süre sınırı | Yüksek / 3 dakika |

Tanımı ilgili modül yazar ve `ai` modülüne kaydeder (`core/outbox/registry.js` ile aynı düzen). Bağımlılık yönü iş modülü → `ai`; `ai` iş modüllerini içe aktarmaz.

| Görevli | İş | Öneriyi gören |
|---|---|---|
| Posta ayırıcı (`mail.classify`) | Mailin türü | Sorumlu bölüm |
| Teklif asistanı (`sales.rfq-extract`) | RFQ → teklif taslağı | Satış |
| Sipariş asistanı | PO – teklif farkı | Satış |
| Satın alma asistanı | Tedarikçi cevabı → `supplier-quotes/:id/actions/answer` | Satın alma |
| Kalite asistanı | Sertifika okuma, UYG / DÖF taslağı | Kalite |
| Üretim asistanı | Vardiya özeti, duruş ve termin yorumu | Üretim |

Bir mailin yolu:

```text
1. mail.classify       AI     tür belirlenir (belirsizse elle ayrılacak listesine)
2. Yönlendirme         KOD    ilgili görevin işi açılır
3. sales.rfq-extract   AI     alanlar çıkarılır
4. Doğrulama           KOD    müşteri, malzeme, adet, kaynak
5. Öneri               KOD    satış ekibinin listesine düşer
6. Onay                İNSAN  teklif oluşur
```

## 6. Model çıktısı ve doğrulama

Çıktı, vLLM `response_format: json_schema` ile şemaya zorlanır. Her alan değer + kaynak + alıntı taşır:

```json
{
  "customer_rfq_no": { "value": "RFQ-778", "source": "mail", "quote": "RFQ-778" },
  "lines": [{
    "part_no": { "value": "AB-1234", "source": "ek1:s1", "quote": "P/N AB-1234" },
    "drawing_revision": { "value": "C", "source": "ek1:s1", "quote": "REV C" },
    "quantity": { "value": "250", "source": "mail", "quote": "250 adet" },
    "material_grade": { "value": null }
  }]
}
```

- Şema biçimi garanti eder, değerin doğruluğunu etmez; doğrulama ve insan onayı atlanmaz.
- Kod alıntıyı kaynakta arar; bulunamazsa alan "kontrol" uyarısı alır (taranmış belgede esnek eşleşme).
- `null` boş alandır, tahmin yapılmaz. Ondalık değerler metin olarak taşınır.
- Tutar, tarih, birim ve kalem eşleşmesini kod denetler. Modelin kendi güven puanına dayanılmaz.
- Belge metni veri sayılır, talimat değildir; belge okuyan göreve araç verilmez.

## 7. Teklif formuyla uyum

AI ayrı teklif belgesi üretmez, mevcut teklif ekranının alanlarını doldurur. Numara, revizyon, fiyat hesabı, FRM-04 çıktısı ve gönderim değişmez.

| Alan | Kaynak |
|---|---|
| Müşteri | AI gönderen adresinden önerir; belirsizse kullanıcı seçer |
| RFQ no, ilgili kişi, e-posta | AI, mailden |
| Parça no, açıklama, resim revizyonu, adet | AI, mail ve ekinden |
| Malzeme cinsi ve ölçüsü | AI okur, ERP malzeme listesiyle eşleştirilir |
| İstenen termin | AI "müşteri talebi" olarak gösterir; taahhüt edilen termini kullanıcı girer |
| Ödeme koşulu | Müşteri kartı; mailde farklıysa uyarı |
| Teklif numarası | ERP |
| Birim fiyat, maliyet, kâr oranı | Kullanıcı ve ERP hesabı; AI şemasında fiyat yok |

- Elle fiyatlı kalemde birim fiyat boş bırakılamaz; `0` ile taslak kaydedilir ama gönderim `LINE_PRICE_REQUIRED` ile durur. Teklif, kullanıcı öneriyi inceleyip kaydedince oluşur; böylece gereksiz mailler teklif numarası tüketmez.
- Kaplama / ısıl işlem için teklif kaleminde ayrı alan yoktur; AI uyarı gösterir, kullanıcı dış proses maliyet satırına veya nota yazar.
- Müşteri, parça ve malzeme bulunamazsa AI kart açmaz, "yeni kayıt gerekli" der.
- Aynı mail yeni öneri açmaz; yeni revizyon maili mevcut teklife bağlanır.

## 8. Ekranlar

1. **AI Gelen Kutusu:** bütün öneriler (tür, müşteri, tarih, uyarı sayısı); kullanıcı yalnız yetkili olduğu görevleri görür.
2. **İnceleme:** solda kaynak belge, sağda ERP formu; uyarılı ve zorunlu alanlar işaretli, alana tıklayınca kaynağı gösterilir.
3. **Kaydın içinde:** ör. UYG ekranında benzer kayıtlar.
4. **Ana Sayfa:** bekleyen öneri sayısı ve günlük özet.

Kullanıcı ayrı AI programı kurmaz; ERP'yi tarayıcıdan açar.

## 9. MES entegrasyonu

| Olay | Görev | Sonuç |
|---|---|---|
| Duruş kapandı | `mes.downtime-classify` | Neden önerisi |
| Vardiya bitti | `production.shift-summary` | Rakamları SQL hesaplar, AI metni yazar |
| Arıza açıldı | Benzer arıza araması | Bakım ekranında geçmiş çözümler |
| Ölçüm eğilimi (istatistik bulur) | Uyarı metni | Kaliteye |

- AI tezgâha komut göndermez; program, ofset, başlatma ve durdurmaya erişmez.
- Atölye işlemleri AI'ı beklemez. Canlı alarmlar sabit kurallarla üretilir.
- Olay iş transaction'ında `appendEvent` ile yazılır; abone yalnız `ai.jobs` satırı açar, model çağırmaz. İş modülleri henüz olay yazmaz, bu eklenecektir.
- Tezgâhtan otomatik veri toplama taslaktır (Q07); AI önce elle girilen kayıtları kullanır.

## 10. Yetki, güvenlik ve izlenebilirlik

| Seviye | İşler |
|---|---|
| Otomatik | Sınıflandırma, özet, taslak önerisi |
| İnsan onayıyla | ERP'ye giren her kayıt, dışarı giden her e-posta |
| AI'a kapalı | Kalite kararı, FAI onayı, COC, sapma kabulü, blokaj kaldırma, sevk, PIN ve yetki işlemleri |

Süre / termin / kalibrasyon takibi, numara ve tutar hesabı AI ile değil, SQL ve zamanlanmış kurallarla yapılır. CMM raporu okuma K-120 sütun eşlemesiyle kalır.

- `ai-worker` ayrı DB kullanıcısıyla `ai.*` tablolarına yazar, diğer tablolarda yalnız gereken kolonları okur.
- Audit'te öneriyi AI'ın hazırladığı, onaylayan kişi ve değiştirilen alanlar görünür; model ve istem sürümü saklanır.
- Belge metni ve istem loglara yazılmaz. Saklama süresi Q12, belge barındırma Q08 kararına bağlıdır.
- AI sunucusunun internet çıkışı kapalıdır, yalnız model güncellemesinde açılır.
- Dışarıdan erişim gerekiyorsa VPN önerilir; PostgreSQL, vLLM, SSH ve uzak masaüstü internete açılmaz.

### Çalışma ayarları (başlangıç)

| Konu | Değer |
|---|---|
| Eşzamanlı iş | 2; ölçerek artırılır |
| Öncelik | Kullanıcının beklediği → gelen mail → rapor |
| Tekrar deneme | En çok 3, artan beklemeyle |
| Çöken işçi | Kiralama süresi dolunca iş yeniden alınır |
| Tekrar koruması | görev + belge özeti + istem sürümü |
| Model çağrısı | Transaction ve satır kilidi dışında |

## 11. Model seçimi ve eğitim

| Görev | Aday |
|---|---|
| Mail / PDF okuma, metin, özet | Qwen3.8-27B (32 GB kartta 4-bit sürüm) |
| Karşılaştırma | Gemma 4 |
| Kötü taranmış belge | PaddleOCR-VL veya MinerU |
| Benzer kayıt arama | bge-m3 (1024 boyut) |

Adaylar web araştırmasına dayanır, bu projede denenmedi. Lisans indirmeden önce model kartından doğrulanır. Seçim, kullanımına izin verilmiş gerçek belgelerle yapılır; belgeler Git'e girmez.

Başlangıçta özel eğitim yapılmaz: talimat + örnekler, işlem anındaki ERP verisi ve belge arama kullanılır. Kullanıcı düzeltmeleri saklanır; yüzlerce örnekten sonra aynı hata sürüyorsa yalnız o görev için ince ayar değerlendirilir. Fiyat ve stok gibi değişen bilgi modele eğitimle öğretilmez.

## 12. Uygulama sırası

Önkoşul — yerel kurulum:

- `config/values.cjs` production'da `PROXY_SIGNING_SECRET` ister; imzalı bulut proxy'si olmayacağından yerel ters vekil kipi gerekir (API yalnız Caddy'nin eriştiği iç ağda).
- Production HTTPS ister: iç alan adı ve sertifika. CSP başlıkları Caddy'ye taşınır.
- `files` modülü ve `core/files/storage.js` taslaktır; yerel disk sürücüsü yazılır.
- `backups` modülü yerel dizinlere bağlanır; geri yükleme denenmeden canlıya geçilmez.

AI:

1. `ai` tabloları, görev kaydı, kuyruk
2. `ai-worker` ve sahte modelle testler (GPU gerekmez)
3. AI Gelen Kutusu ve teklif inceleme ekranı
4. Elle belge yükleyerek `sales.rfq-extract`
5. vLLM bağlantısı, 50–100 gerçek belgeyle ölçüm
6. Posta kutusu bağlantısı (Q11) ve `mail.classify`
7. Satın alma, kalite ve MES görevleri; en son teknik resimden ölçü okuma

### Kabul ölçütleri (öneri)

- Kritik alan (parça no, revizyon, adet) doğruluğu en az %95; kaynağı olmayan değer uyarısız geçmez.
- Aynı belge iki öneri, aynı öneri iki kayıt oluşturmaz (eşzamanlı istek dahil).
- İzni olmayan kullanıcı öneriyi ve kaynak belgeyi göremez; maliyet verisi modele gitmez.
- Hedef kayıt değiştiyse öneri uygulanmaz.
- AI sunucusu kapalıyken bütün ERP / MES akışları çalışır.
- Model veya istem değişince ölçüm kümesi yeniden çalıştırılır.

## 13. Açık sorular

1. İnternete açıklık yalnız çıkış mı, ERP'ye dışarıdan giriş de mi? Girecekler yalnız çalışanlar mı?
2. Teklif talepleri ortak adrese mi, kişisel adreslere mi geliyor?
3. Kalemler çoğunlukla mail metninde mi, Excel'de mi, PDF teknik resimde mi?
4. Kullanılabilir GPU / sunucu var mı, bütçe nedir?
5. Neon'daki gerçek veri taşınacak mı?
6. Dışarı e-posta Brevo ile mi, firmanın SMTP sunucusuyla mı gidecek?

## Kaynaklar

- vLLM yapılandırılmış çıktı: https://docs.vllm.ai/en/latest/features/structured_outputs/
- Qwen3.8-27B: https://huggingface.co/Qwen/Qwen3.8-27B
- Yerel OCR modelleri: https://vdf.ai/blog/best-local-ocr-models/
- bge-m3: https://docs.api.nvidia.com/nim/reference/baai-bge-m3
