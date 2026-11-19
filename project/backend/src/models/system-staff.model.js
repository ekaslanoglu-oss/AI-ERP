/** UYGULANDI: system.staff Model.init eşdeğeri. Tabloyu yalnız migration 20261112000100-work-order-routing oluşturur; pin_lockouts 20261119000100 ekler. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "staff",
  "model": "Staff",
  "purpose": "Personel: ad, sicil no, görev; giriş hesabı isteğe bağlı",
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
      "name": "full_name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "employee_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "active",
      "type": "bool",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "job_title_id",
      "target": "system.job_titles",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "user_id",
      "target": "system.users",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE employee_no",
    "UNIQUE user_id",
    "Kişisel veri en azda (telefon/adres yok)"
  ],
  "source": "Adım 10 (Personel)",
  "modelPath": "backend/src/models/system-staff.model.js",
  "ownerModules": [
    "users"
  ],
  "migration": "20261112000100-work-order-routing.js"
});
// Staff modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Staff) return sequelize.models.Staff;
 return sequelize.define('Staff',{...commonAttributes(),
  job_title_id:{...idField('job_title_id')},
  user_id:{...idField('user_id'),allowNull:true},
  full_name:{type:DataTypes.TEXT,allowNull:false},
  employee_no:{type:DataTypes.TEXT,allowNull:true},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
  // Adım 11 (migration 20261114000100-shop-floor.js): atölye PIN'i (scrypt özeti; düz PIN saklanmaz), geçici işaret, hatalı deneme ve kilit.
  pin_hash:{type:DataTypes.TEXT,allowNull:true},
  pin_temporary:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  pin_failed_attempts:{type:DataTypes.INTEGER,allowNull:false,defaultValue:0},
  pin_locked_until:{type:DataTypes.DATE,allowNull:true},
  pin_changed_at:{type:DataTypes.DATE,allowNull:true},
  // Migration 20261119000100-staff-pin-lockouts.js (K-071): ardışık kilit sayısı; kilit süresi buna göre katlanır.
  pin_lockouts:{type:DataTypes.INTEGER,allowNull:false,defaultValue:0,validate:{min:0,max:100}},
 },{sequelize,schema:'system',tableName:'staff',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
