import { DataTypes } from 'sequelize';
import { idField } from './identity-common.js';
export const modelPlan=Object.freeze({schema:'sales',table:'quote_email_deliveries',model:'QuoteEmailDelivery',purpose:'Teklif sürümünün e-posta gönderim kanıtı',status:'MODEL_UYGULANDI',migration:'20261209000100-quote-email-deliveries.js'});
export function defineModel(sequelize){
 if(sequelize.models.QuoteEmailDelivery)return sequelize.models.QuoteEmailDelivery;
 const text=(allowNull=false)=>({type:DataTypes.TEXT,allowNull});
 const date=(allowNull=true)=>({type:DataTypes.DATE,allowNull});
 return sequelize.define('QuoteEmailDelivery',{
  id:{...idField('id'),primaryKey:true,autoIncrement:true},quote_revision_id:idField('quote_revision_id'),requested_by:idField('requested_by'),
  recipient:text(),language:text(),subject:text(),idempotency_key:text(),request_hash:text(),document_hash:text(),attachment_name:text(),attachment_pdf:{type:DataTypes.BLOB,allowNull:false},
  provider_key:{type:DataTypes.UUID,allowNull:false},status:{...text(),defaultValue:'pending'},provider_message_id:text(true),error_code:text(true),
  finished_at:date(),resolved_by:{...idField('resolved_by'),allowNull:true},resolved_at:date(),resolution_reason:text(true),
 },{sequelize,schema:'sales',tableName:'quote_email_deliveries',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
