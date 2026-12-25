/** UYGULANDI: quality.objective_checks Model.init eşdeğeri. Tabloyu yalnız migration 20261225000400-quality-objectives.js oluşturur. */
import { DataTypes } from 'sequelize';
import { idField } from './identity-common.js';
// Hedef sonucu (K-133): değiştirilemez, silinemez (DB tetikleyicisi).
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "objective_checks",
  "model": "QualityObjectiveCheck",
  "purpose": "Hedef sonucu: kaynak, sevkiyat, pay / payda, sonuç, o günkü hedef, tuttu / tutmadı",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id", "created_at", "created_by"],
  "fields": [
    {"name":"source","type":"text","nullable":0},
    {"name":"measured_on","type":"date","nullable":0},
    {"name":"numerator","type":"numeric(18,4)","nullable":1},
    {"name":"denominator","type":"numeric(18,4)","nullable":1},
    {"name":"value","type":"numeric(12,2)","nullable":1},
    {"name":"direction","type":"text","nullable":0},
    {"name":"target","type":"numeric(12,2)","nullable":0},
    {"name":"met","type":"boolean","nullable":1},
    {"name":"note","type":"text","nullable":1}
  ],
  "relations": [{"field":"objective_id","target":"quality.objectives","nullable":0,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"shipment_id","target":"sales.shipments","nullable":1,"onDelete":"RESTRICT","cardinality":"many-to-one"}],
  "constraints": ["sevkiyat yalnız kaynak sevkiyatsa", "met değeri sonuç, yön ve hedeften; veri yoksa boş", "UPDATE / DELETE tetikleyiciyle engelli"],
  "source": "K-133",
  "modelPath": "backend/src/models/quality-objective-checks.model.js",
  "ownerModules": ["quality"],
  "migration": "20261225000400-quality-objectives.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.QualityObjectiveCheck) return sequelize.models.QualityObjectiveCheck;
 const id=name=>({...idField(name),allowNull:true});
 return sequelize.define('QualityObjectiveCheck',{id:{...idField('id'),primaryKey:true,autoIncrement:true},
  created_by:id('created_by'),objective_id:idField('objective_id'),source:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['shipment','target','request','entry']]}},
  shipment_id:id('shipment_id'),measured_on:{type:DataTypes.DATEONLY,allowNull:false},numerator:{type:DataTypes.DECIMAL(18,4),allowNull:true},
  denominator:{type:DataTypes.DECIMAL(18,4),allowNull:true},value:{type:DataTypes.DECIMAL(12,2),allowNull:true},direction:{type:DataTypes.TEXT,allowNull:false},
  target:{type:DataTypes.DECIMAL(12,2),allowNull:false},met:{type:DataTypes.BOOLEAN,allowNull:true},note:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'quality',tableName:'objective_checks',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
