// Ekran görünürlüğü için izin kodları (backend contract.json ile aynı).
export const AUDIT_PERMISSIONS=Object.freeze({auditLogsRead:'audit.audit-logs.read',accessLogsRead:'audit.access-logs.read'});
// Kullanıcı denetim kayıtları ekranını görebilir mi? (yalnız arayüz; asıl denetim backend'de)
export const canReadAuditLogs=user=>user.permissions.includes(AUDIT_PERMISSIONS.auditLogsRead);
// Kullanıcı hassas okuma kayıtları ekranını görebilir mi?
export const canReadAccessLogs=user=>user.permissions.includes(AUDIT_PERMISSIONS.accessLogsRead);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / audit özelliği — ekran eylemi görünürlüğü.
 * Menü düğmelerini izne göre göstermek/gizlemek içindir; backend kontrolünün yerine geçmez. İzni olmayan kullanıcı
 * adresi elle çağırsa da backend 403 döner.
 */
