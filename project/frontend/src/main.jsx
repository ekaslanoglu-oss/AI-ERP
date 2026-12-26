// React kütüphanesi (StrictMode için).
import React from 'react';
// React 18+ kök oluşturma API'si.
import { createRoot } from 'react-dom/client';
// Yazı tipleri (tasarım: Inter gövde, Space Grotesk başlık ve büyük sayılar). Paketten gelir; CSP font-src 'self' dışarıdan yüklemeye izin vermez.
import '@fontsource-variable/inter';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
// Global stiller (Tailwind).
import './index.css';
// Kök uygulama bileşeni.
import { watchButtonTones } from './shared/button-tones.js';
import App from './App.jsx';
// index.html'deki #root öğesine uygulama çizilir; StrictMode geliştirmede olası hataları ortaya çıkarır.
createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / giriş noktası.
 * Vite'ın index.html üzerinden yüklediği ilk dosyadır. Global stilleri (Tailwind) yükler ve React uygulamasını #root
 * öğesine bağlar. StrictMode geliştirme sırasında yan etki hatalarını görünür kılar; üretim davranışını değiştirmez.
 * İleride router, global durum veya hata sınırı (error boundary) sağlayıcıları burada App'i saracaktır.
 */
// Butonlara işine göre renk (kaydet yeşil, pasife al turuncu, sil kırmızı).
watchButtonTones(document.getElementById('root'));
