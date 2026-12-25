/** UYGULANDI: stock.finished_requests Model.init eşdeğeri. Tabloyu yalnız migration 20261225000300-finished-goods.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes,idField } from './identity-common.js';
export const modelPlan = Object.freeze({
 "schema": "stock",
 "table": "finished_requests",
 "model": "FinishedRequest",
 "purpose": "Bitmiş ürünü iş emrine çekme isteği ve kalite kararı",
 "phase": "V1",
 "status": "MODEL_VE_MIGRATION_UYGULANDI",
 "immutable": false,
 "primaryKey": "id BIGINT identity",
 "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
 "fields": [
  {"name": "lot_id","type": "bigint","nullable": false},
  {"name": "work_order_id","type": "bigint","nullable": false},
  {"name": "quantity","type": "numeric(18,4)","nullable": false},
  {"name": "notes","type": "text","nullable": true},
  {"name": "status","type": "text","nullable": false},
  {"name": "decided_at","type": "timestamptz","nullable": true},
  {"name": "decided_by","type": "bigint","nullable": true},
  {"name": "decision_note","type": "text","nullable": true},
  {"name": "defective_quantity","type": "numeric(18,4)","nullable": true},
  {"name": "nonconformance_id","type": "bigint","nullable": true}
 ],
 "relations": [
  {"field": "lot_id","target": "stock.finished_lots","onDelete": "RESTRICT"},
  {"field": "work_order_id","target": "production.work_orders","onDelete": "RESTRICT"},
  {"field": "nonconformance_id","target": "quality.nonconformances","onDelete": "RESTRICT"}
 ],
 "constraints": ["ret gerekçeli","hatalı adet yalnız rette ve UYG ile"],
 "source": "K-132",
 "modelPath": "backend/src/models/stock-finished-requests.model.js",
 "ownerModules": ["stock"],
 "migration": "20261225000300-finished-goods.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.FinishedRequest) return sequelize.models.FinishedRequest;
 const id=(name,allowNull=false)=>({...idField(name),allowNull}), q=(allowNull=false)=>({type:DataTypes.DECIMAL(18,4),allowNull}), t=(allowNull=true)=>({type:DataTypes.TEXT,allowNull}), at={type:DataTypes.DATE,allowNull:true};
 return sequelize.define('FinishedRequest',{...commonAttributes(),
  lot_id:id('lot_id'),work_order_id:id('work_order_id'),quantity:q(),notes:t(),status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'pending',validate:{isIn:[['pending','approved','rejected','cancelled']]}},
  decided_at:at,decided_by:id('decided_by',true),decision_note:t(),defective_quantity:q(true),nonconformance_id:id('nonconformance_id',true),
 },{sequelize,schema:'stock',tableName:'finished_requests',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
