/** UYGULANDI: permissions Model.init eşdeğeri. Tabloyu yalnız migration oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar, ID alanı üreticisi ve ortak model seçenekleri.
import { commonAttributes, idField, modelOptions } from './identity-common.js';
// Tablonun belge kataloğundaki tanımı; çalışma zamanında kullanılmaz, dokümantasyon/denetim içindir.
export const modelPlan = Object.freeze({
  // PostgreSQL şeması.
  "schema": "system",
  // Tablo adı.
  "table": "permissions",
  // Katalogdaki model adı.
  "model": "Permissions",
  // Tablonun amacı.
  "purpose": "Eylem ve alan izinleri",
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
  // Tabloya özgü sütunlar.
  "fields": [
    // İzin kodu (ör. sales.order.create); tekil.
    {
      "name": "code",
      "type": "text",
      "nullable": false
    },
    // İznin açıklaması.
    {
      "name": "description",
      "type": "text",
      "nullable": false
    }
  // Sütunlar sonu.
  ],
  // Başka tabloya yabancı anahtar yok.
  "relations": [],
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
  "modelPath": "backend/src/models/system-permissions.model.js",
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
// Permission modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
  // Model daha önce kaydedildiyse aynısı döner.
  if (sequelize.models.Permission) return sequelize.models.Permission;
  // system.permissions için ortak seçenekler.
  const options = modelOptions('permissions', sequelize);
  // Sütun tanımlarıyla model oluşturulur.
  const model = sequelize.define('Permission', { ...commonAttributes(),
    // Kod: zorunlu, tekil; küçük harfle başlar, yalnız a-z 0-9 _ . - içerir.
    code: { type: DataTypes.TEXT, allowNull: false, unique: true, validate: { is: /^[a-z][a-z0-9_.-]*$/ } },
    // Açıklama: zorunlu, boş olamaz.
    description: { type: DataTypes.TEXT, allowNull: false, validate: { notEmpty: true } },
  // Sütunlar sonu; seçenekler uygulanır.
  }, options);
  // Kayıtlı model döner.
  return model;
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / system.permissions tablosu (izin kataloğu).
 * Sistemdeki her yetkilendirilebilir eylem bir izin kodudur (ör. system.permissions.read; hedef mimaride yaklaşık 378 izin).
 * Route'lar requirePermission('kod') ile bu kodları ister; kullanıcı izni rol → rol-izin zinciriyle kazanır.
 * Tasarım kataloğu: docs/v3/catalogs (izin envanteri). Tabloyu migration 20261029000100 oluşturur.
 */
