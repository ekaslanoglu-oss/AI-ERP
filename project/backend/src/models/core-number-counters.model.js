/** UYGULANDI: core.number_counters Model.init eşdeğeri. Tabloyu yalnız migration 20261104000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// BIGINT kimlik alanı ve ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "core", "table": "number_counters", "model": "NumberCounters", "purpose": "Belge türü ve yıl sayacı", "phase": "V1",
  "status": "MODEL_UYGULANDI", "immutable": false, "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "kind","type": "text","nullable": false},
    {"name": "year","type": "int","nullable": false},
    {"name": "last_value","type": "bigint","nullable": false}
  ],
  "relations": [],
  "constraints": ["UNIQUE (kind, year)", "year = 0 yılsız sayaç", "kind ön ek içerebilir: 'sales.customer:ASE'"],
  "source": "data-dictionary.md; Adım 07", "modelPath": "backend/src/models/core-number-counters.model.js",
  "ownerModules": ["platform"], "migration": "20261104000100-parties-customers.js"
});
// NumberCounter modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Daha önce kaydedildiyse aynısı.
 if(sequelize.models.NumberCounter) return sequelize.models.NumberCounter;
 // Sütunlar (migration ile birebir).
 return sequelize.define('NumberCounter',{...commonAttributes(),
  // Sayaç türü (ör. 'sales.customer:ASE').
  kind:{type:DataTypes.TEXT,allowNull:false},
  // Yıl (yılsız sayaçta 0).
  year:{type:DataTypes.INTEGER,allowNull:false},
  // Son verilen değer (BIGINT metin olarak).
  last_value:{...idField('last_value')},
 },{sequelize,schema:'core',tableName:'number_counters',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / core.number_counters (numara sayaçları).
 * Sayaç src/core/numbering/next-number.js ile iş transaction'ında, satır kilidi altında artırılır; geri alınan işlem
 * numara harcamaz. Bu model okuma ve ilişki kaydı içindir.
 */
