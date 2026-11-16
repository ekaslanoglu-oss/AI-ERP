'use strict';
// Görev bazlı adım yetkileri (K-062): atölyede PIN'i girilen personelin görevi, hangi adımda ne yapabileceğini belirler.
// system.job_titles:
//  starts_machining — talaşlı adımı başlatır ve yeni ayar açar (üretim sorumlusu),
//  works_machining  — talaşlı adımda adet girer ve adımı bitirir (operatör),
//  works_manual     — elle/diğer adımı (tesviye, markalama…) başlatır, adet girer, bitirir,
//  works_lifecycle  — sipariş/sevk, fason ve dış proses adımlarını başlatır ve bitirir.
// Kontrol adımları ve kalite işlemleri bölümü Kalite olan göreve bağlıdır (değişmedi).
// Başlangıç değerleri (Tanımlar > Görevler ekranından değiştirilebilir): Atölye sorumlusu ve Üretim müdürü hepsi; üretim bölümündeki diğer
// görevler talaşlı ve elle adımlarda çalışır (Operatör yalnız talaşlı, Tesviye operatörü yalnız elle); planlama, satın alma ve depo sipariş/sevk.
// Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE system.job_titles
 ADD COLUMN starts_machining BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN works_machining BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN works_manual BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN works_lifecycle BOOLEAN NOT NULL DEFAULT false;
UPDATE system.job_titles SET
 starts_machining = name IN ('Atölye sorumlusu', 'Üretim müdürü'),
 works_machining = (department = 'production' AND name <> 'Tesviye operatörü'),
 works_manual = (department = 'production' AND name <> 'Operatör'),
 works_lifecycle = (department IN ('planning', 'purchasing', 'warehouse') OR name IN ('Atölye sorumlusu', 'Üretim müdürü'));
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
