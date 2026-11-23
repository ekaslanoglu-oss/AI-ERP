/** UYGULANDI: sales.quotes Model.init eşdeğeri. Tabloyu yalnız migration 20261105000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "quotes",
  "model": "Quotes",
  "purpose": "Revizyonlu müşteri teklifi (revizyon aynı kayıt üzerinde)",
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
      "name": "year",
      "type": "int",
      "nullable": false
    },
    {
      "name": "sequence",
      "type": "int",
      "nullable": false
    },
    {
      "name": "revision",
      "type": "int",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "currency",
      "type": "text",
      "nullable": false
    },
    {
      "name": "vat_rate",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "validity_days",
      "type": "int",
      "nullable": false
    },
    {
      "name": "quote_date",
      "type": "date",
      "nullable": true
    },
    {
      "name": "valid_until",
      "type": "date",
      "nullable": true
    },
    {
      "name": "lead_time_value",
      "type": "int",
      "nullable": true
    },
    {
      "name": "lead_time_unit",
      "type": "text",
      "nullable": true
    },
    {
      "name": "delivery_place",
      "type": "text",
      "nullable": true
    },
    {
      "name": "freight_by",
      "type": "text",
      "nullable": true
    },
    {
      "name": "payment_terms",
      "type": "text",
      "nullable": true
    },
    {
      "name": "customer_rfq_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "contact_name",
      "type": "text",
      "nullable": true
    },
    {
      "name": "contact_email",
      "type": "text",
      "nullable": true
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "decided_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "decision_reference",
      "type": "text",
      "nullable": true
    },
    {
      "name": "decision_reason",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "customer_id",
      "target": "sales.customers",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "prepared_by",
      "target": "system.users",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "decided_by",
      "target": "system.users",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (number): müşteri kodu + '-' + müşteri başına sıra, ABC-001 (K-074); eski ABC20260001 biçimi geçerli",
    "status: draft | sent | accepted | rejected | cancelled",
    "gönderilmiş durumlarda quote_date ve valid_until dolu"
  ],
  "source": "K-031; Adım 08; FRM-04",
  "modelPath": "backend/src/models/sales-quotes.model.js",
  "ownerModules": [
    "sales"
  ],
  "migration": "20261105000100-quotes.js"
});
// Quote modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.Quote) return sequelize.models.Quote;
 return sequelize.define('Quote',{...commonAttributes(),
  customer_id:{...idField('customer_id')},
  number:{type:DataTypes.TEXT,allowNull:false,unique:true},
  year:{type:DataTypes.INTEGER,allowNull:false},
  sequence:{type:DataTypes.INTEGER,allowNull:false},
  revision:{type:DataTypes.INTEGER,allowNull:false,defaultValue:0},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'draft',validate:{isIn:[['draft','sent','accepted','rejected','cancelled']]}},
  currency:{type:DataTypes.TEXT,allowNull:false},
  // NUMERIC değerler string olarak korunur.
  vat_rate:{type:DataTypes.DECIMAL(5,2),allowNull:false},
  validity_days:{type:DataTypes.INTEGER,allowNull:false},
  quote_date:{type:DataTypes.DATEONLY,allowNull:true},
  valid_until:{type:DataTypes.DATEONLY,allowNull:true},
  lead_time_value:{type:DataTypes.INTEGER,allowNull:true},
  lead_time_unit:{type:DataTypes.TEXT,allowNull:true},
  delivery_place:{type:DataTypes.TEXT,allowNull:true},
  freight_by:{type:DataTypes.TEXT,allowNull:true},
  payment_terms:{type:DataTypes.TEXT,allowNull:true},
  customer_rfq_no:{type:DataTypes.TEXT,allowNull:true},
  contact_name:{type:DataTypes.TEXT,allowNull:true},
  contact_email:{type:DataTypes.TEXT,allowNull:true},
  notes:{type:DataTypes.TEXT,allowNull:true},
  prepared_by:{...idField('prepared_by')},
  decided_at:{type:DataTypes.DATE,allowNull:true},
  decided_by:{...idField('decided_by'),allowNull:true},
  decision_reference:{type:DataTypes.TEXT,allowNull:true},
  decision_reason:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'sales',tableName:'quotes',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
