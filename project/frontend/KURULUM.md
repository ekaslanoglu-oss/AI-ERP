# Frontend kurulumu

Node.js 20.19+ veya 22.12+ kullanın.

```powershell
cd frontend
npm install
npm run dev
```

Üretim derlemesi: `npm run build`.

React 19, Vite 7 ve Tailwind CSS 4 (@tailwindcss/vite) yapılandırıldı. `src/index.css` içinde Tailwind import edilir.

**Durum:** Ekranlar `src/App.jsx` içindeki menüden açılır (router kullanılmaz); oturum ve API bağlantısı çalışır.

Testler: `npm test`. Tarayıcı testi backend klasöründedir: `npm run test:e2e` (ayrı `*_test` veritabanı ve Chrome gerekir).
