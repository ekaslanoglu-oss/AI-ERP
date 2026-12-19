/** UYGULANDI: quality.quality_holds Model.init eşdeğeri. Tabloyu yalnız migration 20261219000400-quality-holds.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Kalite blokajı (K-121): depodaki malzeme lotu / yarı mamul lotu / sevk edilecek parçalar; etkin → serbest / red.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "quality_holds",
  "model": "QualityHold",
  "purpose": "Kalite blokajı: lot, yarı mamul veya sevk edilecek parça; serbest / red kararı",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name":"number","type":"text","nullable":false},{"name":"target_type","type":"text","nullable":false},{"name":"lot_id","type":"bigint","nullable":true},
    {"name":"wip_lot_id","type":"bigint","nullable":true},{"name":"work_order_id","type":"bigint","nullable":true},{"name":"quantity","type":"decimal","nullable":true},
    {"name":"reason","type":"text","nullable":false},{"name":"status","type":"text","nullable":false},{"name":"decided_at","type":"timestamptz","nullable":true},
    {"name":"decided_by","type":"bigint","nullable":true},{"name":"decision_note","type":"text","nullable":true},{"name":"rejected_quantity","type":"decimal","nullable":true},
    {"name":"nonconformance_id","type":"bigint","nullable":true}
  ],
  "relations": ["stock.lots","stock.wip_lots","production.work_orders","quality.nonconformances"],
  "constraints": ["hedef türüne göre tek bağlantı","hedef başına tek etkin blokaj","red: yarı mamul / sevkte adet + UYG"],
  "source": "K-121",
  "modelPath": "backend/src/models/quality-quality-holds.model.js",
  "ownerModules": ["quality"],
  "migration": "20261219000400-quality-holds.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.QualityHold) return sequelize.models.QualityHold;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), d=allowNull=>({type:DataTypes.DECIMAL(18,4),allowNull});
 return sequelize.define('QualityHold',{...commonAttributes(),
  number:t(false),target_type:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['stock_lot','wip_lot','shipping']]}},lot_id:i(true),wip_lot_id:i(true),work_order_id:i(true),
  quantity:d(true),reason:t(false),status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'active',validate:{isIn:[['active','released','rejected']]}},
  decided_at:{type:DataTypes.DATE,allowNull:true},decided_by:i(true),decision_note:t(true),rejected_quantity:d(true),nonconformance_id:i(true),
 },{sequelize,schema:'quality',tableName:'quality_holds',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
