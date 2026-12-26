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
// Numara sayacı, cari (taraf, adres, yetkili) ve müşteri modelleri.
import { defineModel as defineNumberCounter } from './core-number-counters.model.js';
import { defineModel as defineParty } from './accounting-parties.model.js';
import { defineModel as definePartyAddress } from './accounting-party-addresses.model.js';
import { defineModel as definePartyContact } from './accounting-party-contacts.model.js';
import { defineModel as defineCustomer } from './sales-customers.model.js';
import { defineModel as defineCustomerRequirement } from './sales-customer-requirements.model.js';
// Teklif (Adım 08): firma profili, banka hesapları, teklif, kalem, maliyet satırı, dondurulmuş sürüm.
import { defineModel as defineCompanyProfile } from './core-company-profile.model.js';
import { defineModel as defineSettings } from './core-settings.model.js';
import { defineModel as defineCompanyBankAccount } from './core-company-bank-accounts.model.js';
import { defineModel as defineQuote } from './sales-quotes.model.js';
import { defineModel as defineQuoteLine } from './sales-quote-lines.model.js';
import { defineModel as defineQuoteCostComponent } from './sales-quote-cost-components.model.js';
import { defineModel as defineQuoteEmailDelivery } from './sales-quote-email-deliveries.model.js';
import { defineModel as defineQuoteRevision } from './sales-quote-revisions.model.js';
// Sipariş ve iş emri açılışı (Adım 09): dış proses türü, parça, revizyon, sipariş, kalem, kalem dış prosesi, iş emri.
import { defineModel as defineProcessType } from './external-process-types.model.js';
import { defineModel as definePart } from './production-parts.model.js';
import { defineModel as definePartRevision } from './production-part-revisions.model.js';
import { defineModel as defineOrder } from './sales-orders.model.js';
import { defineModel as defineOrderLine } from './sales-order-lines.model.js';
import { defineModel as defineOrderLineProcess } from './sales-order-line-processes.model.js';
import { defineModel as defineWorkOrder } from './production-work-orders.model.js';
// İş emri hazırlığı ve tanımlar (Adım 10): tezgâh grubu, makine, işlem türü, görev, personel, işlem sırası, operasyon föyü.
import { defineModel as defineMachineGroup } from './system-machine-groups.model.js';
import { defineModel as defineMachine } from './system-machines.model.js';
import { defineModel as defineOperationType } from './production-operation-types.model.js';
import { defineModel as defineJobTitle } from './system-job-titles.model.js';
import { defineModel as defineStaff } from './system-staff.model.js';
import { defineModel as defineWorkOrderOperation } from './production-work-order-operations.model.js';
import { defineModel as defineWorkOrderOperationSheet } from './production-work-order-operation-sheets.model.js';
// Atölye takibi ve kalite (Adım 11, migration 20261114000100).
import { defineModel as defineWorkOrderCharacteristic } from './production-work-order-characteristics.model.js';
import { defineModel as defineOperationSetup } from './production-operation-setups.model.js';
import { defineModel as defineOperationEntry } from './production-operation-entries.model.js';
import { defineModel as defineMeasurement } from './quality-measurements.model.js';
import { defineModel as defineNonconformance } from './quality-nonconformances.model.js';
import { defineModel as defineShipment } from './sales-shipments.model.js';
// Sevkiyat denetim ölçüleri (migration 20261221000100, K-122).
import { defineModel as defineShipmentMeasurement } from './sales-shipment-measurements.model.js';
// Tedarikçi, dış proses gönderimi ve dönüş / GKK (migration 20261124000100).
import { defineModel as defineSupplier } from './purchasing-suppliers.model.js';
import { defineModel as defineSupplierProcessType } from './purchasing-supplier-process-types.model.js';
import { defineModel as definePurchaseRequest } from './purchasing-requests.model.js';
import { defineModel as definePurchaseOrder } from './purchasing-orders.model.js';
import { defineModel as defineQualityRequirement } from './purchasing-quality-requirements.model.js';
import { defineModel as defineOrderRequirement } from './purchasing-order-requirements.model.js';
import { defineModel as definePurchaseOrderLine } from './purchasing-order-lines.model.js';
import { defineModel as defineSupplierEvaluation } from './purchasing-supplier-evaluations.model.js';
import { defineModel as defineSupplierCertificate } from './purchasing-supplier-certificates.model.js';
// Tedarikçi teklifi (migration 20261218000100).
import { defineModel as defineSupplierQuote } from './purchasing-supplier-quotes.model.js';
import { defineModel as defineSupplierQuoteLine } from './purchasing-supplier-quote-lines.model.js';
// Tedarikçi proses onayı (migration 20261218000200).
import { defineModel as defineSupplierApproval } from './purchasing-supplier-approvals.model.js';
import { defineModel as defineProcessEmail } from './external-process-emails.model.js';
import { defineModel as defineSalesReturn } from './sales-returns.model.js';
import { defineModel as defineRouting } from './production-routings.model.js';
import { defineModel as defineBom } from './production-boms.model.js';
import { defineModel as defineBomLine } from './production-bom-lines.model.js';
import { defineModel as defineOperatorSkill } from './system-operator-skills.model.js';
import { defineModel as defineTrainingTopic } from './system-training-topics.model.js';
import { defineModel as defineTraining } from './system-trainings.model.js';
import { defineModel as defineTrainingParticipant } from './system-training-participants.model.js';
import { defineModel as defineDowntimeReason } from './system-downtime-reasons.model.js';
import { defineModel as defineScrapReason } from './system-scrap-reasons.model.js';
// Tezgâh bakımı (migration 20261213000100).
import { defineModel as defineMaintenancePlan } from './system-maintenance-plans.model.js';
import { defineModel as defineMaintenanceOrder } from './system-maintenance-orders.model.js';
// FAI raporu (migration 20261213000200).
import { defineModel as defineFaiReport } from './quality-fai-reports.model.js';
// Denetimler (migration 20261219000100).
import { defineModel as defineQualityAudit } from './quality-audits.model.js';
import { defineModel as defineQualityAuditFinding } from './quality-audit-findings.model.js';
// Yönetim gözden geçirmesi (migration 20261222000100, K-123).
import { defineModel as defineManagementReview } from './quality-management-reviews.model.js';
import { defineModel as defineManagementReviewParticipant } from './quality-management-review-participants.model.js';
import { defineModel as defineManagementReviewAction } from './quality-management-review-actions.model.js';
// Kalite hedefleri (migration 20261225000400, K-133).
import { defineModel as defineCustomerComplaint } from './quality-customer-complaints.model.js';
import { defineModel as defineQualityObjective } from './quality-objectives.model.js';
import { defineModel as defineQualityObjectiveCheck } from './quality-objective-checks.model.js';
import { defineModel as defineQualityObjectiveMiss } from './quality-objective-misses.model.js';
// Risk ve fırsat kaydı (migration 20261222000200, K-124).
import { defineModel as defineRisk } from './quality-risks.model.js';
import { defineModel as defineRiskReview } from './quality-risk-reviews.model.js';
import { defineModel as defineRiskAction } from './quality-risk-actions.model.js';
// Hurda kaydı ve satışı (migration 20261222000300, K-125).
import { defineModel as defineScrapRecord } from './quality-scrap-records.model.js';
import { defineModel as defineScrapSale } from './quality-scrap-sales.model.js';
// Şüpheli malzeme (migration 20261224000100, K-128).
import { defineModel as defineSuspectMaterialCase } from './quality-suspect-material-cases.model.js';
import { defineModel as defineSuspectMaterialClearance } from './quality-suspect-material-clearances.model.js';
import { defineModel as defineSuspectMaterialNotification } from './quality-suspect-material-notifications.model.js';
// Dosya ve doküman (migration 20261225000100, K-130).
import { defineModel as defineStoredFile } from './core-files.model.js';
import { defineModel as defineDocument } from './quality-documents.model.js';
import { defineModel as defineFinishedLot } from './stock-finished-lots.model.js';
import { defineModel as defineFinishedRequest } from './stock-finished-requests.model.js';
import { defineModel as defineOperationSkipRequest } from './production-operation-skip-requests.model.js';
import { defineModel as defineNotificationRead } from './core-notification-reads.model.js';
import { defineModel as defineQualityAuditFile } from './quality-audit-files.model.js';
import { defineModel as defineDocumentRevision } from './quality-document-revisions.model.js';
// CMM programları (migration 20261219000200).
import { defineModel as defineCmmProgram } from './quality-cmm-programs.model.js';
// CMM sütun eşleme (migration 20261219000300).
import { defineModel as defineColumnMapping } from './quality-column-mappings.model.js';
// Kalite blokajı (migration 20261219000400).
import { defineModel as defineQualityHold } from './quality-quality-holds.model.js';
// Planlama: takvim ve tezgâh sırası (migration 20261213000300).
import { defineModel as defineWorkCalendar } from './system-work-calendars.model.js';
import { defineModel as defineCalendarShift } from './system-calendar-shifts.model.js';
import { defineModel as defineCalendarException } from './system-calendar-exceptions.model.js';
import { defineModel as defineMachineSchedule } from './production-machine-schedules.model.js';
import { defineModel as defineScheduleSlot } from './production-schedule-slots.model.js';
import { defineModel as defineDispatch } from './external-dispatches.model.js';
import { defineModel as defineReceipt } from './external-receipts.model.js';
// Depo çekirdeği (migration 20261125000100).
import { defineModel as defineStockItem } from './stock-items.model.js';
import { defineModel as defineStockItemKind } from './stock-item-kinds.model.js';
import {defineModel as defineStockUnit} from './stock-units.model.js';
import {defineModel as defineToolLoan} from './stock-tool-loans.model.js';
import {defineModel as defineToolLoanLine} from './stock-tool-loan-lines.model.js';
import {defineModel as defineToolLifeEvent} from './stock-tool-life-events.model.js';
import {defineModel as defineStockWarehouse} from './stock-warehouses.model.js';
import {defineModel as defineStocktake} from './stock-stocktakes.model.js';
import {defineModel as defineStocktakeLine} from './stock-stocktake-lines.model.js';
import {defineModel as defineStockTransfer} from './stock-transfers.model.js';
import {defineModel as defineStockTransferLine} from './stock-transfer-lines.model.js';
import { defineModel as defineStockLocation } from './stock-locations.model.js';
import { defineModel as defineLot } from './stock-lots.model.js';
import { defineModel as defineStockRequest } from './stock-requests.model.js';
import { defineModel as defineReservation } from './stock-reservations.model.js';
import { defineModel as defineStockIssue } from './stock-issues.model.js';
import { defineModel as defineStockMovement } from './stock-movements.model.js';
import { defineModel as defineInstrument } from './stock-instruments.model.js';
import { defineModel as defineCalibration } from './stock-calibrations.model.js';
import { defineModel as defineWipLot } from './stock-wip-lots.model.js';
import { defineModel as defineWipIssue } from './stock-wip-issues.model.js';
// Model ilişkilerini kaydeden fonksiyon.
import { defineModel as defineControlPlan } from './quality-control-plans.model.js';
import { defineModel as defineCharacteristic } from './quality-characteristics.model.js';
// DÖF (CAPA, migration 20261128000300).
import { defineModel as defineCorrectiveAction } from './quality-corrective-actions.model.js';
import { defineModel as defineCorrectiveActionStep } from './quality-corrective-action-steps.model.js';
import { defineModel as defineCapaEvidence } from './quality-capa-evidence.model.js';
import { defineModel as defineCorrectiveActionReview } from './quality-corrective-action-reviews.model.js';
import { defineModel as defineMaterialPrice } from './sales-material-prices.model.js';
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
    // core.number_counters, accounting.parties/party_addresses/party_contacts, sales.customers/customer_requirements.
    NumberCounter: defineNumberCounter(sequelize),
    Party: defineParty(sequelize),
    PartyAddress: definePartyAddress(sequelize),
    PartyContact: definePartyContact(sequelize),
    Customer: defineCustomer(sequelize),
    CustomerRequirement: defineCustomerRequirement(sequelize),
    // core.company_profile/company_bank_accounts, sales.quotes/quote_lines/quote_cost_components/quote_revisions (migration 20261105000100).
    CompanyProfile: defineCompanyProfile(sequelize),
    Settings: defineSettings(sequelize),
    CompanyBankAccount: defineCompanyBankAccount(sequelize),
    Quote: defineQuote(sequelize),
    QuoteLine: defineQuoteLine(sequelize),
    QuoteCostComponent: defineQuoteCostComponent(sequelize),
    QuoteRevision: defineQuoteRevision(sequelize),
    QuoteEmailDelivery: defineQuoteEmailDelivery(sequelize),
    // external.process_types, production.parts/part_revisions/work_orders, sales.orders/order_lines/order_line_processes (migration 20261109000100).
    ProcessType: defineProcessType(sequelize),
    Part: definePart(sequelize),
    PartRevision: definePartRevision(sequelize),
    Order: defineOrder(sequelize),
    OrderLine: defineOrderLine(sequelize),
    OrderLineProcess: defineOrderLineProcess(sequelize),
    WorkOrder: defineWorkOrder(sequelize),
    // system.machine_groups/machines/job_titles/staff, production.operation_types/work_order_operations/work_order_operation_sheets (migration 20261112000100).
    MachineGroup: defineMachineGroup(sequelize),
    Machine: defineMachine(sequelize),
    OperationType: defineOperationType(sequelize),
    JobTitle: defineJobTitle(sequelize),
    Staff: defineStaff(sequelize),
    WorkOrderOperation: defineWorkOrderOperation(sequelize),
    WorkOrderOperationSheet: defineWorkOrderOperationSheet(sequelize),
    // production.work_order_characteristics/operation_setups/operation_entries, quality.measurements/nonconformances (migration 20261114000100).
    WorkOrderCharacteristic: defineWorkOrderCharacteristic(sequelize),
    OperationSetup: defineOperationSetup(sequelize),
    OperationEntry: defineOperationEntry(sequelize),
    Measurement: defineMeasurement(sequelize),
    Nonconformance: defineNonconformance(sequelize),
    // sales.shipments (migration 20261116000400).
    Shipment: defineShipment(sequelize),
    ShipmentMeasurement: defineShipmentMeasurement(sequelize),
    // Tedarikçi ve dış proses (migration 20261124000100).
    Supplier: defineSupplier(sequelize),
    SupplierProcessType: defineSupplierProcessType(sequelize),
    PurchaseRequest: definePurchaseRequest(sequelize),
    // Satın alma siparişi (migration 20261207000100).
    PurchaseOrder: definePurchaseOrder(sequelize),
    PurchaseOrderLine: definePurchaseOrderLine(sequelize),
    QualityRequirement: defineQualityRequirement(sequelize),
    OrderRequirement: defineOrderRequirement(sequelize),
    // Tedarikçi değerlendirme ve sertifikaları (migration 20261208000100).
    SupplierEvaluation: defineSupplierEvaluation(sequelize),
    SupplierCertificate: defineSupplierCertificate(sequelize),
    // Tedarikçi teklifi (migration 20261218000100).
    SupplierQuote: defineSupplierQuote(sequelize),
    SupplierQuoteLine: defineSupplierQuoteLine(sequelize),
    // Tedarikçi proses onayı (migration 20261218000200).
    SupplierApproval: defineSupplierApproval(sequelize),
    ProcessEmail: defineProcessEmail(sequelize),
    SalesReturn: defineSalesReturn(sequelize),
    Routing: defineRouting(sequelize),
    Bom: defineBom(sequelize),
    BomLine: defineBomLine(sequelize),
    OperatorSkill: defineOperatorSkill(sequelize),
    TrainingTopic: defineTrainingTopic(sequelize),
    Training: defineTraining(sequelize),
    TrainingParticipant: defineTrainingParticipant(sequelize),
    DowntimeReason: defineDowntimeReason(sequelize),
    ScrapReason: defineScrapReason(sequelize),
    // Tezgâh bakımı (migration 20261213000100).
    MaintenancePlan: defineMaintenancePlan(sequelize),
    MaintenanceOrder: defineMaintenanceOrder(sequelize),
    // FAI raporu (migration 20261213000200).
    FaiReport: defineFaiReport(sequelize),
    // Denetimler (migration 20261219000100).
    QualityAudit: defineQualityAudit(sequelize),
    QualityAuditFinding: defineQualityAuditFinding(sequelize),
    ManagementReview: defineManagementReview(sequelize),
    ManagementReviewParticipant: defineManagementReviewParticipant(sequelize),
    ManagementReviewAction: defineManagementReviewAction(sequelize),
    CustomerComplaint: defineCustomerComplaint(sequelize),
    QualityObjective: defineQualityObjective(sequelize),
    QualityObjectiveCheck: defineQualityObjectiveCheck(sequelize),
    QualityObjectiveMiss: defineQualityObjectiveMiss(sequelize),
    Risk: defineRisk(sequelize),
    RiskReview: defineRiskReview(sequelize),
    RiskAction: defineRiskAction(sequelize),
    ScrapRecord: defineScrapRecord(sequelize),
    ScrapSale: defineScrapSale(sequelize),
    SuspectMaterialCase: defineSuspectMaterialCase(sequelize),
    SuspectMaterialClearance: defineSuspectMaterialClearance(sequelize),
    SuspectMaterialNotification: defineSuspectMaterialNotification(sequelize),
    StoredFile: defineStoredFile(sequelize),
    Document: defineDocument(sequelize),
    DocumentRevision: defineDocumentRevision(sequelize),
    NotificationRead: defineNotificationRead(sequelize),
    OperationSkipRequest: defineOperationSkipRequest(sequelize),
    QualityAuditFile: defineQualityAuditFile(sequelize),
    FinishedLot: defineFinishedLot(sequelize),
    FinishedRequest: defineFinishedRequest(sequelize),
    // CMM programları (migration 20261219000200).
    CmmProgram: defineCmmProgram(sequelize),
    ColumnMapping: defineColumnMapping(sequelize),
    QualityHold: defineQualityHold(sequelize),
    // Planlama (migration 20261213000300).
    WorkCalendar: defineWorkCalendar(sequelize),
    CalendarShift: defineCalendarShift(sequelize),
    CalendarException: defineCalendarException(sequelize),
    MachineSchedule: defineMachineSchedule(sequelize),
    ScheduleSlot: defineScheduleSlot(sequelize),
    Dispatch: defineDispatch(sequelize),
    Receipt: defineReceipt(sequelize),
    // Depo çekirdeği (migration 20261125000100).
    StockItem: defineStockItem(sequelize),
    StockItemKind: defineStockItemKind(sequelize),
    StockUnit: defineStockUnit(sequelize),
    ToolLoan: defineToolLoan(sequelize),
    ToolLoanLine: defineToolLoanLine(sequelize),
    ToolLifeEvent: defineToolLifeEvent(sequelize),
    StockWarehouse: defineStockWarehouse(sequelize),
    Stocktake: defineStocktake(sequelize),
    StocktakeLine: defineStocktakeLine(sequelize),
    StockTransfer: defineStockTransfer(sequelize),
    StockTransferLine: defineStockTransferLine(sequelize),
    StockLocation: defineStockLocation(sequelize),
    Lot: defineLot(sequelize),
    StockRequest: defineStockRequest(sequelize),
    Reservation: defineReservation(sequelize),
    StockIssue: defineStockIssue(sequelize),
    StockMovement: defineStockMovement(sequelize),
    Instrument: defineInstrument(sequelize),
    Calibration: defineCalibration(sequelize),
    // Yarı mamul depo köprüsü (migration 20261127000100).
    WipLot: defineWipLot(sequelize),
    WipIssue: defineWipIssue(sequelize),
    // Balon listesi (migration 20261128000100).
    ControlPlan: defineControlPlan(sequelize),
    Characteristic: defineCharacteristic(sequelize),
    // DÖF (migration 20261128000300).
    CorrectiveAction: defineCorrectiveAction(sequelize),
    CorrectiveActionStep: defineCorrectiveActionStep(sequelize),
    CapaEvidence: defineCapaEvidence(sequelize),
    CorrectiveActionReview: defineCorrectiveActionReview(sequelize),
    MaterialPrice: defineMaterialPrice(sequelize),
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
 * Şu an 7 kimlik modeli (system şeması), 2 denetim izi modeli, tekrar istek koruması modeli, 3 outbox modeli, numara sayacı (core şeması), 3 cari modeli (accounting), 2 müşteri modeli
 * (sales), teklif modelleri (Adım 08) ve sipariş/parça/iş emri modelleri (Adım 09), tanımlar/personel/işlem sırası modelleri (Adım 10), atölye ve kalite modelleri (Adım 11) uygulanmıştır; diğer tablolar *.model.js dosyalarında
 * TASARIM_ADAYI olarak durur ve buraya eklenmez. Yeni bir model, migration'ı yazıldığında buraya ve associations.js'e eklenir.
 * initModels DB bağlantısı açmaz, tablo oluşturmaz; yalnız tanımları bağlantıya kaydeder.
 */
