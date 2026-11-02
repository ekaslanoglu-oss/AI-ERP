// Backend'e istek atan ortak yardımcı.
import { api } from '../../lib/api.js';
// Oturumdaki kullanıcının kendi parolasını değiştirmesi: {user}. Başarıda diğer cihazlardaki oturumlar kapanır.
export const changeOwnPassword=(currentPassword,newPassword)=>api('/auth/password/change',{method:'POST',body:{current_password:currentPassword,new_password:newPassword}});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / auth özelliği — HTTP çağrıları. Backend kontrolünün yerine geçmez.
 * Giriş/çıkış/me çağrıları şimdilik App.jsx'tedir; parola değiştirme bu dosyadan yapılır. Parola tarayıcıda saklanmaz.
 * Diğer oturum işlemleri (oturum listesi, MFA, e-postayla sıfırlama) PLANLANDI.
 */
