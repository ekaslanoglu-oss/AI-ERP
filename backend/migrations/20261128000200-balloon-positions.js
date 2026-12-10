'use strict';
// PDF balonlama (K-091): balonun resim üzerindeki yeri ve listenin hangi PDF'ten balonlandığı.
// 1) quality.characteristics: page_no (1…), pos_x/pos_y (balon merkezi), anchor_x/anchor_y (ölçü yazısının merkezi; balon çizgisi buraya).
//    Konumlar sayfa görünümüne göre 0–1 oranıdır; hepsi birlikte dolu ya da boş.
// 2) quality.control_plans: drawing_name (dosya adı), drawing_sha256 (dosya özeti), drawing_pages. Resmin kendisi saklanmaz (Q08):
//    özet yalnız aynı PDF yeniden açıldığında balonların yerine oturması ve farklı dosyada uyarı için.
// İzin eklenmez. Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE quality.characteristics
 ADD COLUMN page_no INTEGER NULL CHECK (page_no IS NULL OR page_no BETWEEN 1 AND 9999),
 ADD COLUMN pos_x NUMERIC(6,5) NULL CHECK (pos_x IS NULL OR pos_x BETWEEN 0 AND 1),
 ADD COLUMN pos_y NUMERIC(6,5) NULL CHECK (pos_y IS NULL OR pos_y BETWEEN 0 AND 1),
 ADD COLUMN anchor_x NUMERIC(6,5) NULL CHECK (anchor_x IS NULL OR anchor_x BETWEEN 0 AND 1),
 ADD COLUMN anchor_y NUMERIC(6,5) NULL CHECK (anchor_y IS NULL OR anchor_y BETWEEN 0 AND 1),
 ADD CONSTRAINT characteristics_position_all CHECK (
  (page_no IS NULL AND pos_x IS NULL AND pos_y IS NULL AND anchor_x IS NULL AND anchor_y IS NULL)
  OR (page_no IS NOT NULL AND pos_x IS NOT NULL AND pos_y IS NOT NULL AND anchor_x IS NOT NULL AND anchor_y IS NOT NULL));
ALTER TABLE quality.control_plans
 ADD COLUMN drawing_name TEXT NULL CHECK (drawing_name IS NULL OR length(drawing_name) BETWEEN 1 AND 255),
 ADD COLUMN drawing_sha256 TEXT NULL CHECK (drawing_sha256 IS NULL OR drawing_sha256 ~ '^[0-9a-f]{64}$'),
 ADD COLUMN drawing_pages INTEGER NULL CHECK (drawing_pages IS NULL OR drawing_pages BETWEEN 1 AND 9999),
 ADD CONSTRAINT control_plans_drawing_all CHECK (
  (drawing_name IS NULL AND drawing_sha256 IS NULL AND drawing_pages IS NULL)
  OR (drawing_name IS NOT NULL AND drawing_sha256 IS NOT NULL AND drawing_pages IS NOT NULL));
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
