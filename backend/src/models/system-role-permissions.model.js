/** UYGULANDI: role_permissions Model.init eşdeğeri. Tabloyu yalnız migration oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar, ID alanı üreticisi ve ortak model seçenekleri.
import { commonAttributes, idField, modelOptions } from './identity-common.js';
// Tablonun belge kataloğundaki tanımı; çalışma zamanında kullanılmaz, dokümantasyon/denetim içindir.
export const modelPlan = Object.freeze({
  // PostgreSQL şeması.
  "schema": "system",
  // Tablo adı.
  "table": "role_permissions",
  // Katalogdaki model adı.
  "model": "RolePermissions",
  // Tablonun amacı.
  "purpose": "Rol izin eşleştirmesi",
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
    // İzni alan rol; eşleşme varken rol silinemez.
    {
      "field": "role_id",
      "target": "system.roles",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    // Verilen izin; eşleşme varken izin silinemez.
    {
      "field": "permission_id",
      "target": "system.permissions",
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
  "modelPath": "backend/src/models/system-role-permissions.model.js",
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
// RolePermission modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
  // Model daha önce kaydedildiyse aynısı döner.
  if (sequelize.models.RolePermission) return sequelize.models.RolePermission;
  // system.role_permissions için ortak seçenekler.
  const options = modelOptions('role_permissions', sequelize);
  // Aynı role aynı izin iki kez verilemez (migration'daki kısıtla aynı ad).
  options.indexes = [{ unique: true, name: 'role_permissions_pair_unique', fields: ['role_id','permission_id'] }];

  // Sütun tanımlarıyla model oluşturulur.
  const model = sequelize.define('RolePermission', { ...commonAttributes(),
    // Rol ve izin ID'leri (string olarak okunur).
    role_id: idField('role_id'), permission_id: idField('permission_id'),
  // Sütunlar sonu; seçenekler uygulanır.
  }, options);
  // Kayıtlı model döner.
  return model;
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / system.role_permissions ara tablosu.
 * Rol ile izin arasındaki çoka-çok ilişkiyi tutar; "bu rol bu işlemi yapabilir" bilgisidir.
 * (role_id, permission_id) çifti tekildir. Yabancı anahtarlar RESTRICT'tir.
 * Bir bağ silindiğinde etkisi anında görülür: oturum kontrolü izinleri her istekte DB'den yeniden okur
 * (entegrasyon testi bunu doğrular).
 */
