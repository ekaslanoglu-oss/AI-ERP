// Yerel deneme ortamı (npm run dev:local): API'yi bu bilgisayarda, canlıdan ayrı bir veritabanına karşı çalıştırır.
// Canlı ayarlar (.env) değişmez; burada yalnız bu sürecin ortam değişkenleri ezilir (dotenv var olan değişkeni ezmez).
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
const dev = process.env.DEV_DATABASE_URL?.trim(), live = process.env.DATABASE_URL?.trim();
// Güvenlik kilidi: ayrı bir deneme veritabanı yoksa ya da canlıyla aynıysa hiç başlamaz (adres parola içerir, yazdırılmaz).
const target = value => { try { const url = new URL(value); return url.hostname + url.pathname; } catch { return null; } };
if (!dev) { console.error('DEV_DATABASE_URL gerekli: backend/.env içine deneme veritabanının (Neon "dev" branch) bağlantı adresini yazın.'); process.exit(1); }
if (!target(dev) || target(dev) === target(live)) { console.error('DEV_DATABASE_URL geçersiz ya da canlı veritabanıyla (DATABASE_URL) aynı; yerel deneme canlıya karşı çalıştırılmaz.'); process.exit(1); }
// Yerel ayarlar: HTTP, Vite adresi, imzalı proxy kapalı (tarayıcı API'ye doğrudan bağlanır).
Object.assign(process.env, { NODE_ENV: 'development', PORT: '3000', CLIENT_URL: 'http://localhost:5173', DATABASE_URL: dev, DB_SSL: 'true',
  PROXY_SIGNING_SECRET: '', SESSION_SAME_SITE: 'lax', TRUST_PROXY_HOPS: '0' });
console.log('Yerel deneme ortamı: veritabanı ' + new URL(dev).hostname.split('.')[0] + ', ekran http://localhost:5173');
await import('../src/server.js');
