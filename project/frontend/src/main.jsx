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
import App from './App.jsx';
import {createBrowserRouter,RouterProvider} from 'react-router';
import ManagedGate from './features/backups/ManagedGate.jsx';
// index.html'deki #root öğesine uygulama çizilir; StrictMode geliştirmede olası hataları ortaya çıkarır.
const recoveryWorkspace=document.querySelector('meta[name="erp-recovery-workspace"]')?.content==='true';
// Keep the session and shell mounted on every route, including legacy bookmarks.
const router=createBrowserRouter([
 {path:'/erp/:screen/:part?',element:<App/>},
 {path:'*',element:<App/>}
]);
createRoot(document.getElementById('root')).render(<React.StrictMode>{recoveryWorkspace&&<div role="status" style={{position:'fixed',zIndex:10000,bottom:0,left:0,right:0,background:'#92400e',color:'white',textAlign:'center',padding:'6px 12px',fontSize:13,fontWeight:600,pointerEvents:'none'}}>KURTARILAN ERP — Ayrı çalışma kopyası · Canlı sistem değil · E-posta ve otomatik teslimler kapalı</div>}<ManagedGate><RouterProvider router={router}/></ManagedGate></React.StrictMode>);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / giriş noktası.
 * Vite'ın index.html üzerinden yüklediği ilk dosyadır. Global stilleri (Tailwind) yükler ve React uygulamasını #root
 * öğesine bağlar. StrictMode geliştirme sırasında yan etki hatalarını görünür kılar; üretim davranışını değiştirmez.
 * Yönlendirme sağlayıcısı bakım denetiminin içinde çalışır.
 */
