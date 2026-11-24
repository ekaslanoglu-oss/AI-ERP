/** UYGULANDI: external.receipts Model.init eşdeğeri. Tabloyu yalnız migration 20261124000100-suppliers-external-dispatches oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { commonAttributes } from './identity-common.js';
// Dış proses dönüşü = GKK kaydı (GKK-YYYY-NNNN): gelen adet, irsaliye ve sertifika, GKK kararı (kabul/ret), ret UYG'si.
export const modelPlan = Object.freeze({
  "schema": "external",
  "table": "receipts",
  "model": "Receipts",
  "purpose": "Dış proses dönüşü = GKK kaydı (GKK-YYYY-NNNN): gelen adet, irsaliye ve sertifika, GKK kararı (kabul/ret), ret UYG'si",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by",
    "updated_at",
    "updated_by",
    "version"
  ],
  "fields": [
    {
      "name": "number",
      "type": "text",
      "nullable": false
    },
    {
      "name": "dispatch_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "received_on",
      "type": "date",
      "nullable": false
    },
    {
      "name": "waybill_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "certificate_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "accepted_quantity",
      "type": "decimal",
      "nullable": true
    },
    {
      "name": "rejected_quantity",
      "type": "decimal",
      "nullable": true
    },
    {
      "name": "decision_note",
      "type": "text",
      "nullable": true
    },
    {
      "name": "decided_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "decided_by",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "decided_by_staff_id",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "nonconformance_id",
      "type": "bigint",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "dispatch_id",
      "target": "external.dispatches",
      "onDelete": "RESTRICT"
    },
    {
      "field": "decided_by_staff_id",
      "target": "system.staff",
      "onDelete": "RESTRICT"
    },
    {
      "field": "nonconformance_id",
      "target": "quality.nonconformances",
      "onDelete": "RESTRICT"
    }
  ],
  "constraints": [
    "UNIQUE number",
    "karar alanları birlikte; kabul + ret = adet",
    "ret > 0 ⇔ UYG bağlı (CHECK)"
  ],
  "source": "K-075…K-078; B05; migration 20261124000100-suppliers-external-dispatches",
  "modelPath": "backend/src/models/external-receipts.model.js",
  "ownerModules": [
    "external"
  ],
  "migration": "20261124000100-suppliers-external-dispatches.js"
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Receipt) return sequelize.models.Receipt;
 const text=allowNull=>({type:DataTypes.TEXT,allowNull}), id=allowNull=>({type:DataTypes.BIGINT,allowNull}), decimal=allowNull=>({type:DataTypes.DECIMAL(18,4),allowNull});
 return sequelize.define('Receipt',{...commonAttributes(),
  number:text(false),dispatch_id:id(false),quantity:decimal(false),received_on:{type:DataTypes.DATEONLY,allowNull:false},waybill_no:text(true),certificate_no:text(true),notes:text(true),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'pending',validate:{isIn:[['pending','decided']]}},accepted_quantity:decimal(true),rejected_quantity:decimal(true),
  decision_note:text(true),decided_at:{type:DataTypes.DATE,allowNull:true},decided_by:id(true),decided_by_staff_id:id(true),nonconformance_id:id(true),
 },{sequelize,schema:'external',tableName:'receipts',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
