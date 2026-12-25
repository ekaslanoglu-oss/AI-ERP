/** UYGULANDI: quality.objective_misses Model.init eşdeğeri. Tabloyu yalnız migration 20261225000400-quality-objectives.js oluşturur. */
import { DataTypes } from 'sequelize';
import { idField } from './identity-common.js';
// Tutmayan hedef (K-133): neden + yapılacak zorunlu. DÖF bağlantısı quality.corrective_actions.objective_miss_id'dedir.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "objective_misses",
  "model": "QualityObjectiveMiss",
  "purpose": "Hedefin tutmadığı süre: ilk tutmayan ve yeniden tutan sonuç, neden, yapılacaklar",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id", "created_at", "updated_at"],
  "fields": [
    {"name":"cause","type":"text","nullable":1},
    {"name":"plan","type":"text","nullable":1},
    {"name":"explained_at","type":"timestamptz","nullable":1},
    {"name":"explained_by","type":"bigint","nullable":1}
  ],
  "relations": [{"field":"objective_id","target":"quality.objectives","nullable":0,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"first_check_id","target":"quality.objective_checks","nullable":0,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"recovered_check_id","target":"quality.objective_checks","nullable":1,"onDelete":"RESTRICT","cardinality":"many-to-one"}],
  "constraints": ["hedef başına süren tek kayıt", "neden, yapılacak, yazan ve zaman birlikte"],
  "source": "K-133",
  "modelPath": "backend/src/models/quality-objective-misses.model.js",
  "ownerModules": ["quality"],
  "migration": "20261225000400-quality-objectives.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.QualityObjectiveMiss) return sequelize.models.QualityObjectiveMiss;
 const id=name=>({...idField(name),allowNull:true});
 return sequelize.define('QualityObjectiveMiss',{id:{...idField('id'),primaryKey:true,autoIncrement:true},
  objective_id:idField('objective_id'),first_check_id:idField('first_check_id'),recovered_check_id:id('recovered_check_id'),cause:{type:DataTypes.TEXT,allowNull:true},
  plan:{type:DataTypes.TEXT,allowNull:true},explained_at:{type:DataTypes.DATE,allowNull:true},explained_by:id('explained_by'),
 },{sequelize,schema:'quality',tableName:'objective_misses',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
