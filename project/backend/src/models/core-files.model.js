/** UYGULANDI: core.files Model.init eşdeğeri. Tabloyu yalnız migration 20261225000100-documents.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes,idField } from './identity-common.js';
export const modelPlan = Object.freeze({
 "schema": "core",
 "table": "files",
 "model": "StoredFile",
 "purpose": "Yüklenen dosyanın kimliği; içerik FILE_STORAGE_DIR klasöründe",
 "phase": "V1",
 "status": "MODEL_VE_MIGRATION_UYGULANDI",
 "immutable": true,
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
   "name": "name",
   "type": "text",
   "nullable": false
  },
  {
   "name": "extension",
   "type": "text",
   "nullable": false
  },
  {
   "name": "size_bytes",
   "type": "bigint",
   "nullable": false
  },
  {
   "name": "sha256",
   "type": "text",
   "nullable": false
  },
  {
   "name": "storage_key",
   "type": "uuid",
   "nullable": false
  }
 ],
 "relations": [],
 "constraints": [
  "storage_key tekil",
  "satır değişmez (trigger)"
 ],
 "source": "K-130",
 "modelPath": "backend/src/models/core-files.model.js",
 "ownerModules": [
  "files"
 ],
 "migration": "20261225000100-documents.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.StoredFile) return sequelize.models.StoredFile;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), id=(name,allowNull=true)=>({...idField(name),allowNull}), at={type:DataTypes.DATE,allowNull:true};
 return sequelize.define('StoredFile',{...commonAttributes(),
  name:t(false),extension:t(false),size_bytes:{type:DataTypes.BIGINT,allowNull:false},sha256:t(false),storage_key:{type:DataTypes.UUID,allowNull:false},
 },{sequelize,schema:'core',tableName:'files',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
