# Uygulama kuralları
JavaScript/JSX ESM, React/Vite/Tailwind, Express/Sequelize/PostgreSQL. Modüler monolit. Mevcut çalışan kodu incelemeden değiştirme. Model sözleşmeleri Model.init değildir. src/models merkezi, association tek noktada, modüller arası erişim public index.js üzerinden.
İş kuralı service/workflow; SQL repository; satır izni policies; yanıt alan filtresi presenter. Sequelize transaction bütün çağrılarda açıkça taşınır; ikinci pg pool yok. Stok, kalite hold ve sevk tutarlılığı aynı DB transaction içinde. Outbox yalnız gecikebilen yan etkilere.
Model ve migration birlikte gözden geçirilir. Üretimde sync/alter/force yok. Geçmiş migration değişmez. NUMERIC değerleri string/decimal olarak korunur. Parametreli SQL, sıralama allowlist. Dosya/WS/rapor işlemlerinde de yetki.
Sırlar .env/Git/log içine sızdırılmaz; müşteri teknik resimleri test fixture değildir. Sahte başarı dönme; her PLANLANDI iş fail-closed. Veri sınıfı ve barındırma iş sahibi tarafından onaylanır.
Her özellik; normal/hatalı akış, kayıt yetkisi, concurrent işlem, tekrar istek ve modüller arası etki testlerinden sonra tamamdır. Hedef belgeler docs/v3 içinde, açık kararlar open-questions.md.
