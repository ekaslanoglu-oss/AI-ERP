/** UYGULANDI: purchasing.suppliers Model.init eşdeğeri. Tabloyu yalnız migration 20261124000100-suppliers-external-dispatches oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { commonAttributes } from './identity-common.js';
// Tedarikçi profili: cari tarafa bağlı, üç harfli tekil kod, onay durumu ve geçerlilik, fason işareti.
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "suppliers",
  "model": "Suppliers",
  "purpose": "Tedarikçi profili: cari tarafa bağlı, üç harfli tekil kod, onay durumu ve geçerlilik, fason işareti",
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
      "name": "party_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "code",
      "type": "text",
      "nullable": false
    },
    {
      "name": "active",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "performs_subcontract",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "approval_status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "approval_valid_until",
      "type": "date",
      "nullable": true
    },
    {
      "name": "approval_note",
      "type": "text",
      "nullable": true
    },
    {
      "name": "approval_changed_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "approval_changed_by",
      "type": "bigint",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "party_id",
      "target": "accounting.parties",
      "onDelete": "RESTRICT"
    }
  ],
  "constraints": [
    "UNIQUE party_id",
    "UNIQUE code",
    "code ^[A-Z]{3}$",
    "onay değişikliği kim/ne zaman birlikte (CHECK)"
  ],
  "source": "K-075…K-078; B05; migration 20261124000100-suppliers-external-dispatches",
  "modelPath": "backend/src/models/purchasing-suppliers.model.js",
  "ownerModules": [
    "purchasing"
  ],
  "migration": "20261124000100-suppliers-external-dispatches.js"
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Supplier) return sequelize.models.Supplier;
 return sequelize.define('Supplier',{...commonAttributes(),
  party_id:{type:DataTypes.BIGINT,allowNull:false},code:{type:DataTypes.TEXT,allowNull:false},active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
  performs_subcontract:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},notes:{type:DataTypes.TEXT,allowNull:true},
  approval_status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'not_approved',validate:{isIn:[['approved','conditional','not_approved']]}},
  approval_valid_until:{type:DataTypes.DATEONLY,allowNull:true},approval_note:{type:DataTypes.TEXT,allowNull:true},
  approval_changed_at:{type:DataTypes.DATE,allowNull:true},approval_changed_by:{type:DataTypes.BIGINT,allowNull:true},
 },{sequelize,schema:'purchasing',tableName:'suppliers',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
