const configured=import.meta.env.VITE_API_BASE_URL?.trim();
const base=(configured||(import.meta.env.DEV?'http://localhost:3000/api/v1':'')).replace(/\/$/,'');
const messages={
 INVALID_CREDENTIALS:'E-posta veya parola hatalı.',
 INVALID_INPUT:'E-posta ve parola alanlarını kontrol edin.',
 TOO_MANY_ATTEMPTS:'Çok fazla giriş denemesi yapıldı. 15 dakika sonra tekrar deneyin.',
 SESSION_REQUIRED:'Oturum bulunamadı. Yeniden giriş yapın. Çerezler engelleniyorsa sistem yöneticinize bildirin.',
 SESSION_EXPIRED:'Oturumunuz sona erdi. Yeniden giriş yapın.',
 FORBIDDEN:'Bu işlem için yetkiniz bulunmuyor.',
 CSRF_REJECTED:'Site adresi doğrulanamadı. Sistem yöneticiniz bağlantı ayarlarını kontrol etmeli.',
 AUTH_NOT_CONFIGURED:'Giriş hizmeti henüz yapılandırılmadı. Sistem yöneticinize bildirin.',
};
export async function api(path,{method='GET',body}={}) {
 if(!base)throw new Error('Uygulamanın API adresi ayarlanmamış. Sistem yöneticinize bildirin.');
 let response;
 try{
  response=await fetch(base+path,{method,credentials:'include',headers:{'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{})},
   body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(30000)});
 }catch{throw new Error('Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.');}
 if(response.status===204)return null;
 let data;
 try{data=await response.json();}catch{throw new Error('Sunucudan beklenmeyen yanıt alındı.');}
 if(!response.ok){const error=new Error(messages[data.error]||'İşlem tamamlanamadı. Lütfen tekrar deneyin.');error.status=response.status;throw error;}
 return data;
}
