// Audit modülünün endpoint izin kodları (contract.json ile aynı).
export const AUDIT_PERMISSIONS=Object.freeze({
 // Değişiklik denetim izini okuma.
 auditLogsRead:'audit.audit-logs.read',
 // Hassas okuma izini okuma.
 accessLogsRead:'audit.access-logs.read',
// İzin kodları sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: audit modülü / yetki politikası.
 * Endpoint izin kodlarını tek yerde tutar; routes.js bunları auth modülünün requirePermission ara katmanıyla uygular.
 * Rol adına göre kısa yol yoktur: system_admin dahil herkes ilgili izin koduna sahip olmalıdır.
 * Kayıt bazlı (satır) kısıtlama henüz yoktur; izinli kullanıcı bütün kayıtları görür. Finans/kişisel alanların ayrıca
 * sınırlandırılması (permissions.md, auditor rolü) ilgili modüller uygulanırken buraya eklenecektir.
 */
