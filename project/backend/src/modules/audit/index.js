// DB okuma katmanını kuran fonksiyon.
import { createAuditRepository } from './repository.js';
// Okuma kurallarını içeren servis.
import { createAuditService } from './service.js';
// HTTP işleyicileri.
import { createAuditController } from './controller.js';
// Route tanımları.
import { createAuditRouter } from './routes.js';
// Denetim izi yazıcıları: diğer modüller iş transaction'ında bunları kullanır.
export { appendAudit,appendAccess } from '../../core/audit/append.js';
// Endpoint izin kodları.
export { AUDIT_PERMISSIONS } from './policies.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// Katmanları birbirine bağlayıp hazır bir Express router döndürür: repository → service → controller → router.
export function buildAuditRouter({db,guard,authenticate,requirePermission}) {
 // CSRF, oturum ve izin ara katmanları auth modülünden enjekte edilir (modüller arası döngüsel import yok).
 return createAuditRouter(createAuditController(createAuditService(createAuditRepository(db))),{guard,authenticate,requirePermission});
// buildAuditRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: audit modülü / public arayüz (modülün tek giriş kapısı) — Değişiklik ve hassas okuma izi.
 * Mimari kural: modüller arası erişim yalnız public index.js üzerinden. Diğer modüller veri değiştirirken appendAudit,
 * hassas okumada appendAccess fonksiyonunu kendi transaction'larıyla çağırır.
 * buildAuditRouter okuma API'sini kurar; app.js onu /api/v1/audit altına bağlar. Auth ara katmanları parametre olarak
 * verilir, böylece audit modülü auth'u import etmez ve test edilirken sahteleriyle kurulabilir.
 * Tablolar "core" şemasındadır: core.audit_logs, core.access_logs (migration 20261030000100).
 */
