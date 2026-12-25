/** UYGULANDI: quality.document_revisions Model.init eşdeğeri. Tabloyu yalnız migration 20261225000100-documents.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes,idField } from './identity-common.js';
export const modelPlan = Object.freeze({
 "schema": "quality",
 "table": "document_revisions",
 "model": "DocumentRevision",
 "purpose": "Doküman revizyonu: onay bekliyor, geçerli, reddedildi, geçersiz",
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
   "name": "document_id",
   "type": "bigint",
   "nullable": false
  },
  {
   "name": "revision",
   "type": "text",
   "nullable": false
  },
  {
   "name": "change_note",
   "type": "text",
   "nullable": true
  },
  {
   "name": "file_id",
   "type": "bigint",
   "nullable": true
  },
  {
   "name": "location",
   "type": "text",
   "nullable": true
  },
  {
   "name": "status",
   "type": "text",
   "nullable": false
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
   "name": "decision_note",
   "type": "text",
   "nullable": true
  },
  {
   "name": "obsoleted_at",
   "type": "timestamptz",
   "nullable": true
  }
 ],
 "relations": [
  {
   "field": "document_id",
   "target": "quality.documents",
   "onDelete": "RESTRICT"
  },
  {
   "field": "file_id",
   "target": "core.files",
   "onDelete": "RESTRICT"
  }
 ],
 "constraints": [
  "belge başına tek geçerli ve tek onay bekleyen",
  "onaylayan ekleyenden farklı",
  "dosya veya yer zorunlu"
 ],
 "source": "K-130",
 "modelPath": "backend/src/models/quality-document-revisions.model.js",
 "ownerModules": [
  "quality"
 ],
 "migration": "20261225000100-documents.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.DocumentRevision) return sequelize.models.DocumentRevision;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), id=(name,allowNull=true)=>({...idField(name),allowNull}), at={type:DataTypes.DATE,allowNull:true};
 return sequelize.define('DocumentRevision',{...commonAttributes(),
  document_id:id('document_id',false),revision:t(false),change_note:t(true),file_id:id('file_id'),location:t(true),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'pending',validate:{isIn:[['pending','released','rejected','obsolete']]}},
  decided_at:at,decided_by:id('decided_by'),decision_note:t(true),obsoleted_at:at,
 },{sequelize,schema:'quality',tableName:'document_revisions',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
