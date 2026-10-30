/** UYGULANDI: user_roles Model.init eşdeğeri. Tabloyu yalnız migration oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar, ID alanı üreticisi ve ortak model seçenekleri.
import { commonAttributes, idField, modelOptions } from './identity-common.js';
// Tablonun belge kataloğundaki tanımı; çalışma zamanında kullanılmaz, dokümantasyon/denetim içindir.
export const modelPlan = Object.freeze({
  // PostgreSQL şeması.
  "schema": "system",
  // Tablo adı.
  "table": "user_roles",
  // Katalogdaki model adı.
  "model": "UserRoles",
  // Tablonun amacı.
  "purpose": "Kullanıcı rol ataması",
  // Hangi sürümde yer aldığı.
  "phase": "V1",
  // Uygulama durumu: model ve migration yazıldı.
  "status": "MODEL_UYGULANDI",
  // Kayıtlar güncellenebilir.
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
  // Yabancı anahtarlar dışında sütun yok.
  "fields": [],
  // Yabancı anahtar ilişkileri.
  "relations": [
    // Atanan kullanıcı; kullanıcı silinmek istenirse atama varken engellenir.
    {
      "field": "user_id",
      "target": "system.users",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    // Atanan rol; rol silinmek istenirse atama varken engellenir.
    {
      "field": "role_id",
      "target": "system.roles",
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
  "modelPath": "backend/src/models/system-user-roles.model.js",
  // Tablonun sahibi olan modül.
  "ownerModules": [
    // Kullanıcı yönetimi modülü.
    "users"
  // Sahip modüller sonu.
  ],
  // Tabloyu oluşturan migration.
  "migration": "20261029000100-create-system-identity.js"
// modelPlan sonu.
});
// UserRole modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
  // Model daha önce kaydedildiyse aynısı döner.
  if (sequelize.models.UserRole) return sequelize.models.UserRole;
  // system.user_roles için ortak seçenekler.
  const options = modelOptions('user_roles', sequelize);
  // Aynı kullanıcıya aynı rol iki kez atanamaz (migration'daki kısıtla aynı ad).
  options.indexes = [{ unique: true, name: 'user_roles_pair_unique', fields: ['user_id','role_id'] }];

  // Sütun tanımlarıyla model oluşturulur.
  const model = sequelize.define('UserRole', { ...commonAttributes(),
    // Kullanıcı ve rol ID'leri (string olarak okunur).
    user_id: idField('user_id'), role_id: idField('role_id'),
  // Sütunlar sonu; seçenekler uygulanır.
  }, options);
  // Kayıtlı model döner.
  return model;
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / system.user_roles ara tablosu.
 * Kullanıcı ile rol arasındaki çoka-çok ilişkiyi tutar. Bir kullanıcının birden çok rolü olabilir.
 * (user_id, role_id) çifti tekildir; aynı rol iki kez atanamaz. Yabancı anahtarlar RESTRICT'tir: ataması olan kullanıcı
 * veya rol silinemez, önce atama kaldırılmalıdır (kör cascade delete yok).
 * Rol ataması değiştiğinde kullanıcının permission_version değeri artırılmalıdır (kullanıcı yönetimi uygulanırken).
 */
