/** UYGULANDI: accounting.parties Model.init eşdeğeri. Tabloyu yalnız migration 20261104000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "accounting", "table": "parties", "model": "Parties", "purpose": "Ortak ticari taraf kimliği; V1 ana veri", "phase": "V1",
  "status": "MODEL_UYGULANDI", "immutable": false, "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "kind","type": "text","nullable": false},
    {"name": "legal_name","type": "text","nullable": false},
    {"name": "country_code","type": "text","nullable": false},
    {"name": "tax_id","type": "text","nullable": true},
    {"name": "tax_office","type": "text","nullable": true},
    {"name": "active","type": "bool","nullable": false}
  ],
  "relations": [],
  "constraints": ["kind: company | individual", "UNIQUE (country_code, tax_id) WHERE tax_id IS NOT NULL", "TR: şirket 10, şahıs 11 hane"],
  "source": "data-model.md Cari kimliği; K-021; Adım 07", "modelPath": "backend/src/models/accounting-parties.model.js",
  "ownerModules": ["accounting"], "migration": "20261104000100-parties-customers.js; tax_office 20261105000100-quotes.js"
});
// Party modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Daha önce kaydedildiyse aynısı.
 if(sequelize.models.Party) return sequelize.models.Party;
 // Sütunlar (migration ile birebir).
 return sequelize.define('Party',{...commonAttributes(),
  // Tür: şirket veya şahıs.
  kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['company','individual']]}},
  // Ticari unvan / ad soyad.
  legal_name:{type:DataTypes.TEXT,allowNull:false},
  // ISO 3166-1 alpha-2 ülke kodu.
  country_code:{type:DataTypes.TEXT,allowNull:false},
  // Vergi no / kimlik no (isteğe bağlı).
  tax_id:{type:DataTypes.TEXT,allowNull:true},
  // Vergi dairesi (isteğe bağlı; migration 20261105000100).
  tax_office:{type:DataTypes.TEXT,allowNull:true},
  // Etkin mi?
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'accounting',tableName:'parties',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / accounting.parties (ortak ticari taraf; K-021). Müşteri ve ileride tedarikçi bu tarafın profilleridir.
 * Yazma accounting modülünün repository'sinde ham SQL ile yapılır; bu model okuma ve ilişki kaydı içindir.
 */
