/** UYGULANDI: sales.shipments Model.init eşdeğeri. Tabloyu yalnız migration 20261116000400-shipments oluşturur; delivery_address 20261118000100 ekler; denetim adetleri ve UYG 20261221000100 (K-122). */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın uygulanan (dar) hâli: sevk partisi + kalite onayı (COC) + ana yüklenici denetimi + sevk bilgisi.
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "shipments",
  "model": "Shipments",
  "purpose": "Sevk partisi: iş emrinden kısmi adet, kalite onayı ve COC no, ana yüklenici denetimi, sevk bilgisi",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id", "created_at", "created_by", "updated_at", "updated_by", "version"],
  "fields": [
    {"name": "number", "type": "text", "nullable": false},
    {"name": "work_order_id", "type": "bigint", "nullable": false},
    {"name": "order_line_id", "type": "bigint", "nullable": false},
    {"name": "quantity", "type": "decimal", "nullable": false},
    {"name": "status", "type": "text", "nullable": false},
    {"name": "notes", "type": "text", "nullable": true},
    {"name": "delivery_address", "type": "text", "nullable": true},
    {"name": "coc_number", "type": "text", "nullable": true},
    {"name": "quality_approved_at", "type": "timestamptz", "nullable": true},
    {"name": "quality_approved_by", "type": "bigint", "nullable": true},
    {"name": "quality_note", "type": "text", "nullable": true},
    {"name": "inspection_result", "type": "text", "nullable": true},
    {"name": "inspected_on", "type": "date", "nullable": true},
    {"name": "inspector_name", "type": "text", "nullable": true},
    {"name": "inspection_note", "type": "text", "nullable": true},
    {"name": "inspection_recorded_at", "type": "timestamptz", "nullable": true},
    {"name": "inspection_recorded_by", "type": "bigint", "nullable": true},
    {"name": "presented_quantity", "type": "decimal", "nullable": true},
    {"name": "rejected_quantity", "type": "decimal", "nullable": true},
    {"name": "nonconformance_id", "type": "bigint", "nullable": true},
    {"name": "shipped_on", "type": "date", "nullable": true},
    {"name": "waybill_no", "type": "text", "nullable": true},
    {"name": "carrier", "type": "text", "nullable": true},
    {"name": "shipped_at", "type": "timestamptz", "nullable": true},
    {"name": "shipped_by", "type": "bigint", "nullable": true},
    {"name": "cancelled_at", "type": "timestamptz", "nullable": true},
    {"name": "cancelled_by", "type": "bigint", "nullable": true},
    {"name": "cancel_reason", "type": "text", "nullable": true}
  ],
  "relations": [
    {"field": "work_order_id", "target": "production.work_orders", "onDelete": "RESTRICT"},
    {"field": "order_line_id", "target": "sales.order_lines", "onDelete": "RESTRICT"},
    {"field": "nonconformance_id", "target": "quality.nonconformances", "onDelete": "RESTRICT"}
  ],
  "constraints": ["UNIQUE number", "UNIQUE coc_number", "durum ile onay/denetim/sevk/iptal alanları tutarlı (CHECK)", "kabulde sunulan = sevk + reddedilen; red adedi ile UYG birlikte (CHECK)"],
  "source": "Adım 12; K-034, K-035, K-064…K-067; teslimat adresi 20261118000100",
  "modelPath": "backend/src/models/sales-shipments.model.js",
  "ownerModules": ["sales"],
  "migration": "20261116000400-shipments.js"
});
// Shipment modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Shipment) return sequelize.models.Shipment;
 const text=allowNull=>({type:DataTypes.TEXT,allowNull}), id=allowNull=>({type:DataTypes.BIGINT,allowNull}), time={type:DataTypes.DATE,allowNull:true}, day={type:DataTypes.DATEONLY,allowNull:true};
 return sequelize.define('Shipment',{...commonAttributes(),
  number:text(false),work_order_id:id(false),order_line_id:id(false),quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'draft',validate:{isIn:[['draft','approved','accepted','shipped','rejected','cancelled']]}},
  notes:text(true),delivery_address:text(true),coc_number:text(true),quality_approved_at:time,quality_approved_by:id(true),quality_note:text(true),
  inspection_result:text(true),inspected_on:day,inspector_name:text(true),inspection_note:text(true),inspection_recorded_at:time,inspection_recorded_by:id(true),
  presented_quantity:{type:DataTypes.DECIMAL(18,4),allowNull:true},rejected_quantity:{type:DataTypes.DECIMAL(18,4),allowNull:true},nonconformance_id:id(true),
  shipped_on:day,waybill_no:text(true),carrier:text(true),shipped_at:time,shipped_by:id(true),cancelled_at:time,cancelled_by:id(true),cancel_reason:text(true),
 },{sequelize,schema:'sales',tableName:'shipments',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
