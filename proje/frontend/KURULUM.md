# Frontend kurulumu

Node.js 20.19+ veya 22.12+ kullanın.

```powershell
cd frontend
npm install
npm run dev
```

Üretim derlemesi: `npm run build`.

React 19, Vite 7 ve Tailwind CSS 4 (@tailwindcss/vite) yapılandırıldı. `src/index.css` içinde Tailwind import edilir.

**Durum:** Orijinal ERP modül dosyaları korunmuştur. `src/app/router.jsx` ve `src/app/providers.jsx` PLANLANDI durumunda olduğundan, giriş ekranı mevcut dashboard placeholder bileşenini gösterir. Tam navigasyon, oturum ve API entegrasyonu yapılmış değildir.
