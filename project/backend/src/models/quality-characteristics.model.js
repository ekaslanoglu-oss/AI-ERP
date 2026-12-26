/** UYGULANDI: quality.characteristics Model.init eşdeğeri. Tabloyu yalnız migration 20261128000100-control-plans oluşturur. */
import { DataTypes } from 'sequelize';
// Balon listesi satırı (K-090). Liste her kayıtta bütünüyle yenilenir; iş emri adımları satırı kopyalar (bağlantı tutulmaz).
// NUMERIC değerler string olarak korunur.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "characteristics",
  "model": "Characteristic",
  "purpose": "Balonlu ölçüm gereksinimi (balon no, tanım, tür, nominal, alt/üst sınır, birim, ölçü aleti, kritik)",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by"],
  "fields": [
    {"name": "plan_id","type": "bigint","nullable": false},
    {"name": "sort_order","type": "integer","nullable": false},
    {"name": "balloon_no","type": "text","nullable": false},
    {"name": "description","type": "text","nullable": true},
    {"name": "kind","type": "text","nullable": false},
    {"name": "nominal","type": "decimal","nullable": true},
    {"name": "lower_limit","type": "decimal","nullable": true},
    {"name": "upper_limit","type": "decimal","nullable": true},
    {"name": "unit","type": "text","nullable": true},
    {"name": "instrument","type": "text","nullable": true},
    {"name": "is_key","type": "bool","nullable": false},
    {"name": "key_interval","type": "integer","nullable": true},
    {"name": "page_no","type": "integer","nullable": true},
    {"name": "pos_x","type": "decimal","nullable": true},
    {"name": "pos_y","type": "decimal","nullable": true},
    {"name": "anchor_x","type": "decimal","nullable": true},
    {"name": "anchor_y","type": "decimal","nullable": true}
  ],
  "relations": [
    {"field": "plan_id","target": "quality.control_plans","onDelete": "RESTRICT"}
  ],
  "constraints": ["(plan_id, sort_order) tekil","(plan_id, lower(balloon_no)) tekil","ölçülen değerde nominal ve alt ≤ üst; uygun/uygun değilde değer yok","konum alanları (sayfa, balon, ölçü yazısı; 0–1) hepsi dolu ya da boş (20261128000200)"],
  "source": "K-090 (kullanıcı kararı, 27 Kasım 2026)",
  "modelPath": "backend/src/models/quality-characteristics.model.js",
  "ownerModules": ["quality"],
  "migration": "20261128000100-control-plans.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.Characteristic) return sequelize.models.Characteristic;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), d=()=>({type:DataTypes.DECIMAL(14,4),allowNull:true});
 return sequelize.define('Characteristic',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:{type:DataTypes.BIGINT,allowNull:true},
  plan_id:{type:DataTypes.BIGINT,allowNull:false},sort_order:{type:DataTypes.INTEGER,allowNull:false},balloon_no:t(false),description:t(true),
  kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['variable','attribute']]}},nominal:d(),lower_limit:d(),upper_limit:d(),unit:t(true),instrument:t(true),
  // key_interval: K-145; migration 20261226000700.
  is_key:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},key_interval:{type:DataTypes.INTEGER,allowNull:true},
  // PDF balonlama (K-091; migration 20261128000200): balonun yeri.
  page_no:{type:DataTypes.INTEGER,allowNull:true},pos_x:{type:DataTypes.DECIMAL(6,5),allowNull:true},pos_y:{type:DataTypes.DECIMAL(6,5),allowNull:true},
  anchor_x:{type:DataTypes.DECIMAL(6,5),allowNull:true},anchor_y:{type:DataTypes.DECIMAL(6,5),allowNull:true},
 },{sequelize,schema:'quality',tableName:'characteristics',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
