// Bağımsız, yalnız sunucuda kullanılan Brevo sağlayıcısı. Sağlayıcı yanıtı/logları istemciye taşınmaz.
export const isEmail = value => typeof value==='string' && value.length<=254 && /^[^\s@<>\x00-\x1f\x7f,;]+@[^\s@<>\x00-\x1f\x7f,;]+\.[^\s@<>\x00-\x1f\x7f,;]+$/.test(value);
const ambiguous=()=>({status:'unknown',error_code:'MAIL_OUTCOME_UNKNOWN',provider_message_id:null});
export function createBrevoProvider(config,{fetchImpl=globalThis.fetch}={}) {
 return {
  enabled:config?.enabled===true,
  sender:config?.enabled?{email:config.from,name:config.fromName||undefined}:null,
  replyTo:config?.replyTo||null,
  async send({to,subject,htmlContent,textContent,attachment=[],providerKey}) {
   if(!config?.enabled||!config.apiKey||!isEmail(config.from)) throw new Error('Mail provider not configured');
   if(!isEmail(to)||typeof subject!=='string'||!subject.trim()||subject.length>500||/[\x00-\x1f\x7f]/.test(subject)) throw new TypeError('Invalid mail envelope');
   if(typeof htmlContent!=='string'||typeof textContent!=='string'||!htmlContent||!textContent) throw new TypeError('Invalid mail content');
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(providerKey??'')) throw new TypeError('Invalid provider key');
   if(!Array.isArray(attachment)||attachment.length>5||attachment.some(x=>!x||typeof x.name!=='string'||!/^[\w.-]{1,150}$/.test(x.name)||!Buffer.isBuffer(x.buffer))) throw new TypeError('Invalid mail attachments');
   if(attachment.reduce((n,x)=>n+x.buffer.length,0)>5*1024*1024) throw new TypeError('Mail attachments too large');
   const payload={sender:{email:config.from,name:config.fromName||undefined},to:[{email:to}],subject,htmlContent,textContent,
    headers:{IdempotencyKey:providerKey,'X-Mailin-custom':`erp-delivery:${providerKey}`},...(config.replyTo?{replyTo:{email:config.replyTo}}:{}),
    ...(attachment.length?{attachment:attachment.map(x=>({name:x.name,content:x.buffer.toString('base64')}))}:{})};
   try {
    const response=await fetchImpl('https://api.brevo.com/v3/smtp/email',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
     headers:{'api-key':config.apiKey,accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(payload)});
    // A timeout, redirect, 5xx, duplicate_parameter or malformed success can mean the mail was accepted.
    // Never retry such results automatically; the application stores them for reconciliation.
    if(response.status===201) {
     const result=await response.json(); const id=result?.messageId;
     return typeof id==='string'&&id.length>0&&id.length<=512&&!/[\x00-\x1f\x7f]/.test(id)?{status:'accepted',provider_message_id:id,error_code:null}:ambiguous();
    }
    if(response.status===400) {
     let error; try {error=await response.json();} catch {return ambiguous();}
     if(error?.code==='duplicate_parameter') return ambiguous();
    }
    if([400,401,403,404,405,413,415,422,429].includes(response.status)) return {status:'failed',provider_message_id:null,error_code:`BREVO_HTTP_${response.status}`};
    return ambiguous();
   } catch {return ambiguous();}
  }
 };
}
