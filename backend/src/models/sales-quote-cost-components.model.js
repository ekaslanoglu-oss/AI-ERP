/** UYGULANDI: sales.quote_cost_components Model.init eşdeğeri. Tabloyu yalnız migration 20261105000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "quote_cost_components",
  "model": "QuoteCostComponents",
  "purpose": "Teklif kalemi fiyat oluşturma satırı (isteğe bağlı)",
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
      "name": "kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "description",
      "type": "text",
      "nullable": true
    },
    {
      "name": "basis",
      "type": "text",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "unit_cost",
      "type": "money",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "quote_line_id",
      "target": "sales.quote_lines",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "kind: setup | machining | material | external_process | tooling | overhead | other (tooling/overhead: migration 20261106000100)",
    "basis: per_piece | per_lot | percent (percent yalnız overhead; quantity = yüzde, unit_cost = 0)",
    "tutar = quantity × unit_cost (saklanmaz, hesaplanır)"
  ],
  "source": "K-031; Adım 08",
  "modelPath": "backend/src/models/sales-quote-cost-components.model.js",
  "ownerModules": [
    "sales"
  ],
  "migration": "20261105000100-quotes.js"
});
// QuoteCostComponent modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.QuoteCostComponent) return sequelize.models.QuoteCostComponent;
 return sequelize.define('QuoteCostComponent',{...commonAttributes(),
  quote_line_id:{...idField('quote_line_id')},
  sort_order:{type:DataTypes.INTEGER,allowNull:false},
  kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['setup','machining','material','external_process','tooling','overhead','other']]}},
  description:{type:DataTypes.TEXT,allowNull:true},
  basis:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['per_piece','per_lot','percent']]}},
  quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  unit_cost:{type:DataTypes.DECIMAL(18,4),allowNull:false},
 },{sequelize,schema:'sales',tableName:'quote_cost_components',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
