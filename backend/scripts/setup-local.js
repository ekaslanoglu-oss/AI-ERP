import { existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
const file = new URL('../.env', import.meta.url);
if (existsSync(file)) { console.error('.env zaten var; üzerine yazılmadı.'); process.exit(1); }
const rl = createInterface({ input: process.stdin, output: process.stdout });
let user, port, db;
try {
 user = (await rl.question('PostgreSQL kullanıcı adı [erp_user]: ')).trim() || 'erp_user';
 port = (await rl.question('PostgreSQL portu [5432]: ')).trim() || '5432';
 db = (await rl.question('Veritabanı adı [erp_local]: ')).trim() || 'erp_local';
} finally { rl.close(); }
if (!/^\d+$/.test(port) || +port < 1 || +port > 65535 || !/^[a-zA-Z0-9_]+$/.test(db) || !user) throw new Error('Geçersiz PostgreSQL ayarı.');
writeFileSync(file, `NODE_ENV=development\nPORT=3000\nCLIENT_URL=http://localhost:5173,http://localhost:4173\nDATABASE_URL=postgresql://${encodeURIComponent(user)}:CHANGE_ME@127.0.0.1:${port}/${db}\nMIGRATION_DATABASE_URL=\nDB_SSL=false\nTEST_DATABASE_URL=\nAUTH_SECRET=${randomBytes(32).toString('hex')}\nSESSION_SAME_SITE=lax\nTRUST_PROXY_HOPS=0\nPROXY_SIGNING_SECRET=\nOUTBOX_RUNNER=on\n`, {flag:'wx',mode:0o600});
console.log('.env oluşturuldu. DATABASE_URL içindeki CHANGE_ME yerine URL-kodlanmış PostgreSQL parolanızı yazın.');
