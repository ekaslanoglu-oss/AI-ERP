/** UYGULANDI: production.work_orders Model.init eşdeğeri. Tabloyu yalnız migration 20261109000100-orders oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "work_orders",
  "model": "WorkOrders",
  "purpose": "Sipariş kalemi iş emri (IE-YYYY-NNNN-NNN); bu adımda yalnız açılış",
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
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "is_urgent",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "urgent_note",
      "type": "text",
      "nullable": true
    },
    {
      "name": "cancelled_at",
      "type": "time",
      "nullable": true
    },
    {
      "name": "cancelled_by",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "cancel_reason",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "order_id",
      "target": "sales.orders",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "order_line_id",
      "target": "sales.order_lines",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "part_revision_id",
      "target": "production.part_revisions",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE number",
    "Kalem başına tek açık iş emri (WHERE status <> 'cancelled')",
    "Termin ve kafile no sipariş kaleminden okunur",
    "Adım 10: released (Üretimde), yöntem ve FRM-10 kapak alanları (20261112000100-work-order-routing.js); hold/split sonraki adımlarda"
  ],
  "source": "K-033, K-037; Adım 09",
  "modelPath": "backend/src/models/production-work-orders.model.js",
  "ownerModules": [
    "production"
  ],
  "migration": "20261109000100-orders.js"
});
// WorkOrder modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.WorkOrder) return sequelize.models.WorkOrder;
 return sequelize.define('WorkOrder',{...commonAttributes(),
  order_id:{...idField('order_id')},
  order_line_id:{...idField('order_line_id')},
  part_revision_id:{...idField('part_revision_id')},
  number:{type:DataTypes.TEXT,allowNull:false},
  quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'planned',validate:{isIn:[['planned','released','completed','cancelled']]}},
  // Adım 11 (migration 20261114000100-shop-floor.js): son adım bitince tamamlanır.
  completed_at:{type:DataTypes.DATE,allowNull:true},
  completed_quantity:{type:DataTypes.DECIMAL(18,4),allowNull:true},
  // Adım 10 (migration 20261112000100-work-order-routing.js): imalat yöntemi, ilk ürün, FRM-10 kapak bilgileri, sorumlular, malzeme beyanı, üretime açma.
  // K-069 (migration 20261118000200): yöntem artık adımın yapılışında; method yalnız eski kayıtlar için durur, yeni plan yazmaz.
  method:{type:DataTypes.TEXT,allowNull:true,validate:{isIn:[['purchase','in_house','subcontract']]}},
  first_article_required:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  measurement_ratio:{type:DataTypes.DECIMAL(5,2),allowNull:true},
  cam_revision:{type:DataTypes.TEXT,allowNull:true},
  cam_archive:{type:DataTypes.TEXT,allowNull:true},
  design_archive:{type:DataTypes.TEXT,allowNull:true},
  planned_start_date:{type:DataTypes.DATEONLY,allowNull:true},
  target_date:{type:DataTypes.DATEONLY,allowNull:true},
  project_manager_id:{...idField('project_manager_id'),allowNull:true},
  production_manager_id:{...idField('production_manager_id'),allowNull:true},
  quality_manager_id:{...idField('quality_manager_id'),allowNull:true},
  planning_engineer_id:{...idField('planning_engineer_id'),allowNull:true},
  material_ready_confirmed_at:{type:DataTypes.DATE,allowNull:true},
  material_ready_confirmed_by:{...idField('material_ready_confirmed_by'),allowNull:true},
  released_at:{type:DataTypes.DATE,allowNull:true},
  released_by:{...idField('released_by'),allowNull:true},
  is_urgent:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  urgent_note:{type:DataTypes.TEXT,allowNull:true},
  cancelled_at:{type:DataTypes.DATE,allowNull:true},
  cancelled_by:{...idField('cancelled_by'),allowNull:true},
  cancel_reason:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'production',tableName:'work_orders',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
