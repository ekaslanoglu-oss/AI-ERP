/** UYGULANDI: stock.wip_lots Model.init eşdeğeri. Tabloyu yalnız migration 20261127000100-semi-finished-stock oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Yarı mamul lotu: dış proses / fason dönüşünde GKK'nın kabul ettiği adet; rafa alınır, parça parça üretime verilir (K-078, K-088).
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "wip_lots",
  "model": "WipLot",
  "purpose": "Yarı mamul lotu: GKK kabul adedi, raf, depo giriş tarihi, üretime verilen adet",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "receipt_id","type": "bigint","nullable": false},
    {"name": "work_order_id","type": "bigint","nullable": false},
    {"name": "operation_id","type": "bigint","nullable": false},
    {"name": "quantity","type": "decimal","nullable": false},
    {"name": "issued_quantity","type": "decimal","nullable": false},
    {"name": "rejected_quantity","type": "decimal","nullable": false},
    {"name": "location_id","type": "bigint","nullable": true},
    {"name": "stored_on","type": "date","nullable": true},
    {"name": "notes","type": "text","nullable": true},
    {"name": "legacy","type": "boolean","nullable": false}
  ],
  "relations": [
    {"field": "receipt_id","target": "external.receipts","onDelete": "RESTRICT"},
    {"field": "work_order_id","target": "production.work_orders","onDelete": "RESTRICT"},
    {"field": "operation_id","target": "production.work_order_operations","onDelete": "RESTRICT"},
    {"field": "location_id","target": "stock.locations","onDelete": "RESTRICT"}
  ],
  "constraints": [
    "GKK kaydı başına tek lot (UNIQUE receipt_id)",
    "verilen adet lot adedini aşamaz; eski olmayan kayıtta raf ve tarih zorunlu (CHECK)"
  ],
  "source": "K-078, K-088 (kullanıcı kararı, 27 Kasım 2026)",
  "modelPath": "backend/src/models/stock-wip-lots.model.js",
  "ownerModules": ["stock"],
  "migration": "20261127000100-semi-finished-stock.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.WipLot) return sequelize.models.WipLot;
 const i=allowNull=>({type:DataTypes.BIGINT,allowNull}), d=allowNull=>({type:DataTypes.DECIMAL(18,4),allowNull});
 return sequelize.define('WipLot',{...commonAttributes(),
  receipt_id:i(false),work_order_id:i(false),operation_id:i(false),quantity:d(false),issued_quantity:{...d(false),defaultValue:'0'},rejected_quantity:{...d(false),defaultValue:'0'},location_id:i(true),
  stored_on:{type:DataTypes.DATEONLY,allowNull:true},notes:{type:DataTypes.TEXT,allowNull:true},legacy:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
 },{sequelize,schema:'stock',tableName:'wip_lots',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
