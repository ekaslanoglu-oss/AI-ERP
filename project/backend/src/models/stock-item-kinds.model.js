/** UYGULANDI: stock.item_kinds Model.init eşdeğeri. Tabloyu yalnız migration 20261214000100-stock-item-kinds oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "item_kinds",
  "model": "StockItemKinds",
  "purpose": "Stok türleri (kullanıcı tanımı): ad, kod ön eki, kullanım (hammadde gibi / takım gibi / diğer) (K-109)",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "key","type": "text","nullable": false},
    {"name": "name","type": "text","nullable": false},
    {"name": "prefix","type": "text","nullable": false},
    {"name": "usage","type": "text","nullable": false},
    {"name": "is_system","type": "bool","nullable": false},
    {"name": "active","type": "bool","nullable": false}
  ],
  "relations": [],
  "constraints": ["UNIQUE key","UNIQUE prefix","UNIQUE lower(name)","key/prefix/is_system değişmez (trigger)"],
  "source": "K-109",
  "modelPath": "backend/src/models/stock-item-kinds.model.js",
  "ownerModules": ["stock"],
  "migration": "20261214000100-stock-item-kinds.js"
});
// StockItemKind modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.StockItemKind) return sequelize.models.StockItemKind;
 return sequelize.define('StockItemKind',{...commonAttributes(),
  key:{type:DataTypes.TEXT,allowNull:false},
  name:{type:DataTypes.TEXT,allowNull:false},
  prefix:{type:DataTypes.TEXT,allowNull:false},
  usage:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['raw_material','tool','other']]}},
  is_system:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'stock',tableName:'item_kinds',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
