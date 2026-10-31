// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// BIGINT kimlikleri string taşıyan alan üreticisi.
import { idField } from './identity-common.js';
// Güncelleme/silme reddeden kancalar.
import { appendOnlyHooks } from './append-only.js';
// Tablonun belge kataloğundaki tanımı; çalışma zamanında kullanılmaz, dokümantasyon/denetim içindir.
export const modelPlan=Object.freeze({
  "schema": "core",
  "table": "audit_logs",
  "model": "AuditLogs",
  "purpose": "Kullanıcı değişiklik denetim izi",
  "phase": "V1",
  // Uygulama durumu: model ve migration yazıldı.
  "status": "MODEL_UYGULANDI",
  // Salt-ekleme: DB trigger'ı UPDATE/DELETE/TRUNCATE işlemlerini reddeder.
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by"],
  "fields": [
    {"name": "action","type": "text","nullable": false},
    {"name": "entity_type","type": "text","nullable": false},
    {"name": "entity_id","type": "text","nullable": false},
    {"name": "before","type": "json","nullable": true},
    {"name": "after","type": "json","nullable": true},
    {"name": "request_id","type": "text","nullable": false},
    {"name": "occurred_at","type": "time","nullable": false},
    {"name": "reason","type": "text","nullable": true},
    // Karar 30.10.2026: kullanıcı ve sistem işlemlerini ayırmak için eklendi.
    {"name": "actor_kind","type": "text","nullable": false}
  ],
  "relations": [
    {"field": "actor_id","target": "system.users","nullable": true,"onDelete": "RESTRICT","cardinality": "many-to-one"}
  ],
  "constraints": [
    "actor_kind 'user' ise actor_id zorunlu",
    "before veya after dolu olmalı; her biri en çok 64 KB",
    "UPDATE/DELETE/TRUNCATE trigger ile reddedilir"
  ],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7; findings B18; decisions K-012",
  "modelPath": "backend/src/models/core-audit-logs.model.js",
  "ownerModules": ["audit"],
  // Tabloyu oluşturan migration.
  "migration": "20261030000100-create-core-audit.js"
// modelPlan sonu.
});
// AuditLog modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Model daha önce kaydedildiyse aynısı döner.
 if(sequelize.models.AuditLog) return sequelize.models.AuditLog;
 // Sütun tanımlarıyla model oluşturulup döndürülür.
 return sequelize.define('AuditLog',{
  // Birincil anahtar: otomatik artan BIGINT.
  id:{...idField('id'),primaryKey:true,autoIncrement:true},
  // Kaydı oluşturan kullanıcı (sistem işlemlerinde boş).
  created_by:{...idField('created_by'),allowNull:true},
  // Eylem adı (ör. auth.session.created).
  action:{type:DataTypes.TEXT,allowNull:false},
  // Değişen kaydın tablosu (ör. system.sessions).
  entity_type:{type:DataTypes.TEXT,allowNull:false},
  // Değişen kaydın kimliği.
  entity_id:{type:DataTypes.TEXT,allowNull:false},
  // Değişiklikten önceki durum (maskelenmiş).
  before:{type:DataTypes.JSONB,allowNull:true},
  // Değişiklikten sonraki durum (maskelenmiş).
  after:{type:DataTypes.JSONB,allowNull:true},
  // İşlemi başlatan HTTP isteğinin veya komutun kimliği.
  request_id:{type:DataTypes.TEXT,allowNull:false},
  // İşlem zamanı.
  occurred_at:{type:DataTypes.DATE,allowNull:false,defaultValue:DataTypes.NOW},
  // İsteğe bağlı açıklama.
  reason:{type:DataTypes.TEXT,allowNull:true},
  // İşlemi yapan kullanıcı (sistem işlemlerinde boş).
  actor_id:{...idField('actor_id'),allowNull:true},
  // Aktör türü: 'user' veya 'system'.
  actor_kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['user','system']]}},
 // core şeması; yalnız created_at var; güncelleme/silme kancalarla kapalı.
 },{sequelize,schema:'core',tableName:'audit_logs',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false,
  hooks:appendOnlyHooks('core.audit_logs')});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / core.audit_logs tablosu (değişiklik denetim izi, AS9100 izlenebilirliği).
 * Her veri değişikliği kim (actor), ne zaman (occurred_at), hangi kayıtta (entity_type/entity_id), neyi (before/after)
 * ve hangi istekle (request_id) yaptığıyla birlikte salt-ekleme olarak kaydedilir. Kayıtlar src/core/audit/append.js ile
 * iş transaction'ı içinde yazılır; bu model okuma ve ilişki kaydı içindir.
 * Değişmezlik: DB trigger'ı ham SQL dahil UPDATE/DELETE/TRUNCATE'i reddeder; model kancaları ikinci savunma hattıdır.
 * Sınır (B18): DB sahibi hesap trigger'ı kapatabilir; uygulama ve migration rolleri ayrılana kadar "mutlak değişmezlik"
 * iddia edilmez. Tabloyu migration 20261030000100 oluşturur.
 */
