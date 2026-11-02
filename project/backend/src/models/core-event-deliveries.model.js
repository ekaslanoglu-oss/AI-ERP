/** UYGULANDI: core.event_deliveries Model.init eşdeğeri. Tabloyu yalnız migration 20261103000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// BIGINT kimlikleri string döndüren ortak alan tanımı.
import { idField } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz; kod-tasarım uyumu için).
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "event_deliveries",
  "model": "EventDeliveries",
  "purpose": "Abone başına kalıcı teslim ve retry",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "subscriber","type": "text","nullable": false},
    {"name": "status","type": "text","nullable": false},
    {"name": "attempts","type": "int","nullable": false},
    {"name": "next_attempt_at","type": "time","nullable": true},
    {"name": "lease_until","type": "time","nullable": true},
    {"name": "lease_token","type": "uuid","nullable": true},
    {"name": "last_error_code","type": "text","nullable": true},
    {"name": "last_error_at","type": "time","nullable": true},
    {"name": "processed_at","type": "time","nullable": true}
  ],
  "relations": [
    {"field": "event_id","target": "core.outbox_events.event_id","nullable": false,"onDelete": "RESTRICT","cardinality": "many-to-one"}
  ],
  "constraints": [
    "UNIQUE (event_id, subscriber)",
    "status: pending | processing | done | dead",
    "processing ⇔ lease_until ve lease_token dolu; pending ⇒ next_attempt_at dolu; done ⇔ processed_at dolu",
    "last_error_code yalnız büyük harf kod; ham hata mesajı yazılmaz"
  ],
  "source": "M83 s.32–39; P38 s.24–28; event-contract.md §9; findings B08–B10; constraints.md",
  "modelPath": "backend/src/models/core-event-deliveries.model.js",
  "ownerModules": ["platform"],
  "migration": "20261103000100-core-outbox.js"
});
// EventDelivery modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Model daha önce kaydedildiyse aynısı döner.
 if(sequelize.models.EventDelivery) return sequelize.models.EventDelivery;
 // Sütun tanımları (migration ile birebir).
 return sequelize.define('EventDelivery',{
  // BIGINT birincil anahtar (string döner).
  id:{...idField('id'),primaryKey:true,autoIncrement:true},
  // Kaydı oluşturan ve son güncelleyen kullanıcı (işleyici güncellemelerinde boş).
  created_by:{...idField('created_by'),allowNull:true},
  updated_by:{...idField('updated_by'),allowNull:true},
  // İyimser kilit sürümü (her durum değişikliğinde artar).
  version:{type:DataTypes.INTEGER,allowNull:false,defaultValue:0,validate:{min:0}},
  // Teslim edilen olay.
  event_id:{type:DataTypes.UUID,allowNull:false},
  // Abone adı (ör. stock.reserve-on-release).
  subscriber:{type:DataTypes.TEXT,allowNull:false},
  // Durum.
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'pending',validate:{isIn:[['pending','processing','done','dead']]}},
  // Kaç kez alındığı (alındığında artar).
  attempts:{type:DataTypes.INTEGER,allowNull:false,defaultValue:0,validate:{min:0}},
  // Bekleyen teslimin en erken alınabileceği zaman.
  next_attempt_at:{type:DataTypes.DATE,allowNull:true},
  // Kiralama bitişi ve sahibini gösteren belirteç.
  lease_until:{type:DataTypes.DATE,allowNull:true},
  lease_token:{type:DataTypes.UUID,allowNull:true},
  // Son hatanın kodu ve zamanı.
  last_error_code:{type:DataTypes.TEXT,allowNull:true},
  last_error_at:{type:DataTypes.DATE,allowNull:true},
  // İşlendiği zaman (done).
  processed_at:{type:DataTypes.DATE,allowNull:true},
 },{sequelize,schema:'core',tableName:'event_deliveries',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / core.event_deliveries tablosu (abone başına teslim ve yeniden deneme).
 * Satırlar olayla aynı transaction'da append.js tarafından açılır; durum geçişleri src/core/outbox/dispatcher.js ve
 * consumer.js'te ham SQL ile yapılır: pending → processing (kiralama) → done | pending (yeniden deneme) | dead.
 * lease_token, süresi dolup başka işleyiciye geçen teslimin eski sahibinin durumu ezmesini önler.
 * dead teslim yalnız settings modülünün açıklamalı "yeniden dene" komutuyla pending'e döner (audit'e yazılır).
 */
