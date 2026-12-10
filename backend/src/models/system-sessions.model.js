// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar, ID alanı üreticisi ve ortak model seçenekleri.
import { commonAttributes,idField,modelOptions } from './identity-common.js';
// Tablonun belge kataloğundaki tanımı; çalışma zamanında kullanılmaz, dokümantasyon/denetim içindir.
export const modelPlan=Object.freeze({
  // PostgreSQL şeması.
  "schema": "system",
  // Tablo adı.
  "table": "sessions",
  // Katalogdaki model adı.
  "model": "Sessions",
  // Tablonun amacı.
  "purpose": "Ofis ve tablet oturumu",
  // Hangi sürümde yer aldığı.
  "phase": "V1",
  // Uygulama durumu: model ve migration yazıldı.
  "status": "MODEL_UYGULANDI",
  // Kayıtlar güncellenebilir (son görülme, iptal).
  "immutable": false,
  // Birincil anahtar tipi.
  "primaryKey": "id BIGINT identity",
  // Her tabloda bulunan ortak sütunlar.
  "commonFields": [
    // Birincil anahtar.
    "id",
    // Oluşturulma zamanı.
    "created_at",
    // Oluşturan kullanıcı.
    "created_by",
    // Son güncelleme zamanı.
    "updated_at",
    // Son güncelleyen kullanıcı.
    "updated_by",
    // İyimser kilit sürümü.
    "version"
  // Ortak sütunlar sonu.
  ],
  // Tabloya özgü sütunlar.
  "fields": [
    // Oturumun açıldığı cihaz (tablet vb.; isteğe bağlı).
    {
      "name": "device_id",
      "type": "text",
      "nullable": true
    },
    // Oturum iptal edildiyse (çıkış) zamanı.
    {
      "name": "revoked_at",
      "type": "time",
      "nullable": true
    },
    // Oturumun kesin bitiş zamanı.
    {
      "name": "expires_at",
      "type": "time",
      "nullable": false
    },
    // Oturum belirtecinin SHA-256 özeti; belirtecin kendisi DB'de tutulmaz.
    {
      "name": "token_hash",
      "type": "text",
      "nullable": false
    },
    // Oturum açıldığındaki kullanıcı izin sürümü; değişmişse oturum geçersiz.
    {
      "name": "permission_version",
      "type": "int",
      "nullable": false
    },
    // Son etkinlik zamanı (boşta kalma süresi için).
    {
      "name": "last_seen_at",
      "type": "time",
      "nullable": false
    }
  // Sütunlar sonu.
  ],
  // Yabancı anahtar ilişkileri.
  "relations": [
    // Oturumun sahibi kullanıcı.
    {
      "field": "user_id",
      "target": "system.users",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  // İlişkiler sonu.
  ],
  // Katalogdaki genel kısıt notları.
  "constraints": [
    // Yabancı anahtarlar migration ile kurulur.
    "FK alanları migration ile kurulacak",
    // Tekillik kuralları kısıt kataloğundan gelir.
    "Kaynak işlem tekilliği kaynak-kısıt kataloğuna göre",
    // Miktar/para kuralları domain sözleşmesinden gelir.
    "Miktar/para doğrulaması domain sözleşmesine göre"
  // Kısıt notları sonu.
  ],
  // Tasarımın dayandığı kaynak belge sayfaları.
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7",
  // Bu dosyanın yolu.
  "modelPath": "backend/src/models/system-sessions.model.js",
  // Tablonun sahibi olan modül.
  "ownerModules": [
    // Kimlik doğrulama modülü.
    "auth"
  // Sahip modüller sonu.
  ],
  // Tabloyu oluşturan migration.
  "migration": "20261029000200-create-auth-sessions.js"
// modelPlan sonu.
});
// Session modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Model daha önce kaydedildiyse aynısı döner.
 if(sequelize.models.Session) return sequelize.models.Session;
 // Sütun tanımlarıyla model oluşturulup döndürülür.
 return sequelize.define('Session',{
 // Ortak alanlar ve oturum sahibinin ID'si.
 ...commonAttributes(),user_id:idField('user_id'),
 // Belirteç özeti: zorunlu, tekil.
 token_hash:{type:DataTypes.TEXT,allowNull:false,unique:true},
 // Oturum açılışındaki izin sürümü.
 permission_version:{type:DataTypes.INTEGER,allowNull:false},
 // Cihaz kimliği ve iptal zamanı (isteğe bağlı).
 device_id:{type:DataTypes.TEXT},revoked_at:{type:DataTypes.DATE},
 // Kesin bitiş zamanı: zorunlu.
 expires_at:{type:DataTypes.DATE,allowNull:false},
 // Son etkinlik; varsayılan şimdi.
 last_seen_at:{type:DataTypes.DATE,allowNull:false,defaultValue:DataTypes.NOW}
 // Ortak seçenekler + varsayılan sorgularda token_hash hiç okunmaz.
 },{...modelOptions('sessions',sequelize),defaultScope:{attributes:{exclude:['token_hash']}}});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / system.sessions tablosu (sunucu tarafı oturum).
 * Mimari karar: JWT yerine sunucuda tutulan opak oturum. Tarayıcıya 32 baytlık rastgele belirteç HttpOnly çerezle verilir;
 * DB'de yalnız SHA-256 özeti (token_hash) saklanır. DB sızsa bile özetten çalışan çerez üretilemez.
 * Oturum geçerliliği her istekte DB'den denetlenir: iptal (revoked_at), kesin bitiş (expires_at, 8 saat),
 * boşta kalma (last_seen_at, 30 dk) ve izin sürümü (permission_version) eşleşmesi. Bu sayede çıkış, rol değişikliği veya
 * hesap kapatma anında etkili olur (JWT'de mümkün olmayan anlık iptal).
 * device_id tablet/atölye oturumları için ayrılmıştır. Tabloyu migration 20261029000200 oluşturur.
 */
