## 6 Klasör düzeni ve eski ZIP’in dönüşümü

Önerim: mevcut `frontend/` ve `backend/` köklerini koruyalım. M83’ün `apps/web` ve `apps/api` adlarını taklit etmek mimariyi daha doğru yapmaz; mevcut deploy ve import yollarını gereksiz değiştirmeyelim. Worker ayrı süreç olarak backend kodunu kullansın; Edge kendi package’ına sahip olsun. Npm workspace kullanımı ortak paket gerektiğinde kontrollü uygulanır; root lock’a geçiş ayrı değişikliktir, mevcut iki lockfile körlemesine silinmez.

| Hedef yol | Görev |
|---|---|
| `frontend/src/app/` | Router, providers, uygulama kabuğu |
| `frontend/src/features/<modul>/` | Sayfa, API çağrısı, form, sorgu anahtarları ve modül bileşenleri |
| `frontend/src/components/` | Ortak tablo, alan, modal ve durum göstergeleri |
| `frontend/src/lib/` | API istemcisi, token yenileme, tarih/sayı araçları |
| `frontend/src/offline/` | IndexedDB komut kuyruğu, senkronizasyon, çatışma ekranı |
| `backend/src/server.js` | API başlatma ve graceful shutdown |
| `backend/src/app.js` | Express uygulaması; testte port açmadan kurulabilir |
| `backend/src/worker.js` | Worker başlatma; aynı servisleri çağırır, HTTP uygulaması açmaz |
| `backend/src/config/` | Ortam doğrulama, tek Sequelize instance, Redis bağlantı ayarları |
| `backend/src/core/` | Hatalar, logger, transaction, audit, outbox, numaralandırma ve storage arayüzü |
| `backend/src/middleware/` | Auth, izin, doğrulama, rate limit, requestId ve hata yanıtı |
| `backend/src/models/` | Mevcut merkezi Sequelize model dizini; açık sahip-modül kataloğu |
| `backend/src/modules/<modul>/` | index, routes, controller, service, repository, schemas, policies, presenter, events |
| `backend/src/workflows/` | ReleaseWorkOrder, RecordProduction, AcceptFinalInspection, DispatchShipment gibi ortak işlemler |
| `backend/src/jobs/` | Outbox teslimi, mail, rapor, hesaplama ve zamanlanmış işler |
| `backend/src/integrations/` | E-posta, S3, e-belge ve diğer sağlayıcı adaptörleri |
| `backend/migrations/` ve `backend/seeders/` | CLI için CommonJS sınırı; src ESM kalır |
| `edge-gateway/` | connectors, pipeline, buffer, sender, heartbeat ve simulator |
| `packages/shared/` | Güvenli ortak schema, event adı, hata kodu; sır ve DB modeli içermez |
| `infra/` | Docker/nginx, DB rol ve partition bakımı, backup/restore |
| `docs/` | Kararlar, veri sözlüğü, durumlar, izinler, API, olaylar, kabul senaryoları |

Model dizini merkezi kalabilir; her modül yalnız kendi model erişimini repository’de yapar. Merkezi registry, diğer modülün tablosunu değiştirme izni değildir. `models/associations.js` ilişkileri kurar, modül sınırları import kuralları ve kod incelemesiyle korunur. Büyük tek service dosyası yerine work-orders, parts, routings gibi kaynak bazlı dosyalar açılabilir; 1.495 boş dosya zorunlu şablon kabul edilmez.

### Eski modüllerin yeni sorumluluklara eşleştirilmesi

| Eski ZIP modülü | Hedef | Dönüşüm |
|---|---|---|
| auth | auth | Korunur; refresh rotation, cihaz PIN, MFA tamamlanır |
| system | users, machines, core ayarları | Kullanıcı/rol, tezgâh/bakım ve platform ayarları ayrılır |
| inventory | stock | İsim/sorumluluk eşleştirmesi; var olan lot/hareket/rezerv/takım modelleri korunarak geliştirilir |
| production | production + planning | Parça/rota/iş emri korunur; planlama ayrı servis alanı olur |
| shopfloor | mes | Vardiya/atama/üretim/duruş korunur; ingest ve Edge ayrı eklenir |
| commercial | sales + purchasing + external | Müşteri siparişi, satın alma ve fason sahipliği ayrılır; sevkiyat sahibi açık tanımlanır |
| finance | accounting; teklif sales’e | Maliyet/fatura/ödeme korunur; genel muhasebe eklenir, quote tek sahibi sales olur |
| quality | quality | FAI/ölçüm/NCR korunur; doküman, CAPA, risk, denetim, tedarikçi şartları genişler |
| dashboard, reports, search | Okuma modülleri | Eski global arama kaybolmaz; dashboard/report read model kuralları netleşir |
| files, audit, notifications | Ortak servisler ve modüller | Dosya revision/link, denetim ve outbox korunur; görev/iç talep eklenir |

Sevkiyatın önerilen sahibi sales içinde shipment alt alanıdır; üretim kaydından bağımsız belge ve miktar yönetir. Muhasebe waybill/e-document resmi belge durumunu yürütür; fiziksel sevk tek transaction ile sales ve stock servisleri arasında gerçekleşir. Bu, M83’ün üretim odaklı SHIPPED modeline bilinçli uyarlamadır.

