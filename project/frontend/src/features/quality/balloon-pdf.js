// PDF balonlama (K-091): PDF'i tarayıcıda açma (pdf.js), dosya özeti ve balonlu PDF üretme (pdf-lib). Resim hiçbir sunucuya gönderilmez:
// dosya kullanıcının bilgisayarından okunur, işlenir ve yine bilgisayarına indirilir. Kütüphaneler uygulamayla gelir (CSP: yalnız 'self').
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
export { buildBalloonedPdf,BALLOON_RADIUS } from './balloon-export.js';
pdfjs.GlobalWorkerOptions.workerSrc=workerUrl;

// SHA-256 (küçük harf onaltılık): aynı PDF yeniden açıldığında balonların yerine oturması için; dosyanın kendisi saklanmaz.
export async function sha256Hex(bytes) {
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

// PDF'i açar (pdf.js). bytes kopyalanır: pdf.js aktarılan arabelleği worker'a devreder, indirme için asıl baytlar korunur.
export async function openPdf(bytes) {
 const task=pdfjs.getDocument({data:new Uint8Array(bytes.slice(0)),isEvalSupported:false,enableXfa:false});
 return task.promise;
}
// Hata metni (Türkçe): şifreli / bozuk PDF.
export function pdfErrorMessage(error) {
 const name=error?.name??'';
 if(name==='PasswordException') return 'PDF parola korumalı; parolasız bir kopyasını açın.';
 if(name==='InvalidPDFException') return 'Dosya okunamadı: geçerli bir PDF değil veya bozuk.';
 return 'PDF açılamadı: '+(error?.message??'bilinmeyen hata');
}

// Bayt dizisini kullanıcının bilgisayarına indirir (tarayıcının indirme penceresi; sunucuya gitmez).
export function downloadBytes(bytes,name) {
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
 const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),10000);
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — PDF balonlama (K-091) dosya işlemleri. pdf.js (görüntüleme, yazı okuma) ve pdf-lib (balonlu PDF) uygulamayla
 * paketlenir; worker aynı kaynaktan yüklenir, eval kapalı. Dosya yalnız tarayıcı belleğinde işlenir; sunucuya gönderilen tek bilgi balon listesi, konumlar
 * (0–1 oran) ve dosyanın adı + SHA-256 özetidir (Q08: resim saklanmaz). Kullanıcı kararı (27 Kasım 2026): balonlu PDF yalnız bilgisayara indirilir.
 */
