/** UYGULANDI: system.operator_skills Model.init eşdeğeri. Tabloyu yalnız migration 20261218000600-skills-reasons.js oluşturur. */
import { DataTypes } from 'sequelize';
import { idField, commonAttributes } from './identity-common.js';
// Personel × tezgâh grubu yetkinliği (K-117).
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "operator_skills",
  "model": "OperatorSkills",
  "purpose": "Personel × tezgâh grubu yetkinliği: seviye (eğitimde / yetkin / eğitmen), geçerlilik; atölyede uyarı (K-117)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [{"name":"level","type":"text","nullable":false},{"name":"valid_until","type":"date","nullable":true},{"name":"notes","type":"text","nullable":true},{"name":"revoked_at","type":"timestamptz","nullable":true},{"name":"revoked_by","type":"bigint","nullable":true},{"name":"revoke_reason","type":"text","nullable":true}],
  "relations": [{"field":"staff_id","target":"system.staff","nullable":false,"onDelete":"RESTRICT","cardinality":"many-to-one"},{"field":"machine_group_id","target":"system.machine_groups","nullable":false,"onDelete":"RESTRICT","cardinality":"many-to-one"}],
  "constraints": ["UNIQUE (staff_id, machine_group_id) WHERE revoked_at IS NULL","level IN ('training','qualified','trainer')"],
  "source": "K-117",
  "modelPath": "backend/src/models/system-operator-skills.model.js",
  "ownerModules": ["users"],
  "migration": "20261218000600-skills-reasons.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.OperatorSkill) return sequelize.models.OperatorSkill;
 return sequelize.define('OperatorSkill',{...commonAttributes(),
  staff_id:{...idField('staff_id')},
  machine_group_id:{...idField('machine_group_id')},
  level:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['training','qualified','trainer']]}},
  valid_until:{type:DataTypes.DATEONLY,allowNull:true},
  notes:{type:DataTypes.TEXT,allowNull:true},
  revoked_at:{type:DataTypes.DATE,allowNull:true},
  revoked_by:{type:DataTypes.BIGINT,allowNull:true},
  revoke_reason:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'system',tableName:'operator_skills',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
