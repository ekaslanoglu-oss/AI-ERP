/** UYGULANDI: core.processed_events Model.init eşdeğeri. Tabloyu yalnız migration 20261103000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// BIGINT kimlikleri string döndüren ortak alan tanımı.
import { idField } from './identity-common.js';
// Güncelleme/silme reddeden kancalar.
import { appendOnlyHooks } from './append-only.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz; kod-tasarım uyumu için).
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "processed_events",
  "model": "ProcessedEvents",
  "purpose": "Abonenin atomik işlenme kanıtı",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by"],
  "fields": [
    {"name": "subscriber","type": "text","nullable": false},
    {"name": "processed_at","type": "time","nullable": false}
  ],
  "relations": [
    {"field": "event_id","target": "core.outbox_events.event_id","nullable": false,"onDelete": "RESTRICT","cardinality": "many-to-one"}
  ],
  "constraints": [
    "UNIQUE (event_id, subscriber)",
    "UPDATE/DELETE/TRUNCATE trigger ile reddedilir"
  ],
  "source": "M83 s.32–39; P38 s.24–28; event-contract.md §9; constraints.md",
  "modelPath": "backend/src/models/core-processed-events.model.js",
  "ownerModules": ["platform"],
  "migration": "20261103000100-core-outbox.js"
});
// ProcessedEvent modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Model daha önce kaydedildiyse aynısı döner.
 if(sequelize.models.ProcessedEvent) return sequelize.models.ProcessedEvent;
 // Sütun tanımları (migration ile birebir).
 return sequelize.define('ProcessedEvent',{
  // BIGINT birincil anahtar (string döner).
  id:{...idField('id'),primaryKey:true,autoIncrement:true},
  // Ortak alan (işleyici yazar; boş).
  created_by:{...idField('created_by'),allowNull:true},
  // İşlenen olay.
  event_id:{type:DataTypes.UUID,allowNull:false},
  // İşleyen abone.
  subscriber:{type:DataTypes.TEXT,allowNull:false},
  // İşlenme zamanı.
  processed_at:{type:DataTypes.DATE,allowNull:false,defaultValue:DataTypes.NOW},
 // core şeması; yalnız created_at; güncelleme/silme kancalarla kapalı.
 },{sequelize,schema:'core',tableName:'processed_events',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false,
  hooks:appendOnlyHooks('core.processed_events')});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / core.processed_events tablosu (abone işlenme kanıtı).
 * consumer.js, abonenin DB etkisiyle aynı transaction'da buraya (event_id, subscriber) ekler. UNIQUE kısıt sayesinde aynı
 * olay aynı abone için ikinci kez işlenmez: süresi dolan kiralama, elle yeniden deneme veya eşzamanlı iki işleyici
 * çift etki üretmez. Etki geri alınırsa kanıt da geri alınır. Tablo salt-eklemedir (trigger).
 */
