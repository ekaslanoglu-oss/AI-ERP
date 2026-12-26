/** UYGULANDI: quality.customer_complaints Model.init eşdeğeri. Tabloyu yalnız migration 20261226000500-customer-complaints.js oluşturur. */
import { DataTypes } from 'sequelize';
import { idField } from './identity-common.js';
// Müşteri şikâyeti (K-142): kayıt, karar, yapılan, müşteriye verilen cevap, kapanış.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "customer_complaints",
  "model": "CustomerComplaint",
  "purpose": "Müşteri şikâyeti: müşteri, konu, sorumlu, cevap tarihi, haklı mı kararı, yapılan, verilen cevap",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id", "created_at", "created_by", "updated_at", "updated_by", "version"],
  "fields": [
    {"name":"number","type":"text","nullable":0},
    {"name":"received_on","type":"date","nullable":0},
    {"name":"channel","type":"text","nullable":0},
    {"name":"topic","type":"text","nullable":0},
    {"name":"description","type":"text","nullable":0},
    {"name":"due_date","type":"date","nullable":0},
    {"name":"verdict","type":"text","nullable":1},
    {"name":"verdict_reason","type":"text","nullable":1},
    {"name":"verdict_at","type":"timestamptz","nullable":1},
    {"name":"verdict_by","type":"bigint","nullable":1},
    {"name":"action_taken","type":"text","nullable":1},
    {"name":"answered_on","type":"date","nullable":1},
    {"name":"answer","type":"text","nullable":1},
    {"name":"answered_by","type":"bigint","nullable":1},
    {"name":"status","type":"text","nullable":0},
    {"name":"ended_at","type":"timestamptz","nullable":1},
    {"name":"ended_by","type":"bigint","nullable":1},
    {"name":"cancel_reason","type":"text","nullable":1}
  ],
  "relations": [{"field":"customer_id","target":"sales.customers","nullable":0,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"shipment_id","target":"sales.shipments","nullable":1,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"part_id","target":"production.parts","nullable":1,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"owner_user_id","target":"system.users","nullable":0,"onDelete":"RESTRICT","cardinality":"many-to-one"}],
  "constraints": ["number tekil", "cevap tarihi geliş tarihinden önce olamaz", "karar ve cevap alanları birlikte", "karar ve cevap olmadan, haklıysa yapılan yazılmadan kapanmaz"],
  "source": "K-142",
  "modelPath": "backend/src/models/quality-customer-complaints.model.js",
  "ownerModules": ["quality"],
  "migration": "20261226000500-customer-complaints.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.CustomerComplaint) return sequelize.models.CustomerComplaint;
 const id=name=>({...idField(name),allowNull:true}), text=(allowNull,values)=>({type:DataTypes.TEXT,allowNull,...(values?{validate:{isIn:[values]}}:{})}), date=allowNull=>({type:DataTypes.DATEONLY,allowNull});
 return sequelize.define('CustomerComplaint',{id:{...idField('id'),primaryKey:true,autoIncrement:true},
  created_by:id('created_by'),updated_by:id('updated_by'),version:{type:DataTypes.INTEGER,allowNull:false,defaultValue:0},
  number:text(false),customer_id:idField('customer_id'),shipment_id:id('shipment_id'),part_id:id('part_id'),received_on:date(false),
  channel:text(false,['phone','email','visit','other']),topic:text(false,['dimension','surface','missing','delay','packaging','document','communication','other']),description:text(false),
  owner_user_id:idField('owner_user_id'),due_date:date(false),verdict:text(true,['justified','unjustified']),verdict_reason:text(true),verdict_at:{type:DataTypes.DATE,allowNull:true},verdict_by:id('verdict_by'),
  action_taken:text(true),answered_on:date(true),answer:text(true),answered_by:id('answered_by'),
  status:{...text(false,['open','closed','cancelled']),defaultValue:'open'},ended_at:{type:DataTypes.DATE,allowNull:true},ended_by:id('ended_by'),cancel_reason:text(true),
 },{sequelize,schema:'quality',tableName:'customer_complaints',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
