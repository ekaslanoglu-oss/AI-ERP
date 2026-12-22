/** UYGULANDI: quality.scrap_records Model.init eşdeğeri. Tabloyu yalnız migration 20261222000300-scrap.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes,idField } from './identity-common.js';
// Hurda kaydı (K-125; AS9100 8.7.1): UYG raporundan ya da stok partisinden; hurdaya ayrıldı → hurda alanında → imha edildi; birim maliyet.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "scrap_records",
  "model": "ScrapRecord",
  "purpose": "Hurda kaydı: kaynak (UYG / stok partisi), adet, neden, maliyet, hurda alanı ve imha kanıtı",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name":"number","type":"text","nullable":false},{"name":"source","type":"text","nullable":false},{"name":"quantity","type":"decimal","nullable":false},
    {"name":"description","type":"text","nullable":true},{"name":"unit_cost","type":"decimal","nullable":true},{"name":"currency","type":"text","nullable":true},
    {"name":"cost_source","type":"text","nullable":true},{"name":"status","type":"text","nullable":false},{"name":"quarantine_location","type":"text","nullable":true},
    {"name":"quarantined_at","type":"timestamptz","nullable":true},{"name":"destroyed_on","type":"date","nullable":true},{"name":"destruction_method","type":"text","nullable":true},
    {"name":"destruction_note","type":"text","nullable":true},{"name":"destroyed_at","type":"timestamptz","nullable":true}
  ],
  "relations": [
    {"field":"nonconformance_id","target":"quality.nonconformances","nullable":true,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"lot_id","target":"stock.lots","nullable":true,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"movement_id","target":"stock.movements","nullable":true,"onDelete":"RESTRICT","cardinality":"one-to-one"},
    {"field":"reason_id","target":"system.scrap_reasons","nullable":true,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"quarantined_by_staff_id","target":"system.staff","nullable":true,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"destroyed_by_staff_id","target":"system.staff","nullable":true,"onDelete":"RESTRICT","cardinality":"many-to-one"}
  ],
  "constraints": ["number tekil (HRD-YYYY-NNNN)","kaynak UYG ya da stok partisi + hareket (tam biri)","UYG raporuna tek kayıt","maliyet, para birimi ve kaynağı birlikte",
    "hurda alanı / imha bilgisi durumla birlikte; 'diğer' imha yöntemi not ister"],
  "source": "K-125",
  "modelPath": "backend/src/models/quality-scrap-records.model.js",
  "ownerModules": ["quality"],
  "migration": "20261222000300-scrap.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.ScrapRecord) return sequelize.models.ScrapRecord;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), id=name=>({...idField(name),allowNull:true}), d=allowNull=>({type:DataTypes.DECIMAL(18,4),allowNull});
 return sequelize.define('ScrapRecord',{...commonAttributes(),
  number:t(false),source:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['nonconformance','stock']]}},nonconformance_id:id('nonconformance_id'),lot_id:id('lot_id'),
  movement_id:id('movement_id'),quantity:d(false),reason_id:id('reason_id'),description:t(true),unit_cost:d(true),currency:{type:DataTypes.TEXT,allowNull:true,validate:{isIn:[['TRY','USD','EUR']]}},
  cost_source:{type:DataTypes.TEXT,allowNull:true,validate:{isIn:[['purchase_price','work_order_material','manual']]}},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'segregated',validate:{isIn:[['segregated','quarantined','destroyed']]}},
  quarantine_location:t(true),quarantined_at:{type:DataTypes.DATE,allowNull:true},quarantined_by:id('quarantined_by'),quarantined_by_staff_id:id('quarantined_by_staff_id'),
  destroyed_on:{type:DataTypes.DATEONLY,allowNull:true},destruction_method:{type:DataTypes.TEXT,allowNull:true,validate:{isIn:[['cut','crushed','painted','other']]}},
  destruction_note:t(true),destroyed_at:{type:DataTypes.DATE,allowNull:true},destroyed_by:id('destroyed_by'),destroyed_by_staff_id:id('destroyed_by_staff_id'),
 },{sequelize,schema:'quality',tableName:'scrap_records',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
