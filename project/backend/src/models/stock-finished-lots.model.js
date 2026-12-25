/** UYGULANDI: stock.finished_lots Model.init eşdeğeri. Tabloyu yalnız migration 20261225000300-finished-goods.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes,idField } from './identity-common.js';
export const modelPlan = Object.freeze({
 "schema": "stock",
 "table": "finished_lots",
 "model": "FinishedLot",
 "purpose": "Bitmiş ürün deposu girişi: iş emrinden artan sağlam parça",
 "phase": "V1",
 "status": "MODEL_VE_MIGRATION_UYGULANDI",
 "immutable": false,
 "primaryKey": "id BIGINT identity",
 "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
 "fields": [
  {"name": "number","type": "text","nullable": false},
  {"name": "work_order_id","type": "bigint","nullable": false},
  {"name": "part_revision_id","type": "bigint","nullable": false},
  {"name": "quantity","type": "numeric(18,4)","nullable": false},
  {"name": "issued_quantity","type": "numeric(18,4)","nullable": false},
  {"name": "rejected_quantity","type": "numeric(18,4)","nullable": false},
  {"name": "location_id","type": "bigint","nullable": false},
  {"name": "stored_on","type": "date","nullable": false},
  {"name": "notes","type": "text","nullable": true},
  {"name": "cancelled_at","type": "timestamptz","nullable": true},
  {"name": "cancelled_by","type": "bigint","nullable": true},
  {"name": "cancel_reason","type": "text","nullable": true}
 ],
 "relations": [
  {"field": "work_order_id","target": "production.work_orders","onDelete": "RESTRICT"},
  {"field": "part_revision_id","target": "production.part_revisions","onDelete": "RESTRICT"},
  {"field": "location_id","target": "stock.locations","onDelete": "RESTRICT"}
 ],
 "constraints": ["verilen + hatalı adet girişi aşamaz","yalnız hiç çekilmemiş kayıt geri alınır"],
 "source": "K-132",
 "modelPath": "backend/src/models/stock-finished-lots.model.js",
 "ownerModules": ["stock"],
 "migration": "20261225000300-finished-goods.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.FinishedLot) return sequelize.models.FinishedLot;
 const id=(name,allowNull=false)=>({...idField(name),allowNull}), q=(allowNull=false)=>({type:DataTypes.DECIMAL(18,4),allowNull}), t=(allowNull=true)=>({type:DataTypes.TEXT,allowNull}), at={type:DataTypes.DATE,allowNull:true};
 return sequelize.define('FinishedLot',{...commonAttributes(),
  number:t(false),work_order_id:id('work_order_id'),part_revision_id:id('part_revision_id'),quantity:q(),issued_quantity:{...q(),defaultValue:'0'},rejected_quantity:{...q(),defaultValue:'0'},
  location_id:id('location_id'),stored_on:{type:DataTypes.DATEONLY,allowNull:false},notes:t(),cancelled_at:at,cancelled_by:id('cancelled_by',true),cancel_reason:t(),
 },{sequelize,schema:'stock',tableName:'finished_lots',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
