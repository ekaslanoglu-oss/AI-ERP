/** UYGULANDI: purchasing.supplier_process_types Model.init eşdeğeri. Tabloyu yalnız migration 20261124000100-suppliers-external-dispatches oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Tedarikçinin yapabildiği dış proses türleri.
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "supplier_process_types",
  "model": "SupplierProcessTypes",
  "purpose": "Tedarikçinin yapabildiği dış proses türleri",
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
      "name": "supplier_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "process_type_id",
      "type": "bigint",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "supplier_id",
      "target": "purchasing.suppliers",
      "onDelete": "CASCADE"
    },
    {
      "field": "process_type_id",
      "target": "external.process_types",
      "onDelete": "RESTRICT"
    }
  ],
  "constraints": [
    "UNIQUE (supplier_id, process_type_id)",
    "yalnız created_at/created_by (updated/version yok)"
  ],
  "source": "K-075…K-078; B05; migration 20261124000100-suppliers-external-dispatches",
  "modelPath": "backend/src/models/purchasing-supplier-process-types.model.js",
  "ownerModules": [
    "purchasing"
  ],
  "migration": "20261124000100-suppliers-external-dispatches.js"
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.SupplierProcessType) return sequelize.models.SupplierProcessType;
 return sequelize.define('SupplierProcessType',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:{type:DataTypes.BIGINT,allowNull:true},
  supplier_id:{type:DataTypes.BIGINT,allowNull:false},process_type_id:{type:DataTypes.BIGINT,allowNull:false},
 },{sequelize,schema:'purchasing',tableName:'supplier_process_types',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
