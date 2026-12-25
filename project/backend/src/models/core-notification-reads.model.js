/** UYGULANDI: core.notification_reads Model.init eşdeğeri. Tabloyu yalnız migration 20261225000500-notification-reads.js oluşturur. */
import { DataTypes } from 'sequelize';
import { idField } from './identity-common.js';
export const modelPlan = Object.freeze({
 "schema": "core",
 "table": "notification_reads",
 "model": "NotificationRead",
 "purpose": "Kişinin okuduğu bildirimler (bildirimin kendisi saklanmaz)",
 "phase": "V1",
 "status": "MODEL_VE_MIGRATION_UYGULANDI",
 "immutable": false,
 "primaryKey": "id BIGINT identity",
 "commonFields": ["id"],
 "fields": [
  {"name": "user_id","type": "bigint","nullable": false},
  {"name": "key","type": "text","nullable": false},
  {"name": "read_at","type": "timestamptz","nullable": false}
 ],
 "relations": [{"field": "user_id","target": "system.users","onDelete": "RESTRICT"}],
 "constraints": ["kişi + anahtar tekil"],
 "source": "K-134",
 "modelPath": "backend/src/models/core-notification-reads.model.js",
 "ownerModules": ["notifications"],
 "migration": "20261225000500-notification-reads.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.NotificationRead) return sequelize.models.NotificationRead;
 return sequelize.define('NotificationRead',{id:{...idField('id'),primaryKey:true,autoIncrement:true},user_id:{...idField('user_id'),allowNull:false},
  key:{type:DataTypes.TEXT,allowNull:false},read_at:{type:DataTypes.DATE,allowNull:false,defaultValue:DataTypes.NOW},
 },{sequelize,schema:'core',tableName:'notification_reads',freezeTableName:true,timestamps:false});
}
