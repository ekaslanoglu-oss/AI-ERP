import {useEffect,useRef,useState} from 'react';
import {getQuoteEmailPreview,listQuoteEmailDeliveries,getQuoteEmailAttachment,sendQuoteEmail,resolveQuoteEmail} from '../api.js';
import {commandKeys} from '../../../lib/api.js';
import { RefreshButton } from '../../../shared/refresh-button.jsx';

const ghost='rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50';
const field='field w-full';
const statusLabels={pending:'İşleniyor / sonuç kaydı bekleniyor',accepted:'Brevo gönderimi kabul etti',failed:'Sağlayıcı isteği reddetti',unknown:'Gönderim sonucu belirsiz',confirmed_accepted:'Yetkili: gönderim doğrulandı',confirmed_not_sent:'Yetkili: gönderilmediği doğrulandı'};
const statusStyle={pending:'bg-amber-50 text-amber-900',accepted:'bg-teal-50 text-teal-900',failed:'bg-red-50 text-red-900',unknown:'bg-amber-50 text-amber-900',confirmed_accepted:'bg-teal-50 text-teal-900',confirmed_not_sent:'bg-slate-100 text-slate-700'};
const blocking=new Set(['pending','unknown','accepted','confirmed_accepted']);
const displayDate=value=>value?new Date(value).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}):'—';
function downloadPdf(data){
 const binary=atob(data.attachment_base64), bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=data.attachment_name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function resultMessage(row){
 if(['accepted','confirmed_accepted'].includes(row.status))return 'Gönderim kabul kaydı mevcut. Alıcının gelen kutusuna teslim edildiği henüz doğrulanmış değildir.';
 if(row.status==='failed')return 'Brevo isteği reddetti. Ayarları kontrol ettikten sonra yeni bir denemeyi açıkça başlatabilirsiniz.';
 return 'Gönderim sonucu kesin değil. Yeniden göndermeyin; Brevo kayıtlarını kontrol edin.';
}
export default function QuoteEmailPanel({quote,canResolve=false,disabled=false,onSessionExpired,onBusyChange}){
 const [language,setLanguage]=useState('tr'),[preview,setPreview]=useState(null),[history,setHistory]=useState([]),[enabled,setEnabled]=useState(null);
 const [loading,setLoading]=useState(true),[previewLoading,setPreviewLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [confirmed,setConfirmed]=useState(false),[resolution,setResolution]=useState(null);
 const keys=useRef(commandKeys()),resolveKeys=useRef(commandKeys()),lock=useRef(false),generation=useRef(0);
 const eligible=quote.status==='sent'&&quote.display_status!=='expired'&&quote.customer?.active!==false;
 const currentBlocked=history.some(h=>h.revision===quote.revision&&blocking.has(h.status));
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message||'İşlem tamamlanamadı.');};
 async function refresh(){const token=++generation.current;setLoading(true);try{const data=await listQuoteEmailDeliveries(quote.id);if(token===generation.current){setHistory(data.items);setEnabled(data.enabled);}}catch(e){if(token===generation.current)fail(e);}finally{if(token===generation.current)setLoading(false);}}
 useEffect(()=>{setPreview(null);setConfirmed(false);setResolution(null);setError('');setNotice('');keys.current.reset();refresh();return()=>{generation.current++;};},[quote.id,quote.revision,quote.status]);
 async function loadPreview(){if(previewLoading||busy||disabled)return;const token=generation.current;setPreviewLoading(true);setError('');setNotice('');setPreview(null);setConfirmed(false);
  try{const data=await getQuoteEmailPreview(quote.id,quote.revision,language);if(token===generation.current)setPreview(data.item);}catch(e){if(token===generation.current)fail(e);}finally{setPreviewLoading(false);}}
 function changeLanguage(value){setLanguage(value);setPreview(null);setConfirmed(false);keys.current.reset();}
 function begin(){if(lock.current||disabled)return false;lock.current=true;setBusy(true);onBusyChange?.(true);setError('');setNotice('');return true;}
 function end(){lock.current=false;setBusy(false);onBusyChange?.(false);}
 async function submit(){if(!confirmed||!preview?.enabled||preview.active_delivery||currentBlocked||!eligible||!begin())return;
  const body={revision:preview.revision,language:preview.language,preview_hash:preview.preview_hash};
  try{const data=await sendQuoteEmail(quote.id,body,keys.current.keyFor({id:quote.id,...body}));keys.current.reset();setNotice(resultMessage(data.item));setPreview(null);setConfirmed(false);}
  catch(e){fail(e);setConfirmed(false);if(e.code==='QUOTE_MAIL_PREVIEW_CHANGED'||e.code==='QUOTE_MAIL_REVISION_UNAVAILABLE'||e.code==='QUOTE_MAIL_ALREADY_REQUESTED')setPreview(null);}
  finally{await refresh();end();}}
 async function saveResolution(){if(!resolution?.checked||!resolution.reason.trim()||(resolution.decision==='accepted'&&!resolution.messageId.trim())||!begin())return;
  const body={decision:resolution.decision,reason:resolution.reason.trim(),provider_message_id:resolution.decision==='accepted'?resolution.messageId.trim():null};
  try{await resolveQuoteEmail(quote.id,resolution.id,body,resolveKeys.current.keyFor({id:resolution.id,...body}));resolveKeys.current.reset();setResolution(null);setPreview(null);setConfirmed(false);setNotice('Manuel mutabakat kaydedildi. Sağlayıcı teslim kanıtı yerine geçmez.');}
  catch(e){fail(e);}finally{await refresh();end();}}
 async function downloadStored(id){setError('');try{const data=await getQuoteEmailAttachment(quote.id,id);downloadPdf(data.item);}catch(e){fail(e);}}
 const controlsDisabled=disabled||busy||previewLoading||loading;
 return <section aria-label="Teklif e-posta gönderimi" className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 md:p-5 space-y-4">
  <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold tracking-wide text-teal-800 uppercase">Müşteri iletişimi</p><h3 className="mt-1 text-lg font-semibold text-slate-900">E-posta gönderimi</h3><p className="mt-1 max-w-3xl text-sm text-slate-600">Dondurulmuş teklifin PDF ekini ve e-posta içeriğini inceleyip müşteriye gönderin. Teklifin ticari durumu ile gerçek e-posta gönderim sonucu ayrı tutulur.</p></div><RefreshButton label="Geçmişi yenile" className={ghost} disabled={controlsDisabled} onRefresh={()=>{setError('');return refresh();}}/></header>
  {enabled===false&&<p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">E-posta servisi kapalı. Sunucu yöneticisi MAIL_ENABLED ve Brevo gönderici ayarlarını tanımlamalıdır. Mevcut kayıtlar korunur.</p>}
  {!eligible&&<p className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-600">{quote.status==='draft'?'Önce teklifi kaydedin ve sürümü dondurun. E-posta yalnız güncel, geçerli ve dondurulmuş sürümden gönderilir.':'Bu teklif durumu yeni e-posta gönderimine uygun değil. Geçmiş gönderimleri aşağıdan inceleyebilirsiniz.'}</p>}
  {eligible&&<div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
   <div className="flex flex-wrap items-end gap-3"><label className="block min-w-[150px] text-sm font-medium text-slate-700">E-posta / PDF dili<select className={field+' mt-1'} value={language} disabled={controlsDisabled} onChange={e=>changeLanguage(e.target.value)}><option value="tr">Türkçe</option><option value="en">English</option></select></label>
    <button type="button" className={ghost} disabled={controlsDisabled} onClick={loadPreview}>{previewLoading?'Hazırlanıyor…':'E-posta ve PDF önizle'}</button></div>
   {currentBlocked&&<p className="text-sm text-amber-900">Bu sürüm için başarılı veya sonucu belirsiz bir gönderim zaten var. Mükerrer gönderim engellenir.</p>}
   {preview&&<div className="space-y-3 border-t border-slate-200 pt-4">
    <dl className="grid gap-2 text-sm sm:grid-cols-[120px_1fr]"><dt className="text-slate-500">Gönderen</dt><dd className="break-all font-medium">{preview.sender?.name?`${preview.sender.name} · `:''}{preview.sender?.email||'Yapılandırılmamış'}</dd><dt className="text-slate-500">Alıcı</dt><dd className="break-all font-medium">{preview.recipient}</dd><dt className="text-slate-500">Konu</dt><dd className="break-words">{preview.subject}</dd>{preview.reply_to&&<><dt className="text-slate-500">Yanıt adresi</dt><dd className="break-all">{preview.reply_to}</dd></>}</dl>
    <p className="text-xs text-slate-500">Alıcı dondurulmuş teklifin iletişim adresidir. Değiştirmek için yeni teklif revizyonu hazırlayın.</p>
    <iframe title="Müşteriye gönderilecek e-postanın önizlemesi" sandbox="" referrerPolicy="no-referrer" className="h-[510px] w-full rounded-lg border border-slate-200 bg-white" srcDoc={preview.html_content.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https:; style-src \'unsafe-inline\';">')}/>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3"><div className="min-w-0"><p className="break-all text-sm font-medium">PDF · {preview.attachment_name}</p><p className="mt-1 text-xs text-slate-500">Sunucuda dondurulmuş müşteri verilerinden üretildi; iç maliyetler eklenmez.</p></div><button type="button" className={ghost} onClick={()=>downloadPdf(preview)}>PDF'i indir ve kontrol et</button></div>
    <details className="text-xs text-slate-600"><summary className="cursor-pointer">Belge SHA-256 özeti</summary><code className="break-all">{preview.document_hash}</code></details>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={confirmed} disabled={controlsDisabled||!preview.enabled||!!preview.active_delivery||currentBlocked} onChange={e=>setConfirmed(e.target.checked)}/><span>Alıcıyı, e-posta içeriğini ve PDF teklif belgesini kontrol ettim. Gerçek e-posta gönderilmesini onaylıyorum.</span></label>
    <button type="button" className={button} disabled={controlsDisabled||!confirmed||!preview.enabled||!!preview.active_delivery||currentBlocked} onClick={submit}>{busy?'Gönderim sonucu bekleniyor…':'E-postayı gönder'}</button>
   </div>}
  </div>}
  {notice&&<p role="status" className="rounded-lg bg-slate-100 p-3 text-sm text-slate-800">{notice}</p>}
  {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  <div className="rounded-xl border border-slate-200 bg-white p-4"><h4 className="font-semibold text-slate-900">E-posta gönderim geçmişi</h4><p className="mt-1 text-xs text-slate-500">Brevo tarafından kabul edildi durumu, e-postanın gelen kutusuna ulaştığı veya okunduğu anlamına gelmez.</p>
   {loading&&<p className="mt-3 text-sm text-slate-500">Geçmiş yükleniyor…</p>}
   {!loading&&!history.length&&<p className="mt-3 text-sm text-slate-500">Henüz e-posta gönderim kaydı yok.</p>}
   <ul className="mt-2 divide-y divide-slate-100">{history.map(row=><li key={row.id} className="space-y-2 py-3"><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="break-words text-sm font-medium">R{String(row.revision).padStart(2,'0')} · {row.subject}</p><p className="break-all text-xs text-slate-600">{row.recipient} · {row.language.toUpperCase()} · {displayDate(row.created_at)} · {row.requested_by_name}</p></div><span className={'rounded-full px-2.5 py-1 text-xs font-medium '+(statusStyle[row.status]||'bg-slate-100')}>{statusLabels[row.status]||row.status}</span></div>
    {row.error_code&&<p className="text-xs text-red-700">Hata kodu: {row.error_code}</p>}
    {row.provider_message_id&&<p className="break-all text-xs text-slate-600">Brevo mesaj kimliği: {row.provider_message_id}</p>}
    {['pending','unknown'].includes(row.status)&&<p className="break-all text-xs text-amber-900">Mutabakat referansı: erp-delivery:{row.provider_key}. Yeni gönderimden önce Brevo işlem kayıtlarını kontrol edin. Yetkili mutabakat için 15 dakika beklenir.</p>}
    {row.resolution_reason&&<p className="break-words text-xs text-slate-600">Mutabakat: {row.resolved_by_name} · {displayDate(row.resolved_at)} · {row.resolution_reason}</p>}
    <div className="flex flex-wrap gap-2"><button type="button" className={ghost} disabled={busy} onClick={()=>downloadStored(row.id)}>Arşiv PDF</button>{canResolve&&row.resolvable&&<button type="button" className={ghost} disabled={controlsDisabled} onClick={()=>{setResolution({id:row.id,decision:'accepted',reason:'',messageId:'',checked:false});resolveKeys.current.reset();}}>Brevo sonucu ile mutabakat</button>}</div>
    {resolution?.id===row.id&&<div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3"><p className="text-sm font-medium text-amber-900">Yalnız Brevo işlem kayıtlarını gerçekten kontrol ettikten sonra karar verin. Gönderilmedi olarak işaretlemek yeni bir denemeye izin verir ve yanlış karar mükerrer gönderime neden olabilir.</p><label className="block text-sm">Karar<select className={field+' mt-1'} value={resolution.decision} disabled={busy} onChange={e=>setResolution({...resolution,decision:e.target.value,checked:false})}><option value="accepted">Brevo'da gönderim kabulü bulundu</option><option value="not_sent">Brevo'da gönderilmediği doğrulandı</option></select></label>{resolution.decision==='accepted'&&<label className="block text-sm">Brevo mesaj kimliği<input className={field+' mt-1'} value={resolution.messageId} maxLength={512} disabled={busy} onChange={e=>setResolution({...resolution,messageId:e.target.value,checked:false})}/></label>}<label className="block text-sm">Gerekçe ve kontrol edilen kayıt<textarea className={field+' mt-1'} rows={3} maxLength={1000} value={resolution.reason} disabled={busy} onChange={e=>setResolution({...resolution,reason:e.target.value,checked:false})}/></label><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={resolution.checked} disabled={busy} onChange={e=>setResolution({...resolution,checked:e.target.checked})}/> Brevo kayıtlarını kontrol ettim; bu manuel kararın sorumluluğunu kabul ediyorum.</label><div className="flex gap-2"><button type="button" className={button} disabled={busy||!resolution.checked||!resolution.reason.trim()||(resolution.decision==='accepted'&&!resolution.messageId.trim())} onClick={saveResolution}>Mutabakatı kaydet</button><button type="button" className={ghost} disabled={busy} onClick={()=>setResolution(null)}>Vazgeç</button></div></div>}
   </li>)}</ul>
  </div>
 </section>;
}
