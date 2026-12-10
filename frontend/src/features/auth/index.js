// Kendi parolasını değiştirme formu (zorunlu ve isteğe bağlı kullanım).
export { default as ChangePasswordForm } from './pages/change-password.page.jsx';
// Özellik durumu: parola değiştirme uygulandı; oturum listesi, MFA ve e-postayla sıfırlama PLANLANDI.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / auth özelliği — dışa açık arayüz. App.jsx parola değiştirme formunu buradan alır.
 * Giriş ekranı ve oturum kontrolü şimdilik App.jsx'tedir. sessions/mfa/passwords sayfaları taslaktır.
 */
