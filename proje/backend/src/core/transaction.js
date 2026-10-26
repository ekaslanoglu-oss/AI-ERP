export async function withTransaction(sequelize, work, existingTransaction) {
  if (typeof work !== 'function') throw new TypeError('work callback gerekli');
  if (existingTransaction) return work(existingTransaction);
  if (!sequelize || typeof sequelize.transaction !== 'function') throw new TypeError('Sequelize bağlantısı gerekli');
  return sequelize.transaction(transaction => work(transaction));
}
export function requireTransaction(transaction) {
  if (!transaction || transaction.finished) throw new Error('Etkin transaction gerekli');
  return transaction;
}
