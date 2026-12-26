'use strict';
// Eğitimin belgesi (K-141; AS9100 7.2 "kanıt saklanır").
// delivery: iç eğitim (imzalı katılım formu; document_place = dosyadaki yeri) / dış eğitim (kişi başına sertifika no, yeri, geçerlilik).
// Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE system.trainings
 ADD COLUMN delivery TEXT NOT NULL DEFAULT 'internal' CONSTRAINT trainings_delivery CHECK (delivery IN ('internal', 'external')),
 ADD COLUMN document_place TEXT NULL CHECK (document_place IS NULL OR length(document_place) BETWEEN 1 AND 200),
 ADD CONSTRAINT trainings_document CHECK (document_place IS NULL OR (delivery = 'internal' AND status = 'completed'));
ALTER TABLE system.training_participants
 ADD COLUMN certificate_no TEXT NULL CHECK (certificate_no IS NULL OR length(certificate_no) BETWEEN 1 AND 100),
 ADD COLUMN certificate_place TEXT NULL CHECK (certificate_place IS NULL OR length(certificate_place) BETWEEN 1 AND 200),
 ADD COLUMN certificate_valid_until DATE NULL,
 ADD CONSTRAINT training_participants_certificate CHECK ((certificate_no IS NULL) = (certificate_place IS NULL)
  AND (certificate_valid_until IS NULL OR certificate_no IS NOT NULL) AND (certificate_no IS NULL OR attended IS TRUE));
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
