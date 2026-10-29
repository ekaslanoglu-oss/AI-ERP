import { Sequelize } from 'sequelize';
import { initModels } from '../src/models/index.js';
// Bağlantı açılmaz; model tanımı ve association kaydı kontrol edilir.
const connection = new Sequelize('postgresql://model_check@localhost/model_check', { dialect: 'postgres', logging: false });
const models = initModels(connection);
console.log('DB bağlantısı açılmadan doğrulanan modeller: ' + Object.keys(models).join(', '));
await connection.close();
