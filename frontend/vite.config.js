// Vite yapılandırma yardımcısı (editörde tip önerisi sağlar).
import { defineConfig } from 'vite';
// React JSX dönüşümü ve hızlı yenileme eklentisi.
import react from '@vitejs/plugin-react';
// Tailwind CSS 4 Vite eklentisi.
import tailwindcss from '@tailwindcss/vite';

// Vite ayarı: React ve Tailwind eklentileri etkin.
export default defineConfig({ plugins: [react(), tailwindcss()], server: { host: 'localhost', port: 5173, strictPort: true }, preview: { host: 'localhost', port: 4173, strictPort: true } });

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / derleme aracı yapılandırması.
 * Vite 7 geliştirme sunucusu (npm run dev, localhost:5173) ve üretim derlemesi (npm run build → dist/) için ayardır.
 * React eklentisi JSX dönüşümü ve hızlı yenileme sağlar; Tailwind 4 eklentisi CSS'i derler.
 * Backend'in CLIENT_URL varsayılanı (http://localhost:5173) bu geliştirme sunucusunun adresine göre seçilmiştir.
 */
