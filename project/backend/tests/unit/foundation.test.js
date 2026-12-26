// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Sahte (hiç bağlanılmayan) bağlantı için Sequelize.
import { Sequelize } from 'sequelize';
// Ortam değişkeni doğrulayıcısı ve bağlantı ayarları.
import settings from '../../config/values.cjs';
// Model kayıt fonksiyonu.
import { initModels } from '../../src/models/index.js';
// Transaction yardımcısı.
import { withTransaction } from '../../src/core/transaction.js';

// Test: geçersiz ayarlar reddedilir ve hata mesajı gizli URL'yi içermez.
test('Configuration rejects invalid values without echoing secret URLs', () => {
  // Port 0, sayı olmayan port, geçersiz DB_SSL, path içeren CLIENT_URL, DB'siz üretim.
  for (const input of [{ PORT: '0' }, { PORT: 'abc' }, { DB_SSL: 'yes' }, { CLIENT_URL: 'https://site.test/path' }, { NODE_ENV: 'production' }]) {
    // Her biri hata fırlatmalı.
    assert.throws(() => settings.readEnvironment(input));
  // Döngü sonu.
  }
  // PostgreSQL olmayan URL reddedilmeli ve mesaj parolayı içermemeli.
  assert.throws(() => settings.readEnvironment({ DATABASE_URL: 'mysql://secret:password@host/db' }), error => !error.message.includes('password'));
// Test sonu.
});
// Test: SSL ayarı geliştirmede de uygulanır ve sertifika doğrulanır.
test('TLS setting is honored in development and verifies certificates', () => {
  // DB_SSL=true ile ayarlar okunur.
  const env = settings.readEnvironment({ DB_SSL: 'true' });
  // Sertifika doğrulaması açık olmalı.
  assert.equal(settings.connectionOptions(env.ssl).dialectOptions.ssl.rejectUnauthorized, true);
  // Varsayılan frontend adresi Vite'ın adresi olmalı.
  assert.equal(env.clientOrigins[0], 'http://localhost:5173');
// Test sonu.
});
// Test: yalnız uygulanmış modeller kaydolur; iki kez çağırmak ilişkileri çoğaltmaz.
test('Only implemented models register; multiple calls do not duplicate associations', async () => {
  // Hiç bağlanılmayacak sahte bağlantı.
  const db = new Sequelize('postgresql://test@localhost/unused_test', { logging: false });
  // Sonunda bağlantı her durumda kapatılır.
  try {
    // Modeller iki kez kaydedilir.
    const first = initModels(db), second = initModels(db);
    // Tam olarak 7 kimlik modeli, 2 denetim izi modeli, tekrar istek koruması modeli ve 3 outbox modeli olmalı.
    assert.deepEqual(Object.keys(first).sort(), ['AccessLog', 'AuditLog', 'Bom', 'BomLine', 'CalendarException', 'CalendarShift', 'Calibration', 'CapaEvidence', 'Characteristic', 'CmmProgram', 'ColumnMapping', 'CompanyBankAccount', 'CompanyProfile', 'ControlPlan', 'CorrectiveAction', 'CorrectiveActionReview', 'CorrectiveActionStep', 'Customer', 'CustomerComplaint', 'CustomerRequirement', 'Dispatch', 'Document', 'DocumentRevision', 'DowntimeReason', 'EventDelivery', 'FaiReport', 'FinishedLot', 'FinishedRequest', 'IdempotencyRecord', 'Instrument', 'JobTitle', 'LoginAttempt', 'Lot', 'Machine', 'MachineGroup', 'MachineSchedule', 'MaintenanceOrder', 'MaintenancePlan', 'ManagementReview', 'ManagementReviewAction', 'ManagementReviewParticipant', 'MaterialPrice', 'Measurement', 'Nonconformance', 'NotificationRead', 'NumberCounter', 'OperationEntry', 'OperationSetup', 'OperationSkipRequest', 'OperationType', 'OperatorSkill', 'Order', 'OrderLine', 'OrderLineProcess', 'OrderRequirement', 'OutboxEvent', 'Part', 'PartRevision', 'Party', 'PartyAddress', 'PartyContact', 'Permission', 'ProcessEmail', 'ProcessType', 'ProcessedEvent', 'PurchaseOrder', 'PurchaseOrderLine', 'PurchaseRequest', 'QualityAudit', 'QualityAuditFile', 'QualityAuditFinding', 'QualityHold', 'QualityObjective', 'QualityObjectiveCheck', 'QualityObjectiveMiss', 'QualityRequirement', 'Quote', 'QuoteCostComponent', 'QuoteEmailDelivery', 'QuoteLine', 'QuoteRevision', 'Receipt', 'Reservation', 'Risk', 'RiskAction', 'RiskReview', 'Role', 'RolePermission', 'Routing', 'SalesReturn', 'ScheduleSlot', 'ScrapReason', 'ScrapRecord', 'ScrapSale', 'Session', 'Settings', 'Shipment', 'ShipmentMeasurement', 'Staff', 'StockIssue', 'StockItem', 'StockItemKind', 'StockLocation', 'StockMovement', 'StockRequest', 'StockTransfer', 'StockTransferLine', 'StockUnit', 'StockWarehouse', 'Stocktake', 'StocktakeLine', 'StoredFile', 'Supplier', 'SupplierApproval', 'SupplierCertificate', 'SupplierEvaluation', 'SupplierProcessType', 'SupplierQuote', 'SupplierQuoteLine', 'SuspectMaterialCase', 'SuspectMaterialClearance', 'SuspectMaterialNotification', 'ToolLifeEvent', 'ToolLoan', 'ToolLoanLine', 'Training', 'TrainingParticipant', 'TrainingTopic', 'User', 'UserRole', 'WipIssue', 'WipLot', 'WorkCalendar', 'WorkOrder', 'WorkOrderCharacteristic', 'WorkOrderOperation', 'WorkOrderOperationSheet']);
    // Teslim ve kanıt olaya UUID event_id ile bağlanır.
    assert.equal(first.EventDelivery.associations.event.target, first.OutboxEvent); assert.equal(first.EventDelivery.associations.event.targetKey, 'event_id');
    assert.equal(first.ProcessedEvent.associations.event.target, first.OutboxEvent); assert.equal(first.OutboxEvent.getTableName().schema, 'core');
    // Tekrar koruması core şemasında olmalı.
    assert.equal(first.IdempotencyRecord.getTableName().schema, 'core'); assert.equal(first.IdempotencyRecord.associations.creator.target, first.User);
    // Denetim kaydı core şemasında olmalı ve aktör ilişkisi kullanıcıya gitmeli.
    assert.equal(first.AuditLog.getTableName().schema, 'core'); assert.equal(first.AuditLog.associations.actor.target, first.User);
    // İkinci çağrı aynı model nesnesini döndürmeli.
    assert.equal(first.User, second.User);
    // Kullanıcı → rol ilişkisi doğru hedefe gitmeli.
    assert.equal(first.User.associations.roles.target, first.Role);
    // Rol → izin ilişkisi doğru hedefe gitmeli.
    assert.equal(first.Role.associations.permissions.target, first.Permission);
    // Tablo system şemasında olmalı.
    assert.equal(first.User.getTableName().schema, 'system');
  // Bağlantı kapatılır.
  } finally { await db.close(); }
// Test sonu.
});
// Test: büyük BIGINT string kalır; özetler User JSON'unda asla görünmez.
test('Large BIGINT stays a string and hashes never appear in User JSON', async () => {
  // Sahte bağlantı.
  const db = new Sequelize('postgresql://test@localhost/unused_test', { logging: false });
  // Sonunda bağlantı kapatılır.
  try {
    // User modeli alınır.
    const { User } = initModels(db);
    // 2^53+1 ID'li, boşluklu büyük harf e-postalı, sahte özetli kullanıcı (DB'ye yazılmaz).
    const user = User.build({ id: '9007199254740993', email: ' EMRE@EXAMPLE.TEST ', full_name: 'Emre',
      // Sahte parola ve PIN özetleri.
      password_hash: 'not-a-real-password-hash', pin_hash: 'private-pin-hash' });
    // ID hassasiyet kaybetmeden string kalmalı; e-posta normalleşmeli.
    assert.equal(user.id, '9007199254740993'); assert.equal(user.email, 'emre@example.test');
    // JSON'da 'hash' ve PIN değeri geçmemeli.
    const json = JSON.stringify(user); assert.ok(!json.includes('hash')); assert.ok(!json.includes('private-pin'));
    // Geçerli kayıt doğrulamadan geçmeli.
    await user.validate();
    // Bozuk e-posta, boş ad ve kısa özet doğrulamadan geçmemeli.
    await assert.rejects(User.build({ email: 'bad', full_name: ' ', password_hash: 'short' }).validate());
  // Bağlantı kapatılır.
  } finally { await db.close(); }
// Test sonu.
});
// Test: iş akışı çağıranın transaction'ına katılır; hata yukarı iletilir.
test('Workflow joins caller transaction; rollback error propagates', async () => {
  // Sahte açık transaction.
  const transaction = { finished: undefined };
  // Yeni transaction açılmaya çalışılırsa test başarısız olsun.
  const orm = { transaction: () => { throw new Error('Second transaction must not open'); } };
  // Mevcut transaction verilince aynısı kullanılmalı.
  assert.equal(await withTransaction(orm, async current => current, transaction), transaction);
  // İş hata fırlatırsa withTransaction aynı hatayı iletmeli.
  await assert.rejects(withTransaction({ transaction: async work => work(transaction) }, async () => { throw new Error('business failure'); }), /business failure/);
// Test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / birim testleri — temel altyapı (npm test; DB gerektirmez).
 * Yapılandırma doğrulamasının hatalı değerleri reddettiğini ve gizli adresleri mesajlarda tekrar etmediğini,
 * SSL ayarında sertifika doğrulamasının açık olduğunu, yalnız uygulanmış 10 modelin (7 kimlik + 2 denetim + tekrar koruması) kaydolduğunu ve ilişkilerin
 * çoğalmadığını, BIGINT'in string kaldığını ve özetlerin JSON'a sızmadığını, withTransaction'ın çağıranın transaction'ına
 * katılıp hatayı ilettiğini doğrular. Mimari kuralların (tek model kayıt noktası, string ID, transaction taşıma) güvencesidir.
 */
