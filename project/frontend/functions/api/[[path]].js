// Cloudflare Pages Function (K-089): /api/* isteklerini Render backend'ine iletir ve HS256 imzalı x-proxy-sign başlığı ekler.
// Netlify'daki `signed = "API_PROXY_SIGNING_SECRET"` yönlendirmesinin Cloudflare karşılığıdır; tarayıcı yalnız bu siteyi görür
// (oturum çerezi birinci taraf kalır). Backend aynı anahtarı PROXY_SIGNING_SECRET olarak bilir; imzasız isteği 403 ile reddeder.
// Cloudflare Pages ortam değişkenleri (Settings → Variables and Secrets, yalnız Production):
//  API_PROXY_TARGET         Render kök adresi, ör. https://admasol-erp.onrender.com (yalnız https kökü)
//  API_PROXY_SIGNING_SECRET Render'daki PROXY_SIGNING_SECRET ile aynı değer (Secret olarak girilir)
// Değişkenler yoksa (ör. Preview ortamı) istek iletilmez, 503 döner.

// Tarayıcının gönderemeyeceği / backend'e iletilmeyecek başlıklar (imza ve IP başlıkları dışarıdan taklit edilemesin).
const DROP=['x-proxy-sign','x-nf-sign','x-nf-client-connection-ip','x-forwarded-for','x-real-ip'];
const b64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const part=value=>b64url(new TextEncoder().encode(JSON.stringify(value)));

// Kısa ömürlü (60 sn) imza: yayıncı, istek gelen site adresi ve istemci IP'si.
async function sign(secret,claims) {
 const body=part({alg:'HS256',typ:'JWT'})+'.'+part({iss:'cloudflare',exp:Math.floor(Date.now()/1000)+60,...claims});
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return body+'.'+b64url(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(body)));
}

// Hedef adres doğrulaması: yalnız https kökü.
function targetOrigin(value) {
 try { const url=new URL(String(value??'').trim()); return url.protocol==='https:'&&(url.pathname==='/'||url.pathname==='')&&!url.search&&!url.username?url.origin:null; }
 catch { return null; }
}

// Render'ın önündeki Cloudflare, Cloudflare'den (Pages/Workers) gelen istekleri ara ara bot sayıp JSON olmayan 429 döndürür
// (HTML "Just a moment..." veya düz metin; K-093). Bu yanıtta istek backend'e ulaşmamıştır, aynısı güvenle tekrar gönderilir.
// Backend'in kendi 429'u (TOO_MANY_ATTEMPTS) JSON'dur ve tekrar edilmez. En fazla 3 tekrar, bekleme 0,5 → 1 → 2 sn.
const RETRIES=3;
const edgeRejected=response=>response.status===429&&!(response.headers.get('content-type')??'').includes('application/json');

export async function onRequest({request,env}) {
 const target=targetOrigin(env.API_PROXY_TARGET), secret=env.API_PROXY_SIGNING_SECRET;
 if(!target||!secret||secret.length<32) return Response.json({error:'PROXY_NOT_CONFIGURED'},{status:503});
 const incoming=new URL(request.url);
 const headers=new Headers(request.headers);
 for(const name of DROP) headers.delete(name);
 // Gövde tekrar gönderilebilsin diye bir kez okunur (JSON komutları küçüktür; dosya yüklemesi bu yoldan geçmez).
 const body=['GET','HEAD'].includes(request.method)?undefined:await request.arrayBuffer();
 const delay=Number(env.API_PROXY_RETRY_DELAY_MS??500);
 for(let attempt=0;;attempt++) {
  headers.set('x-proxy-sign',await sign(secret,{site_url:incoming.origin,ip:request.headers.get('cf-connecting-ip')??''}));
  // Yol ve sorgu aynen korunur (/api/v1/... → Render /api/v1/...). Yönlendirmeler tarayıcıya aynen döner.
  const response=await fetch(target+incoming.pathname+incoming.search,{method:request.method,headers,body,redirect:'manual'});
  if(!edgeRejected(response)||attempt>=RETRIES) return response;
  await response.body?.cancel();
  await new Promise(resolve=>setTimeout(resolve,delay*2**attempt));
 }
}
