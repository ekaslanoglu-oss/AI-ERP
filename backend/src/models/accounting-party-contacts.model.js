/** UYGULANDI: accounting.party_contacts Model.init eşdeğeri. Tabloyu yalnız migration 20261104000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// BIGINT kimlik alanı ve ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "accounting", "table": "party_contacts", "model": "PartyContacts", "purpose": "Ticari yetkili kişisel iletişim", "phase": "V1",
  "status": "MODEL_UYGULANDI", "immutable": false, "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "name","type": "text","nullable": false},
    {"name": "email","type": "text","nullable": true},
    {"name": "phone","type": "text","nullable": true}
  ],
  "relations": [{"field": "party_id","target": "accounting.parties","nullable": false,"onDelete": "RESTRICT","cardinality": "many-to-one"}],
  "constraints": ["kişisel veri: yalnız ayrıntı yanıtında döner", "taraf başına en çok 20 (uygulama)"],
  "source": "data-dictionary.md; Adım 07", "modelPath": "backend/src/models/accounting-party-contacts.model.js",
  "ownerModules": ["accounting"], "migration": "20261104000100-parties-customers.js"
});
// PartyContact modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Daha önce kaydedildiyse aynısı.
 if(sequelize.models.PartyContact) return sequelize.models.PartyContact;
 // Sütunlar (migration ile birebir).
 return sequelize.define('PartyContact',{...commonAttributes(),
  // Taraf.
  party_id:{...idField('party_id')},
  // Ad soyad, e-posta, telefon.
  name:{type:DataTypes.TEXT,allowNull:false},
  email:{type:DataTypes.TEXT,allowNull:true},
  phone:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'accounting',tableName:'party_contacts',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / accounting.party_contacts (kişisel veri: ad, e-posta, telefon). Liste yanıtlarında yer almaz; tam
 * liste olarak eşitlenir, silinen yetkili DB'de kalmaz (audit'te önceki değer durur; saklama Q12/A-009 ile ele alınacak).
 */
