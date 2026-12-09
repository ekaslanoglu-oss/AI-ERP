/** UYGULANDI: stock.wip_issues Model.init eşdeğeri. Tabloyu yalnız migration 20261127000100-semi-finished-stock oluşturur. */
import { DataTypes } from 'sequelize';
// Yarı mamul çıkışı (salt ekleme): raftan üretime verilen adet, tarih, teslim alan (K-088).
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "wip_issues",
  "model": "WipIssue",
  "purpose": "Yarı mamul çıkışı: lot, adet, tarih, teslim alan",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by"],
  "fields": [
    {"name": "wip_lot_id","type": "bigint","nullable": false},
    {"name": "work_order_id","type": "bigint","nullable": false},
    {"name": "quantity","type": "decimal","nullable": false},
    {"name": "issued_on","type": "date","nullable": false},
    {"name": "received_by","type": "text","nullable": true},
    {"name": "received_by_staff_id","type": "bigint","nullable": true},
    {"name": "notes","type": "text","nullable": true}
  ],
  "relations": [
    {"field": "wip_lot_id","target": "stock.wip_lots","onDelete": "RESTRICT"},
    {"field": "work_order_id","target": "production.work_orders","onDelete": "RESTRICT"}
  ],
  "constraints": ["salt ekleme (UPDATE/DELETE tetikleyiciyle reddedilir)"],
  "source": "K-078, K-088 (kullanıcı kararı, 27 Kasım 2026)",
  "modelPath": "backend/src/models/stock-wip-issues.model.js",
  "ownerModules": ["stock"],
  "migration": "20261127000100-semi-finished-stock.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.WipIssue) return sequelize.models.WipIssue;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull});
 return sequelize.define('WipIssue',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:i(true),
  wip_lot_id:i(false),work_order_id:i(false),quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},issued_on:{type:DataTypes.DATEONLY,allowNull:false},received_by:t(true),received_by_staff_id:i(true),notes:t(true),
 },{sequelize,schema:'stock',tableName:'wip_issues',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
