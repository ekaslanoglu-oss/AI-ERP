/** UYGULANDI: sales.customer_requirements Model.init eşdeğeri. Tabloyu yalnız migration 20261104000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// BIGINT kimlik alanı ve ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "sales", "table": "customer_requirements", "model": "CustomerRequirements", "purpose": "Müşteri kalite ve belge şartları", "phase": "V1",
  "status": "MODEL_UYGULANDI", "immutable": false, "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "code","type": "text","nullable": false},
    {"name": "description","type": "text","nullable": false},
    {"name": "required","type": "bool","nullable": false},
    {"name": "active","type": "bool","nullable": false}
  ],
  "relations": [{"field": "customer_id","target": "sales.customers","nullable": false,"onDelete": "RESTRICT","cardinality": "many-to-one"}],
  "constraints": ["UNIQUE (customer_id, code)", "silinmez; active=false ile pasife alınır (Adım 07 kararı)"],
  "source": "data-dictionary.md; Adım 07", "modelPath": "backend/src/models/sales-customer-requirements.model.js",
  "ownerModules": ["sales"], "migration": "20261104000100-parties-customers.js"
});
// CustomerRequirement modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Daha önce kaydedildiyse aynısı.
 if(sequelize.models.CustomerRequirement) return sequelize.models.CustomerRequirement;
 // Sütunlar (migration ile birebir).
 return sequelize.define('CustomerRequirement',{...commonAttributes(),
  // Müşteri.
  customer_id:{...idField('customer_id')},
  // Şart kodu (ör. COC, FAI), açıklama, zorunlu mu, etkin mi.
  code:{type:DataTypes.TEXT,allowNull:false},
  description:{type:DataTypes.TEXT,allowNull:false},
  required:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'sales',tableName:'customer_requirements',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / sales.customer_requirements (müşteri kalite/belge şartları; ör. uygunluk sertifikası, FAI).
 * İleride teklif, FAI ve sevkiyat kapıları bu listeyi okur. Silinmez; geçersiz şart pasife alınır.
 */
