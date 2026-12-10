'use strict';
// Müşteri kodu ve teklif numarası (K-074, kullanıcı kararı 23 Kasım 2026):
// - Müşteri kodu üç harftir ve tekildir (SAG). Unvanın ilk üç harfi doluysa başka üç harf önerilir (Sağlık → SGL gibi).
//   Var olan kodlar kısaltılır (ASE-001 → ASE); kısaltınca çakışan sonraki müşteriye (kimlik sırasıyla) aynı kuralla
//   unvanından boş bir kod verilir. Aday sırası sales/schemas.js customerCodeCandidates ile aynıdır (burada kopyası;
//   migration sonradan değişen koda bağlı kalmasın).
// - Teklif numarası müşteri kodu + '-' + en az 3 haneli sıra (SAG-001, SAG-002 …). Sayaç kod başınadır ve yıl başında
//   sıfırlanmaz (core.number_counters kind 'sales.quote:SAG', year 0).
// - Gönderilmiş tekliflerin numarası değişmez (ASE20260001 gibi eski biçim geçerli kalır). Yeni sayaç müşterinin mevcut
//   teklif sayısından başlar: 3 teklifi olan müşterinin sıradaki teklifi -004 olur.
// Aynı anda yalnız bir migration runner çalıştırılmalı.
const TRANSLITERATION = { 'Ç': 'C', 'ç': 'C', 'Ğ': 'G', 'ğ': 'G', 'İ': 'I', 'ı': 'I', 'Ö': 'O', 'ö': 'O', 'Ş': 'S', 'ş': 'S', 'Ü': 'U', 'ü': 'U' };
const COMPANY_SUFFIXES = new Set(['A', 'S', 'AS', 'LTD', 'STI', 'SAN', 'TIC', 'VE', 'INC', 'LLC', 'GMBH', 'CO', 'CORP', 'AG', 'SA', 'SRL', 'BV', 'PLC', 'LIMITED', 'KOLL', 'KOM']);
const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const CODE = /^[A-Z]{3}$/;
function candidates(legalName) {
 if (typeof legalName !== 'string') return [];
 const ascii = [...legalName].map(char => TRANSLITERATION[char] ?? char).join('').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
 const words = ascii.split(/[^A-Z0-9]+/).filter(Boolean);
 while (words.length > 1 && COMPANY_SUFFIXES.has(words[words.length - 1])) words.pop();
 const letterWords = words.map(word => word.replace(/[^A-Z]/g, '')).filter(Boolean), letters = letterWords.join('');
 if (letters.length < 3) return [];
 const list = [letters.slice(0, 3)];
 if (letterWords.length >= 3) list.push(letterWords[0][0] + letterWords[1][0] + letterWords[2][0]);
 if (letterWords.length >= 2) {
  if (letterWords[1].length >= 2) list.push(letterWords[0][0] + letterWords[1].slice(0, 2));
  if (letterWords[0].length >= 2) list.push(letterWords[0].slice(0, 2) + letterWords[1][0]);
 }
 const rest = [...letters.slice(1, 20)], consonants = rest.filter(char => !VOWELS.has(char));
 for (const pool of [consonants, rest]) for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) list.push(letters[0] + pool[i] + pool[j]);
 return [...new Set(list)].filter(code => CODE.test(code));
}
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   const run = (sql, options = {}) => queryInterface.sequelize.query(sql, { transaction, ...options });
   await run('ALTER TABLE sales.customers DROP CONSTRAINT customers_code_check');
   const rows = await run(`SELECT c.id::text AS id, c.code, p.legal_name FROM sales.customers c
    JOIN accounting.parties p ON p.id = c.party_id ORDER BY c.id`, { type: 'SELECT' });
   const used = new Set(), changes = [];
   for (const row of rows) {
    let code = [row.code.slice(0, 3), ...candidates(row.legal_name)].find(item => CODE.test(item) && !used.has(item));
    // Unvandan boş kod çıkmazsa eski ilk harf + ilk boş iki harf; o da yoksa ilk boş üç harf (kod NOT NULL ve tekil).
    for (const first of [row.code[0], ...ALPHABET]) { if (code) break;
     for (const a of ALPHABET) { if (code) break; for (const b of ALPHABET) if (!used.has(first + a + b)) { code = first + a + b; break; } } }
    used.add(code);
    if (code !== row.code) changes.push({ id: row.id, code });
   }
   // Eski kodlar '-NNN' içerdiğinden yeni üç harfli kodlarla tekillik çakışması olmaz.
   for (const change of changes) await run('UPDATE sales.customers SET code = :code, updated_at = now() WHERE id = CAST(:id AS bigint)', { replacements: change });
   await run(`
ALTER TABLE sales.customers ADD CONSTRAINT customers_code_check CHECK (code ~ '^[A-Z]{3}$');
ALTER TABLE sales.quotes DROP CONSTRAINT quotes_number_check;
ALTER TABLE sales.quotes ADD CONSTRAINT quotes_number_check CHECK (number ~ '^[A-Z]{3}([0-9]{8,}|-[0-9]{3,})$');
INSERT INTO core.number_counters (kind, year, last_value)
 SELECT 'sales.quote:' || c.code, 0, count(*)
 FROM sales.quotes q JOIN sales.customers c ON c.id = q.customer_id
 GROUP BY c.code
ON CONFLICT (kind, year) DO NOTHING;
`);
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
// Test: aday sırasının sales/schemas.js ile aynı kaldığı birim testte denetlenir.
module.exports.customerCodeCandidates = candidates;
