/** UYGULANDI: quality.documents Model.init eşdeğeri. Tabloyu yalnız migration 20261225000100-documents.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes,idField } from './identity-common.js';
export const modelPlan = Object.freeze({
 "schema": "quality",
 "table": "documents",
 "model": "Document",
 "purpose": "Kontrollü doküman kartı; müşteri ve parça revizyonu bağı, gözden geçirme aralığı",
 "phase": "V1",
 "status": "MODEL_VE_MIGRATION_UYGULANDI",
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
   "name": "code",
   "type": "text",
   "nullable": false
  },
  {
   "name": "title",
   "type": "text",
   "nullable": false
  },
  {
   "name": "category",
   "type": "text",
   "nullable": false
  },
  {
   "name": "issuer",
   "type": "text",
   "nullable": true
  },
  {
   "name": "customer_id",
   "type": "bigint",
   "nullable": true
  },
  {
   "name": "part_revision_id",
   "type": "bigint",
   "nullable": true
  },
  {
   "name": "notes",
   "type": "text",
   "nullable": true
  },
  {
   "name": "review_months",
   "type": "integer",
   "nullable": true
  },
  {
   "name": "last_reviewed_on",
   "type": "date",
   "nullable": true
  },
  {
   "name": "last_reviewed_by",
   "type": "bigint",
   "nullable": true
  },
  {
   "name": "status",
   "type": "text",
   "nullable": false
  },
  {
   "name": "obsoleted_at",
   "type": "timestamptz",
   "nullable": true
  },
  {
   "name": "obsoleted_by",
   "type": "bigint",
   "nullable": true
  },
  {
   "name": "obsolete_reason",
   "type": "text",
   "nullable": true
  }
 ],
 "relations": [
  {
   "field": "customer_id",
   "target": "sales.customers",
   "onDelete": "RESTRICT"
  },
  {
   "field": "part_revision_id",
   "target": "production.part_revisions",
   "onDelete": "RESTRICT"
  }
 ],
 "constraints": [
  "lower(code) tekil",
  "parça varsa müşteri zorunlu"
 ],
 "source": "K-130",
 "modelPath": "backend/src/models/quality-documents.model.js",
 "ownerModules": [
  "quality"
 ],
 "migration": "20261225000100-documents.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.Document) return sequelize.models.Document;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), id=(name,allowNull=true)=>({...idField(name),allowNull}), at={type:DataTypes.DATE,allowNull:true};
 return sequelize.define('Document',{...commonAttributes(),
  code:t(false),title:t(false),category:t(false),issuer:t(true),customer_id:id('customer_id'),part_revision_id:id('part_revision_id'),notes:t(true),
  review_months:{type:DataTypes.INTEGER,allowNull:true},last_reviewed_on:{type:DataTypes.DATEONLY,allowNull:true},last_reviewed_by:id('last_reviewed_by'),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'active',validate:{isIn:[['active','obsolete']]}},obsoleted_at:at,obsoleted_by:id('obsoleted_by'),obsolete_reason:t(true),
 },{sequelize,schema:'quality',tableName:'documents',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
