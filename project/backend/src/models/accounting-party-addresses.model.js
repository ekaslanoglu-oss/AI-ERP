/** UYGULANDI: accounting.party_addresses Model.init eşdeğeri. Tabloyu yalnız migration 20261104000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// BIGINT kimlik alanı ve ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "accounting", "table": "party_addresses", "model": "PartyAddresses", "purpose": "Ticari taraf adresi", "phase": "V1",
  "status": "MODEL_UYGULANDI", "immutable": false, "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "kind","type": "text","nullable": false},
    {"name": "address","type": "text","nullable": false},
    {"name": "city","type": "text","nullable": false},
    {"name": "country_code","type": "text","nullable": false}
  ],
  "relations": [{"field": "party_id","target": "accounting.parties","nullable": false,"onDelete": "RESTRICT","cardinality": "many-to-one"}],
  "constraints": ["kind: billing | shipping | other", "taraf başına en çok 20 (uygulama)"],
  "source": "data-dictionary.md; Adım 07", "modelPath": "backend/src/models/accounting-party-addresses.model.js",
  "ownerModules": ["accounting"], "migration": "20261104000100-parties-customers.js"
});
// PartyAddress modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Daha önce kaydedildiyse aynısı.
 if(sequelize.models.PartyAddress) return sequelize.models.PartyAddress;
 // Sütunlar (migration ile birebir).
 return sequelize.define('PartyAddress',{...commonAttributes(),
  // Taraf.
  party_id:{...idField('party_id')},
  // Adres türü, açık adres, şehir, ülke.
  kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['billing','shipping','other']]}},
  address:{type:DataTypes.TEXT,allowNull:false},
  city:{type:DataTypes.TEXT,allowNull:false},
  country_code:{type:DataTypes.TEXT,allowNull:false},
 },{sequelize,schema:'accounting',tableName:'party_addresses',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / accounting.party_addresses. Taraf güncellemesinde tam liste olarak eşitlenir (listede olmayan
 * silinir; başka tablo adrese FK ile bağlanmaz, sevk belgeleri adresi kopyalar). Her değişiklik audit'e yazılır.
 */
