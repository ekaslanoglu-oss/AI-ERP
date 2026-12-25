/** UYGULANDI: quality.objectives Model.init eşdeğeri. Tabloyu yalnız migration 20261225000400-quality-objectives.js oluşturur. */
import { DataTypes } from 'sequelize';
import { idField } from './identity-common.js';
// Kalite hedefi (K-133): programın hesapladığı dört ölçü ya da elle sonuç.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "objectives",
  "model": "QualityObjective",
  "purpose": "Kalite hedefi: yıl, ölçü, yön, hedef değer, birim, sorumlu, durum",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id", "created_at", "created_by", "updated_at", "updated_by", "version"],
  "fields": [
    {"name":"number","type":"text","nullable":0},
    {"name":"period_year","type":"smallint","nullable":0},
    {"name":"metric","type":"text","nullable":0},
    {"name":"title","type":"text","nullable":0},
    {"name":"direction","type":"text","nullable":0},
    {"name":"target","type":"numeric(12,2)","nullable":0},
    {"name":"unit","type":"text","nullable":0},
    {"name":"notes","type":"text","nullable":1},
    {"name":"status","type":"text","nullable":0},
    {"name":"ended_at","type":"timestamptz","nullable":1},
    {"name":"ended_by","type":"bigint","nullable":1},
    {"name":"end_note","type":"text","nullable":1}
  ],
  "relations": [{"field":"owner_staff_id","target":"system.staff","nullable":0,"onDelete":"RESTRICT","cardinality":"many-to-one"}],
  "constraints": ["number tekil", "programın hesapladığı ölçüden yılda iptal edilmemiş tek hedef", "bitiş bilgisi durumla birlikte"],
  "source": "K-133",
  "modelPath": "backend/src/models/quality-objectives.model.js",
  "ownerModules": ["quality"],
  "migration": "20261225000400-quality-objectives.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.QualityObjective) return sequelize.models.QualityObjective;
 const id=name=>({...idField(name),allowNull:true});
 return sequelize.define('QualityObjective',{id:{...idField('id'),primaryKey:true,autoIncrement:true},
  created_by:id('created_by'),updated_by:id('updated_by'),version:{type:DataTypes.INTEGER,allowNull:false,defaultValue:0},
  number:{type:DataTypes.TEXT,allowNull:false},period_year:{type:DataTypes.SMALLINT,allowNull:false},
  metric:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['on_time_delivery','defect_rate','return_rate','supplier_score','manual']]}},title:{type:DataTypes.TEXT,allowNull:false},
  direction:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['min','max']]}},target:{type:DataTypes.DECIMAL(12,2),allowNull:false},unit:{type:DataTypes.TEXT,allowNull:false},
  owner_staff_id:idField('owner_staff_id'),notes:{type:DataTypes.TEXT,allowNull:true},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'active',validate:{isIn:[['active','closed','cancelled']]}},
  ended_at:{type:DataTypes.DATE,allowNull:true},ended_by:id('ended_by'),end_note:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'quality',tableName:'objectives',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
