// İşi bir transaction içinde çalıştırır; dışarıdan transaction gelmişse onu yeniden kullanır.
export async function withTransaction(sequelize, work, existingTransaction) {
  // Çalıştırılacak iş bir fonksiyon olmalı.
  if (typeof work !== 'function') throw new TypeError('work callback gerekli');
  // Çağıran zaten transaction açmışsa iç içe yeni transaction açılmaz; aynısı kullanılır.
  if (existingTransaction) return work(existingTransaction);
  // Yeni transaction için geçerli bir Sequelize bağlantısı şart.
  if (!sequelize || typeof sequelize.transaction !== 'function') throw new TypeError('Sequelize bağlantısı gerekli');
  // Yönetilen transaction: iş başarılıysa COMMIT, hata fırlatırsa ROLLBACK.
  return sequelize.transaction(transaction => work(transaction));
// withTransaction sonu.
}
// Transaction zorunlu olan fonksiyonlarda girişte çağrılır.
export function requireTransaction(transaction) {
  // Transaction yoksa veya bitmişse (commit/rollback) işlem reddedilir.
  if (!transaction || transaction.finished) throw new Error('Etkin transaction gerekli');
  // Geçerli transaction aynen geri döner.
  return transaction;
// requireTransaction sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / modüller arası ortak transaction yardımcıları.
 * Mimari kural: Sequelize transaction bütün çağrılarda açıkça taşınır; stok, kalite hold ve sevk tutarlılığı aynı
 * DB transaction içinde sağlanır. withTransaction, çağıran zaten transaction açtıysa ona katılır (iç içe yeni transaction
 * açmaz); açmadıysa yeni bir yönetilen transaction başlatır (başarıda COMMIT, hatada ROLLBACK).
 * requireTransaction, yalnız transaction içinde çalışması gereken repository/workflow fonksiyonlarının girişinde
 * kullanılır; transaction'sız veya bitmiş transaction'la yapılan çağrıyı reddeder.
 * İleride workflow'lar (release-work-order vb.) ve outbox ekleme bu yardımcılar üzerine kurulacaktır.
 */
