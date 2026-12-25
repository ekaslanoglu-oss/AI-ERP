/** UYGULANDI: quality.audit_files Model.init eşdeğeri. Tabloyu yalnız migration 20261225000200-audit-files.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes,idField } from './identity-common.js';
export const modelPlan = Object.freeze({
 "schema": "quality",
 "table": "audit_files",
 "model": "QualityAuditFile",
 "purpose": "Denetime eklenen dosya veya dosyanın yeri",
 "phase": "V1",
 "status": "MODEL_VE_MIGRATION_UYGULANDI",
 "immutable": false,
 "primaryKey": "id BIGINT identity",
 "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
 "fields": [
  {"name": "audit_id","type": "bigint","nullable": false},
  {"name": "file_id","type": "bigint","nullable": true},
  {"name": "location","type": "text","nullable": true},
  {"name": "description","type": "text","nullable": true},
  {"name": "removed_at","type": "timestamptz","nullable": true},
  {"name": "removed_by","type": "bigint","nullable": true}
 ],
 "relations": [
  {"field": "audit_id","target": "quality.audits","onDelete": "RESTRICT"},
  {"field": "file_id","target": "core.files","onDelete": "RESTRICT"}
 ],
 "constraints": ["dosya veya yer zorunlu","dosya tek kayda bağlanır"],
 "source": "K-131",
 "modelPath": "backend/src/models/quality-audit-files.model.js",
 "ownerModules": ["quality"],
 "migration": "20261225000200-audit-files.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.QualityAuditFile) return sequelize.models.QualityAuditFile;
 const id=(name,allowNull=true)=>({...idField(name),allowNull}), t={type:DataTypes.TEXT,allowNull:true};
 return sequelize.define('QualityAuditFile',{...commonAttributes(),audit_id:id('audit_id',false),file_id:id('file_id'),location:t,description:t,
  removed_at:{type:DataTypes.DATE,allowNull:true},removed_by:id('removed_by'),
 },{sequelize,schema:'quality',tableName:'audit_files',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
