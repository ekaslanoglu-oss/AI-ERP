// Vite yapılandırma yardımcısı (editörde tip önerisi sağlar).
import { defineConfig } from 'vite';
// React JSX dönüşümü ve hızlı yenileme eklentisi.
import react from '@vitejs/plugin-react';
// Tailwind CSS 4 Vite eklentisi.
import tailwindcss from '@tailwindcss/vite';

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// Resimden ölçü okuma motorunun dosyaları (K-143): npm paketlerinden alınır, uygulamayla /ocr/ altında sunulur (dış adresten yüklenmez; CSP 'self').
const require = createRequire(import.meta.url);
const OCR_FILES = {
  'worker.min.js': ['tesseract.js/dist/worker.min.js', 'text/javascript'],
  'tesseract-core-simd-lstm.wasm.js': ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'text/javascript'],
  'eng.traineddata.gz': ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'application/octet-stream'],
};
const ocrFiles = () => ({
  name: 'ocr-files',
  generateBundle() {
    for (const [name, [source]] of Object.entries(OCR_FILES)) this.emitFile({ type: 'asset', fileName: 'ocr/' + name, source: readFileSync(require.resolve(source)) });
  },
  configureServer(server) {
    server.middlewares.use('/ocr', (req, res, next) => {
      const file = OCR_FILES[req.url.slice(1).split('?')[0]];
      if (!file) return next();
      res.setHeader('Content-Type', file[1]); res.end(readFileSync(require.resolve(file[0])));
    });
  },
});

// Vite ayarı: React ve Tailwind eklentileri, okuma motoru dosyaları.
export default defineConfig({ plugins: [react(), tailwindcss(), ocrFiles()] });

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / derleme aracı yapılandırması.
 * Vite 7 geliştirme sunucusu (npm run dev, localhost:5173) ve üretim derlemesi (npm run build → dist/) için ayardır.
 * React eklentisi JSX dönüşümü ve hızlı yenileme sağlar; Tailwind 4 eklentisi CSS'i derler.
 * Backend'in CLIENT_URL varsayılanı (http://localhost:5173) bu geliştirme sunucusunun adresine göre seçilmiştir.
 */
