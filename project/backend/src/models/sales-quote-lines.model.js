/** UYGULANDI: sales.quote_lines Model.init eşdeğeri. Tabloyu yalnız migration 20261105000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "quote_lines",
  "model": "QuoteLines",
  "purpose": "Teklif kalemi (serbest metin parça; parça revizyonu bağı sonraki adımda)",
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
      "name": "line_no",
      "type": "int",
      "nullable": false
    },
    {
      "name": "part_no",
      "type": "text",
      "nullable": false
    },
    {
      "name": "description",
      "type": "text",
      "nullable": true
    },
    {
      "name": "drawing_revision",
      "type": "text",
      "nullable": true
    },
    {
      "name": "material_grade",
      "type": "text",
      "nullable": true
    },
    {
      "name": "material_size",
      "type": "text",
      "nullable": true
    },
    {
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "unit_price",
      "type": "money",
      "nullable": false
    },
    {
      "name": "price_source",
      "type": "text",
      "nullable": false
    },
    {
      "name": "margin_percent",
      "type": "decimal",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "quote_id",
      "target": "sales.quotes",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (quote_id, line_no) DEFERRABLE",
    "quantity > 0, unit_price >= 0",
    "price_source: manual | calculated",
    "part_revision_id parça adımında eklenir"
  ],
  "source": "K-031; Adım 08; FRM-04",
  "modelPath": "backend/src/models/sales-quote-lines.model.js",
  "ownerModules": [
    "sales"
  ],
  "migration": "20261105000100-quotes.js"
});
// QuoteLine modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.QuoteLine) return sequelize.models.QuoteLine;
 return sequelize.define('QuoteLine',{...commonAttributes(),
  quote_id:{...idField('quote_id')},
  line_no:{type:DataTypes.INTEGER,allowNull:false},
  part_no:{type:DataTypes.TEXT,allowNull:false},
  description:{type:DataTypes.TEXT,allowNull:true},
  drawing_revision:{type:DataTypes.TEXT,allowNull:true},
  // Malzeme cinsi ve ham ölçü (migration 20261208000200, K-102).
  material_grade:{type:DataTypes.TEXT,allowNull:true},
  material_size:{type:DataTypes.TEXT,allowNull:true},
  quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  unit_price:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  price_source:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['manual','calculated']]}},
  margin_percent:{type:DataTypes.DECIMAL(7,2),allowNull:true},
 },{sequelize,schema:'sales',tableName:'quote_lines',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
