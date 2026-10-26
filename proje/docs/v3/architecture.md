## 5 Önerilen uygulama mimarisi

**Yapı:** Tek Git deposu, modüler monolit, ayrı API ve worker süreçleri, fabrikada ayrı Edge. Express/Sequelize seçimi kesin; aşağıdaki organizasyon bu seçime uyarlanmış öneridir.

```mermaid
flowchart TD
  Web["React ofis ve operatör ekranları"] --> Gateway["HTTPS giriş noktası"]
  Edge["Fabrika Edge ve SQLite tampon"] --> Gateway
  Gateway --> API["Express API ve iş servisleri"]
  API --> DB["PostgreSQL ve Outbox"]
  Worker["Worker ve aynı iş servisleri"] --> DB
  Worker --> Redis["Redis ve BullMQ"]
  API --> Files["Özel dosya deposu"]
  Worker --> Files
  Worker --> External["E-posta ve e-belge sağlayıcıları"]
  Redis --> API
```

Şemadaki oklar başlıca bağlantıları gösterir; bütün olay sırasını göstermez. Worker ve API aynı servis/repository kodunu kullanır; ayrı uygulama mantığı kopyalanmaz. Ortak PostgreSQL ve Redis kullanmaları, aynı bağlantı nesnesini süreçler arasında paylaşmaları anlamına gelmez: her süreç bir Sequelize instance ve kontrollü pool açar. Toplam bağlantı bütçesi süreç sayısına göre hesaplanır.

### Katman sorumlulukları

| Katman | Sorumluluk | Yapmaması gereken |
|---|---|---|
| routes | Express Router; validation, auth, permission, controller bağlama | İş hesaplama veya doğrudan SQL |
| controller | Girdiyi/kimliği alma, service çağırma, HTTP yanıtı | Transaction boyunca iş kurallarını dağıtmak |
| service | İş kuralı, durum geçişi, transaction, domain event | HTTP response nesnesine bağımlılık |
| workflows | Birden çok modülün ortak transaction içindeki koordinasyonu | Başka modülün repository/modelini doğrudan değiştirmek |
| repository | Sahip olduğu modellerle sorgu, kilit, koşullu güncelleme | Rol/iş kararı veya doğrudan e-posta |
| models | Sequelize tablo/alan/ilişki tanımı | Migration yerine sync; dış sisteme iş yapan gizli hook |
| policies | Endpoint yanında kayıt ve eylem kapsamı | Yalnız frontend düğmesini gizlemeye güvenmek |
| presenters | Yanıt/rapor alanlarını izinlere göre seçme | Modelin bütün alanlarını otomatik açma |
| schemas | İstek/yanıt biçimi; JSON Schema + Ajv önerisi | Sequelize modeli veya PostgreSQL schema’sıyla karıştırılmak |

Repository iş akışından gelen transaction’ı zorunlu alır. Salt okuma fonksiyonlarında transaction isteğe bağlı olabilir; kritik yazma fonksiyonları transaction’sız çalışmayı reddeder. Business service ile workflow arasında tek transaction sahibi belirlenir; alt servisler bağımsız commit yapmaz. Dar SQL gereken yerde `sequelize.query` aynı instance ve aynı transaction ile kullanılır. Ayrı pg Pool kurulmaz.

### Fastify ve Knex yerine karşılıklarımız

| M83 örneği | Bizim karşılığı |
|---|---|
| Fastify route/plugin | Express Router + middleware + modül mount |
| request/reply | req/res; merkezi dört argümanlı hata middleware’i |
| preHandler permission | authenticate + requirePermission + kayıt policy |
| Fastify/Ajv route schema | Ajv ile açık validation middleware’i; OpenAPI ortak sözleşmesi |
| Knex query builder | Sequelize model sorgusu; gerekirse parametreli SQL |
| Knex transaction/trx | Sequelize managed transaction ve açık `{ transaction: t }` |
| Knex migrations | sequelize-cli v6 migration; gerekli DDL SQL ile |
| @fastify/helmet ve rate-limit | Express uyumlu helmet ve rate-limit katmanı |
| Fastify WebSocket plugin | Express HTTP sunucusuna bağlanan WebSocket katmanı; protokol tutarlı seçilir |

Sequelize transaction ve satır kilidi desteği sunar; bunlar kendiliğinden her sorguya uygulanmaz [T1]. İyimser kilit de açık yapılandırma/koşullu sorgu gerektirir [T2]. Express/Sequelize tercihi teknik engel değil, bu kuralların sorumlusunu bizim uygulamamıza taşır.

