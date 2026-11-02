/** UYGULANDI: core.outbox_events Model.init eşdeğeri. Tabloyu yalnız migration 20261103000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// BIGINT kimlikleri string döndüren ortak alan tanımı.
import { idField } from './identity-common.js';
// Güncelleme/silme reddeden kancalar.
import { appendOnlyHooks } from './append-only.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz; kod-tasarım uyumu için).
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "outbox_events",
  "model": "OutboxEvents",
  "purpose": "İş verisiyle atomik yazılan olay",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by"],
  "fields": [
    {"name": "event_id","type": "uuid","nullable": false},
    {"name": "event_name","type": "text","nullable": false},
    {"name": "schema_version","type": "int","nullable": false},
    {"name": "aggregate_type","type": "text","nullable": false},
    {"name": "aggregate_id","type": "text","nullable": false},
    {"name": "aggregate_version","type": "int","nullable": false},
    {"name": "payload","type": "json","nullable": false},
    {"name": "correlation_id","type": "text","nullable": false},
    {"name": "occurred_at","type": "time","nullable": false}
  ],
  "relations": [
    {"field": "actor_id","target": "system.users","nullable": true,"onDelete": "RESTRICT","cardinality": "many-to-one"}
  ],
  "constraints": [
    "UNIQUE (event_id)",
    "event_name 'modül.nesne.olay'; aggregate_type 'şema.tablo'; aggregate_version >= 0",
    "payload JSON nesnesi, en çok 64 KB; hassas anahtar içeremez (uygulama reddeder)",
    "UPDATE/DELETE/TRUNCATE trigger ile reddedilir"
  ],
  "source": "M83 s.32–39; P38 s.24–28; event-contract.md §9; findings B08–B10",
  "modelPath": "backend/src/models/core-outbox-events.model.js",
  "ownerModules": ["platform"],
  "migration": "20261103000100-core-outbox.js"
});
// OutboxEvent modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Model daha önce kaydedildiyse aynısı döner.
 if(sequelize.models.OutboxEvent) return sequelize.models.OutboxEvent;
 // Sütun tanımları (migration ile birebir).
 return sequelize.define('OutboxEvent',{
  // BIGINT birincil anahtar (string döner).
  id:{...idField('id'),primaryKey:true,autoIncrement:true},
  // Olayı oluşturan kullanıcı (sistem olaylarında boş).
  created_by:{...idField('created_by'),allowNull:true},
  // Dışa açık olay kimliği; teslim ve kanıt kayıtları buna bağlanır.
  event_id:{type:DataTypes.UUID,allowNull:false,unique:true},
  // Olay adı (ör. production.work_order.released).
  event_name:{type:DataTypes.TEXT,allowNull:false},
  // Payload şema sürümü.
  schema_version:{type:DataTypes.INTEGER,allowNull:false},
  // Olayın ait olduğu nesne: tip ('şema.tablo'), kimlik ve sürüm (B10 sıra koruması).
  aggregate_type:{type:DataTypes.TEXT,allowNull:false},
  aggregate_id:{type:DataTypes.TEXT,allowNull:false},
  aggregate_version:{type:DataTypes.INTEGER,allowNull:false},
  // Olay verisi (hassas alan içermez).
  payload:{type:DataTypes.JSONB,allowNull:false},
  // Olayı üreten isteğin kimliği.
  correlation_id:{type:DataTypes.TEXT,allowNull:false},
  // İşlemi yapan kullanıcı (sistem olaylarında boş).
  actor_id:{...idField('actor_id'),allowNull:true},
  // Olay zamanı.
  occurred_at:{type:DataTypes.DATE,allowNull:false,defaultValue:DataTypes.NOW},
 // core şeması; yalnız created_at; güncelleme/silme kancalarla kapalı.
 },{sequelize,schema:'core',tableName:'outbox_events',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false,
  hooks:appendOnlyHooks('core.outbox_events')});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / core.outbox_events tablosu (kalıcı olay defteri).
 * Olay, iş verisiyle aynı transaction'da src/core/outbox/append.js tarafından ham SQL ile yazılır; bu model okuma ve ilişki
 * kaydı içindir. İş geri alınırsa olay da geri alınır (AT02); commit olursa olay kaybolmaz.
 * Değişmezlik: DB trigger'ı UPDATE/DELETE/TRUNCATE'i reddeder; model kancaları ikinci savunma hattıdır.
 * Teslim durumu bu tabloda değil core.event_deliveries'te tutulur.
 */
