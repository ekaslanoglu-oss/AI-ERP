import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import DashboardSummaryPage from './features/dashboard/pages/summary.page.jsx';

function App() {
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-12 text-slate-900">
      <div className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-blue-700">React + Vite + Tailwind CSS çalışıyor</p>
        <h1 className="mb-6 text-3xl font-bold">Talaşlı İmalat ERP + MES</h1>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
          <DashboardSummaryPage />
        </div>
        <p className="mt-6 text-sm text-slate-500">Altyapı hazırladdım. Mevcut modüller korunmuştur; router ve provider entegrasyonu henüz planlama aşamasındadır.</p>
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
