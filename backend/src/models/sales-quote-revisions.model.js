/** UYGULANDI: sales.quote_revisions Model.init eşdeğeri. Tabloyu yalnız migration 20261105000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Salt-ekleme kancaları.
import { appendOnlyHooks } from './append-only.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "quote_revisions",
  "model": "QuoteRevisions",
  "purpose": "Müşteriye gönderilen teklif sürümünün değiştirilemez kopyası",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by"
  ],
  "fields": [
    {
      "name": "revision",
      "type": "int",
      "nullable": false
    },
    {
      "name": "sent_at",
      "type": "timestamptz",
      "nullable": false
    },
    {
      "name": "currency",
      "type": "text",
      "nullable": false
    },
    {
      "name": "subtotal",
      "type": "money",
      "nullable": false
    },
    {
      "name": "vat_amount",
      "type": "money",
      "nullable": false
    },
    {
      "name": "total",
      "type": "money",
      "nullable": false
    },
    {
      "name": "snapshot",
      "type": "json",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "quote_id",
      "target": "sales.quotes",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "sent_by",
      "target": "system.users",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (quote_id, revision)",
    "salt-ekleme: UPDATE/DELETE/TRUNCATE trigger ile reddedilir"
  ],
  "source": "K-031; Adım 08; AS9100 kayıt",
  "modelPath": "backend/src/models/sales-quote-revisions.model.js",
  "ownerModules": [
    "sales"
  ],
  "migration": "20261105000100-quotes.js"
});
// QuoteRevision modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.QuoteRevision) return sequelize.models.QuoteRevision;
 return sequelize.define('QuoteRevision',{
  id:{...idField('id'),primaryKey:true,autoIncrement:true},
  created_by:{...idField('created_by'),allowNull:true},
  quote_id:{...idField('quote_id')},
  revision:{type:DataTypes.INTEGER,allowNull:false},
  sent_at:{type:DataTypes.DATE,allowNull:false,defaultValue:DataTypes.NOW},
  sent_by:{...idField('sent_by')},
  currency:{type:DataTypes.TEXT,allowNull:false},
  subtotal:{type:DataTypes.DECIMAL(18,2),allowNull:false},
  vat_amount:{type:DataTypes.DECIMAL(18,2),allowNull:false},
  total:{type:DataTypes.DECIMAL(18,2),allowNull:false},
  snapshot:{type:DataTypes.JSONB,allowNull:false},
 },{sequelize,schema:'sales',tableName:'quote_revisions',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false,
  hooks:appendOnlyHooks('sales.quote_revisions')});
}
