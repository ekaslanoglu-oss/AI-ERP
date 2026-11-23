/** UYGULANDI: sales.customers Model.init eşdeğeri. Tabloyu yalnız migration 20261104000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// BIGINT kimlik alanı ve ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "sales", "table": "customers", "model": "Customers", "purpose": "Ortak tarafın müşteri profili", "phase": "V1",
  "status": "MODEL_UYGULANDI", "immutable": false, "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "code","type": "text","nullable": false},
    {"name": "payment_term_days","type": "int","nullable": false}
  ],
  "relations": [{"field": "party_id","target": "accounting.parties","nullable": false,"onDelete": "RESTRICT","cardinality": "one-to-one"}],
  "constraints": ["UNIQUE (party_id)", "code '^[A-Z]{3}$' (tekil değil, K-074), değişmez", "payment_term_days 0–365"],
  "source": "data-dictionary.md; K-021; Adım 07", "modelPath": "backend/src/models/sales-customers.model.js",
  "ownerModules": ["sales"], "migration": "20261104000100-parties-customers.js; 20261123000100-customer-code-quote-number.js"
});
// Customer modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Daha önce kaydedildiyse aynısı.
 if(sequelize.models.Customer) return sequelize.models.Customer;
 // Sütunlar (migration ile birebir).
 return sequelize.define('Customer',{...commonAttributes(),
  // Ortak taraf (tek profil).
  party_id:{...idField('party_id')},
  // Müşteri kodu (ör. ASE; aynı ön ekli firmalarda ortak).
  code:{type:DataTypes.TEXT,allowNull:false},
  // Ödeme vadesi (gün).
  payment_term_days:{type:DataTypes.INTEGER,allowNull:false},
 },{sequelize,schema:'sales',tableName:'customers',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / sales.customers (müşteri profili). Ad, vergi no ve etkinlik ortak taraftadır (accounting.parties).
 * Kod oluşturulurken ön ek başına sayaçtan üretilir ve değişmez. Teklif, sipariş ve sevkiyat müşteriye bağlanır.
 */
