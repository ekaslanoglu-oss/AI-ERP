/** UYGULANDI: sales.order_line_processes Model.init eşdeğeri. Tabloyu yalnız migration 20261109000100-orders oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "order_line_processes",
  "model": "OrderLineProcesses",
  "purpose": "Sipariş kaleminin talaşlı imalat öncesi/sonrası dış prosesleri",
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
      "name": "sort_order",
      "type": "int",
      "nullable": false
    },
    {
      "name": "stage",
      "type": "text",
      "nullable": false
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "standard",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "order_line_id",
      "target": "sales.order_lines",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "process_type_id",
      "target": "external.process_types",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "stage: pre | post",
    "Firma (tedarikçi) seçimi dış proses adımında"
  ],
  "source": "İş akışı belgesi v1.2 adım 02; Adım 09",
  "modelPath": "backend/src/models/sales-order-line-processes.model.js",
  "ownerModules": [
    "sales"
  ],
  "migration": "20261109000100-orders.js"
});
// OrderLineProcess modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.OrderLineProcess) return sequelize.models.OrderLineProcess;
 return sequelize.define('OrderLineProcess',{...commonAttributes(),
  order_line_id:{...idField('order_line_id')},
  process_type_id:{...idField('process_type_id')},
  sort_order:{type:DataTypes.INTEGER,allowNull:false},
  stage:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['pre','post']]}},
  notes:{type:DataTypes.TEXT,allowNull:true},
  // K-070 (migration 20261118000300): uygulanacak standart; iş emrindeki dış proses adımına geçer.
  standard:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'sales',tableName:'order_line_processes',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
