# Adım 55 — Taranmış resimden ölçü okuma (K-143, 26 Aralık 2026)

Kullanıcı balon listesinde taranmış resimlerin de okunmasını istedi; bilgisayara ya da sunucuya ayrı program kurulmadan. K-091'in taranmış PDF kısmını genişletir.

- Ekran: Kalite → Balon listeleri → PDF'ten balonla. Migration ve sunucu değişikliği yok.
- Okuma tarayıcıda yapılır (`tesseract.js`, `balloon-ocr.js`). Motorun üç dosyası (yaklaşık 7 MB) uygulamayla `/ocr/` altında sunulur (`vite.config.js`) ve yalnız taranmış sayfa açılınca yüklenir. Resim hiçbir yere gönderilmez (Q08).
- Sayfa şu durumlarda resimden okunur: seçilebilir yazı yok, yazıdan ölçü çıkmıyor ya da görünmez yazı var (tarayıcı programının kendi okuması; güvenilmez).
- Sayfa 300 dpi çizilir, kirliyse temizlenir, yatay ve dikey yazı için iki kez okunur. `±`, `Ø` ve ondalık noktadaki sık hatalar düzeltilir (`repairText`).
- Resimden okunan her satır sarıdır ve yanında resimdeki yeri büyütülmüş görünür. **Hepsi tek tek onaylanmadan "Listeye aktar" ve "Balonlu PDF indir" kapalıdır.** Toplu onay yoktur.
- CSP: `script-src`'a `'wasm-unsafe-eval'` eklendi (`cloudflare/_headers`, `netlify.toml`). Yalnız WebAssembly derlemeye izin verir; metinden JavaScript çalıştırma kapalı kalır.

Ölçüm (yapay çizim, 26 ölçü, kurallar yazılırken görülmemiş set): temiz 23, orta 21, kötü tarama 21 doğru. Gerçek müşteri resmiyle denenmedi. Sık kalan hata: `Ø` işaretinin 9 okunması (`Ø26 H7` → `926 H7`); onayda yakalanmalı.
Yapılmadı: katı model (STEP) dosyasından ölçü; resim dosyası (JPG/PNG) açma; el yazısı.
Testler: `frontend/tests/balloon-ocr.test.js`; derlenmiş ekran canlıdaki güvenlik başlıklarıyla tarayıcıda denendi.
