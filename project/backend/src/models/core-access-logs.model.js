// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// BIGINT kimlikleri string taşıyan alan üreticisi.
import { idField } from './identity-common.js';
// Güncelleme/silme reddeden kancalar.
import { appendOnlyHooks } from './append-only.js';
// Tablonun belge kataloğundaki tanımı; çalışma zamanında kullanılmaz, dokümantasyon/denetim içindir.
export const modelPlan=Object.freeze({
  "schema": "core",
  "table": "access_logs",
  "model": "AccessLogs",
  "purpose": "Hassas veri ve dosya okuma izi",
  "phase": "V1",
  // Uygulama durumu: model ve migration yazıldı.
  "status": "MODEL_UYGULANDI",
  // Salt-ekleme: DB trigger'ı UPDATE/DELETE/TRUNCATE işlemlerini reddeder.
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by"],
  "fields": [
    {"name": "resource_type","type": "text","nullable": false},
    {"name": "resource_id","type": "text","nullable": false},
    {"name": "purpose","type": "text","nullable": true},
    {"name": "occurred_at","type": "time","nullable": false}
  ],
  "relations": [
    {"field": "user_id","target": "system.users","nullable": false,"onDelete": "RESTRICT","cardinality": "many-to-one"}
  ],
  "constraints": ["UPDATE/DELETE/TRUNCATE trigger ile reddedilir"],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7; findings B18; decisions K-012",
  "modelPath": "backend/src/models/core-access-logs.model.js",
  "ownerModules": ["audit"],
  // Tabloyu oluşturan migration.
  "migration": "20261030000100-create-core-audit.js"
// modelPlan sonu.
});
// AccessLog modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Model daha önce kaydedildiyse aynısı döner.
 if(sequelize.models.AccessLog) return sequelize.models.AccessLog;
 // Sütun tanımlarıyla model oluşturulup döndürülür.
 return sequelize.define('AccessLog',{
  // Birincil anahtar: otomatik artan BIGINT.
  id:{...idField('id'),primaryKey:true,autoIncrement:true},
  // Kaydı oluşturan kullanıcı.
  created_by:{...idField('created_by'),allowNull:true},
  // Okunan kaynağın tablosu (ör. core.files).
  resource_type:{type:DataTypes.TEXT,allowNull:false},
  // Okunan kaynağın kimliği.
  resource_id:{type:DataTypes.TEXT,allowNull:false},
  // İsteğe bağlı okuma amacı.
  purpose:{type:DataTypes.TEXT,allowNull:true},
  // Okuma zamanı.
  occurred_at:{type:DataTypes.DATE,allowNull:false,defaultValue:DataTypes.NOW},
  // Okuyan kullanıcı: zorunlu.
  user_id:{...idField('user_id')},
 // core şeması; yalnız created_at var; güncelleme/silme kancalarla kapalı.
 },{sequelize,schema:'core',tableName:'access_logs',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false,
  hooks:appendOnlyHooks('core.access_logs')});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / core.access_logs tablosu (hassas veri ve dosya okuma izi).
 * Teknik resim, kişisel veri gibi hassas kaynakları kimin, ne zaman, hangi amaçla okuduğunu salt-ekleme olarak tutar.
 * Kayıtlar src/core/audit/append.js (appendAccess) ile okuma işleminin transaction'ında yazılır; files modülü uygulanınca
 * dosya indirmeleri buraya düşecektir. Değişmezlik DB trigger'ı ve model kancalarıyla sağlanır (B18 sınırı geçerlidir).
 * Tabloyu migration 20261030000100 oluşturur.
 */
