// Oturum modeli tanımı.
import { defineModel as defineSession } from './system-sessions.model.js';
// Giriş denemesi (hız sınırı) modeli tanımı.
import { defineModel as defineLoginAttempt } from './system-login-attempts.model.js';
// Kullanıcı modeli tanımı.
import { defineModel as defineUser } from './system-users.model.js';
// Rol modeli tanımı.
import { defineModel as defineRole } from './system-roles.model.js';
// İzin modeli tanımı.
import { defineModel as definePermission } from './system-permissions.model.js';
// Kullanıcı-rol ara tablosu modeli.
import { defineModel as defineUserRole } from './system-user-roles.model.js';
// Rol-izin ara tablosu modeli.
import { defineModel as defineRolePermission } from './system-role-permissions.model.js';
// Değişiklik denetim izi modeli.
import { defineModel as defineAuditLog } from './core-audit-logs.model.js';
// Hassas okuma izi modeli.
import { defineModel as defineAccessLog } from './core-access-logs.model.js';
// Tekrar istek koruması modeli.
import { defineModel as defineIdempotencyRecord } from './core-idempotency-records.model.js';
// Outbox olay, teslim ve işlenme kanıtı modelleri.
import { defineModel as defineOutboxEvent } from './core-outbox-events.model.js';
import { defineModel as defineEventDelivery } from './core-event-deliveries.model.js';
import { defineModel as defineProcessedEvent } from './core-processed-events.model.js';
// Model ilişkilerini kaydeden fonksiyon.
import { registerAssociations } from './associations.js';
// Tüm uygulanmış modelleri verilen bağlantıya kaydeder ve döndürür.
export function initModels(sequelize) {
  // Bağlantı nesnesi zorunlu.
  if (!sequelize) throw new TypeError('Sequelize instance gerekli.');
  // Modeller kısa adlarıyla tek nesnede toplanır.
  const models = {
    // system.sessions tablosu.
    Session: defineSession(sequelize),
    // system.login_attempts tablosu.
    LoginAttempt: defineLoginAttempt(sequelize),
    // system.users tablosu.
    User: defineUser(sequelize),
    // system.roles tablosu.
    Role: defineRole(sequelize),
    // system.permissions tablosu.
    Permission: definePermission(sequelize),
    // system.user_roles tablosu.
    UserRole: defineUserRole(sequelize),
    // system.role_permissions tablosu.
    RolePermission: defineRolePermission(sequelize),
    // core.audit_logs tablosu.
    AuditLog: defineAuditLog(sequelize),
    // core.access_logs tablosu.
    AccessLog: defineAccessLog(sequelize),
    // core.idempotency_records tablosu.
    IdempotencyRecord: defineIdempotencyRecord(sequelize),
    // core.outbox_events, core.event_deliveries, core.processed_events tabloları.
    OutboxEvent: defineOutboxEvent(sequelize),
    EventDelivery: defineEventDelivery(sequelize),
    ProcessedEvent: defineProcessedEvent(sequelize),
  // Model listesi sonu.
  };
  // Modeller arası ilişkiler kurulur.
  registerAssociations(models);
  // Model listesi değiştirilemez olarak döner.
  return Object.freeze(models);
// initModels sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / merkezi model kayıt noktası.
 * Mimari kural: "src/models merkezi". Uygulamanın kullandığı tüm modeller yalnız buradan kaydedilir ve tek bir
 * dondurulmuş nesne olarak döner; modüller modelleri bu nesne üzerinden alır.
 * Şu an 7 kimlik modeli (system şeması), 2 denetim izi modeli, tekrar istek koruması modeli ve 3 outbox modeli (core şeması) uygulanmıştır; diğer tablolar *.model.js dosyalarında
 * TASARIM_ADAYI olarak durur ve buraya eklenmez. Yeni bir model, migration'ı yazıldığında buraya ve associations.js'e eklenir.
 * initModels DB bağlantısı açmaz, tablo oluşturmaz; yalnız tanımları bağlantıya kaydeder.
 */
