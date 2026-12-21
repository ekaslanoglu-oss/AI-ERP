/** UYGULANDI: sales.shipment_measurements Model.init eşdeğeri. Tabloyu yalnız migration 20261221000100-customer-inspection.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Müşteri / denetçi muayenesi (K-122): sevkiyat denetiminde örnek parça başına balon ölçüsü. Denetim kaydıyla birlikte bir kez yazılır (salt ekleme).
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "shipment_measurements",
  "model": "ShipmentMeasurement",
  "purpose": "Sevkiyat denetiminde örnek parça başına balon ölçüsü (değer ya da var/yok), sonuç",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name":"shipment_id","type":"bigint","nullable":false},{"name":"characteristic_id","type":"bigint","nullable":false},
    {"name":"piece_no","type":"integer","nullable":false},{"name":"value","type":"decimal","nullable":true},{"name":"attribute_ok","type":"boolean","nullable":true},
    {"name":"result","type":"text","nullable":false}
  ],
  "relations": [
    {"field":"shipment_id","target":"sales.shipments","onDelete":"RESTRICT"},
    {"field":"characteristic_id","target":"production.work_order_characteristics","onDelete":"RESTRICT"}
  ],
  "constraints": ["değer ya da var/yok (yalnız biri)","sevkiyat + ölçü + parça no tekil"],
  "source": "K-122",
  "modelPath": "backend/src/models/sales-shipment-measurements.model.js",
  "ownerModules": ["sales"],
  "migration": "20261221000100-customer-inspection.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.ShipmentMeasurement) return sequelize.models.ShipmentMeasurement;
 const id=allowNull=>({type:DataTypes.BIGINT,allowNull});
 return sequelize.define('ShipmentMeasurement',{...commonAttributes(),
  shipment_id:id(false),characteristic_id:id(false),piece_no:{type:DataTypes.INTEGER,allowNull:false},value:{type:DataTypes.DECIMAL(14,4),allowNull:true},
  attribute_ok:{type:DataTypes.BOOLEAN,allowNull:true},result:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['pass','fail']]}},
 },{sequelize,schema:'sales',tableName:'shipment_measurements',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
