/** UYGULANDI: quality.management_reviews Model.init eşdeğeri. Tabloyu yalnız migration 20261222000100-management-reviews.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes,idField } from './identity-common.js';
// Yönetim gözden geçirmesi (YGG, K-123; AS9100 9.3): plan → yapıldı (rakamlar dondurulur, yorum ve kararlar) → kapandı; planlıyken iptal.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "management_reviews",
  "model": "ManagementReview",
  "purpose": "Yönetim gözden geçirmesi: dönem, plan tarihi, gündem, yorumlar, yapıldı (dondurulmuş dönem rakamları) / kapanış / iptal",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name":"number","type":"text","nullable":false},{"name":"period_from","type":"date","nullable":false},{"name":"period_to","type":"date","nullable":false},
    {"name":"planned_on","type":"date","nullable":false},{"name":"agenda","type":"text","nullable":true},{"name":"status","type":"text","nullable":false},
    {"name":"comments","type":"jsonb","nullable":false},{"name":"held_on","type":"date","nullable":true},{"name":"summary","type":"text","nullable":true},
    {"name":"figures","type":"jsonb","nullable":true},{"name":"held_at","type":"timestamptz","nullable":true},{"name":"held_by","type":"bigint","nullable":true},
    {"name":"closed_at","type":"timestamptz","nullable":true},{"name":"closed_by","type":"bigint","nullable":true},{"name":"close_note","type":"text","nullable":true},
    {"name":"cancelled_at","type":"timestamptz","nullable":true},{"name":"cancelled_by","type":"bigint","nullable":true},{"name":"cancel_reason","type":"text","nullable":true}
  ],
  "relations": [],
  "constraints": ["number tekil (YGG-YYYY-NNNN)","dönem başlangıç ≤ bitiş, en çok 3 yıl","yapıldı bilgisi ve rakamlar durumla birlikte","kapanış / iptal bilgisi durumla birlikte"],
  "source": "K-123",
  "modelPath": "backend/src/models/quality-management-reviews.model.js",
  "ownerModules": ["quality"],
  "migration": "20261222000100-management-reviews.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.ManagementReview) return sequelize.models.ManagementReview;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), id=name=>({...idField(name),allowNull:true}), d=()=>({type:DataTypes.DATE,allowNull:true}), day=allowNull=>({type:DataTypes.DATEONLY,allowNull});
 return sequelize.define('ManagementReview',{...commonAttributes(),
  number:t(false),period_from:day(false),period_to:day(false),planned_on:day(false),agenda:t(true),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'planned',validate:{isIn:[['planned','held','closed','cancelled']]}},
  comments:{type:DataTypes.JSONB,allowNull:false,defaultValue:{}},held_on:day(true),summary:t(true),figures:{type:DataTypes.JSONB,allowNull:true},
  held_at:d(),held_by:id('held_by'),closed_at:d(),closed_by:id('closed_by'),close_note:t(true),cancelled_at:d(),cancelled_by:id('cancelled_by'),cancel_reason:t(true),
 },{sequelize,schema:'quality',tableName:'management_reviews',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
