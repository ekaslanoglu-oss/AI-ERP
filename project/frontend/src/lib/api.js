// Derleme zamanında verilen API adresi (VITE_API_BASE_URL), boşlukları kırpılmış.
const configured=import.meta.env.VITE_API_BASE_URL?.trim();
// Adres verilmemişse geliştirmede yerel backend, üretimde boş; sondaki '/' atılır.
const base=(configured||(import.meta.env.DEV?'http://localhost:3000/api/v1':'')).replace(/\/$/,'');
// Backend hata kodlarının kullanıcıya gösterilecek Türkçe karşılıkları.
const messages={
 // Yanlış e-posta/parola.
 INVALID_CREDENTIALS:'E-posta veya parola hatalı.',
 // Biçimsiz giriş.
 INVALID_INPUT:'E-posta ve parola alanlarını kontrol edin.',
 // Hız sınırı aşıldı.
 TOO_MANY_ATTEMPTS:'Çok fazla giriş denemesi yapıldı. 15 dakika sonra tekrar deneyin.',
 // Çerez yok.
 SESSION_REQUIRED:'Oturum bulunamadı. Yeniden giriş yapın. Çerezler engelleniyorsa sistem yöneticinize bildirin.',
 // Oturum süresi doldu / iptal edildi.
 SESSION_EXPIRED:'Oturumunuz sona erdi. Yeniden giriş yapın.',
 // İzin yok.
 FORBIDDEN:'Bu işlem için yetkiniz bulunmuyor.',
 // Origin/başlık kontrolü başarısız.
 CSRF_REJECTED:'Site adresi doğrulanamadı. Sistem yöneticiniz bağlantı ayarlarını kontrol etmeli.',
 // Backend'de auth yapılandırılmamış.
 AUTH_NOT_CONFIGURED:'Giriş hizmeti henüz yapılandırılmadı. Sistem yöneticinize bildirin.',
 // Liste süzgeci geçersiz (bilinmeyen alan, hatalı tarih vb.).
 INVALID_FILTER:'Süzgeç değerlerini kontrol edin.',
 // Kayıt bulunamadı.
 NOT_FOUND:'Kayıt bulunamadı.',
// Mesaj tablosu sonu.
};
// Backend'e istek atar; başarılıysa JSON verisini, hatalıysa Türkçe mesajlı Error fırlatır.
export async function api(path,{method='GET',body}={}) {
 // API adresi yoksa istek atılmaz.
 if(!base)throw new Error('Uygulamanın API adresi ayarlanmamış. Sistem yöneticinize bildirin.');
 // Sunucu yanıtı.
 let response;
 // Ağ hatası yakalanır.
 try{
  // Çerezler gönderilir (credentials), CSRF başlığı eklenir, gövde varsa JSON tipi belirtilir.
  response=await fetch(base+path,{method,credentials:'include',headers:{'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{})},
   // Gövde JSON'a çevrilir; 30 sn'de yanıt gelmezse istek iptal edilir.
   body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(30000)});
 // Sunucuya ulaşılamadı veya zaman aşımı.
 }catch{throw new Error('Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.');}
 // 204 İçerik Yok (ör. çıkış) → null.
 if(response.status===204)return null;
 // Yanıt gövdesi.
 let data;
 // JSON olmayan yanıt (ör. proxy hata sayfası) anlaşılır mesaja çevrilir.
 try{data=await response.json();}catch{throw new Error('Sunucudan beklenmeyen yanıt alındı.');}
 // Başarısız durum kodunda Türkçe mesajlı ve HTTP kodlu hata fırlatılır.
 if(!response.ok){const error=new Error(messages[data.error]||'İşlem tamamlanamadı. Lütfen tekrar deneyin.');error.status=response.status;throw error;}
 // Başarılı veri döner.
 return data;
// api sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / API istemcisi (backend ile tek iletişim noktası).
 * Tüm ekranlar backend'e yalnız bu fonksiyonla istek atar. Görevleri: API adresini belirlemek (VITE_API_BASE_URL veya
 * geliştirmede localhost:3000), oturum çerezini göndermek (credentials: include), CSRF için X-ERP-Request başlığını eklemek,
 * 30 sn zaman aşımı uygulamak ve backend hata kodlarını kullanıcıya gösterilecek Türkçe mesajlara çevirmek.
 * Hata nesnesi HTTP kodunu (error.status) taşır; ekranlar 401'de giriş ekranına dönmek gibi kararları buna göre verir.
 * Yeni bir backend hata kodu eklendiğinde Türkçe karşılığı buraya yazılmalıdır.
 */
