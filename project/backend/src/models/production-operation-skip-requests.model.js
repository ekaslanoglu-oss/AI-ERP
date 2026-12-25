/** UYGULANDI: production.operation_skip_requests Model.init eşdeğeri. Tabloyu yalnız migration 20261225000600-operation-skips.js oluşturur. */
import { DataTypes } from 'sequelize';
import { idField, commonAttributes } from './identity-common.js';
export const modelPlan = Object.freeze({
 "schema": "production",
 "table": "operation_skip_requests",
 "model": "OperationSkipRequest",
 "purpose": "Adım atlama isteği ve proje yöneticisi kararı",
 "phase": "V1",
 "status": "MODEL_VE_MIGRATION_UYGULANDI",
 "immutable": false,
 "primaryKey": "id BIGINT identity",
 "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
 "fields": [
  {"name": "work_order_id","type": "bigint","nullable": false},
  {"name": "operation_id","type": "bigint","nullable": true},
  {"name": "step_no","type": "int","nullable": false},
  {"name": "step_name","type": "text","nullable": false},
  {"name": "reason","type": "text","nullable": false},
  {"name": "requested_by_staff_id","type": "bigint","nullable": false},
  {"name": "status","type": "text","nullable": false},
  {"name": "decided_at","type": "timestamptz","nullable": true},
  {"name": "decided_by","type": "bigint","nullable": true},
  {"name": "withdrawn_by_staff_id","type": "bigint","nullable": true},
  {"name": "decision_note","type": "text","nullable": true}
 ],
 "relations": [
  {"field": "work_order_id","target": "production.work_orders","onDelete": "RESTRICT"},
  {"field": "operation_id","target": "production.work_order_operations","onDelete": "SET NULL"},
  {"field": "requested_by_staff_id","target": "system.staff","onDelete": "RESTRICT"},
  {"field": "decided_by","target": "system.users","onDelete": "RESTRICT"},
  {"field": "withdrawn_by_staff_id","target": "system.staff","onDelete": "RESTRICT"}
 ],
 "constraints": ["adım başına tek bekleyen istek","ret notu zorunlu"],
 "source": "K-136",
 "modelPath": "backend/src/models/production-operation-skip-requests.model.js",
 "ownerModules": ["production"],
 "migration": "20261225000600-operation-skips.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.OperationSkipRequest) return sequelize.models.OperationSkipRequest;
 return sequelize.define('OperationSkipRequest',{...commonAttributes(),work_order_id:{...idField('work_order_id'),allowNull:false},operation_id:{...idField('operation_id'),allowNull:true},
  step_no:{type:DataTypes.INTEGER,allowNull:false},step_name:{type:DataTypes.TEXT,allowNull:false},reason:{type:DataTypes.TEXT,allowNull:false},
  requested_by_staff_id:{...idField('requested_by_staff_id'),allowNull:false},status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'pending'},
  decided_at:{type:DataTypes.DATE,allowNull:true},decided_by:{...idField('decided_by'),allowNull:true},withdrawn_by_staff_id:{...idField('withdrawn_by_staff_id'),allowNull:true},
  decision_note:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'production',tableName:'operation_skip_requests',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
