// DB erişim katmanı.
import { createSalesRepository } from './repository.js';
// İş kuralları.
import { createSalesService } from './service.js';
// HTTP işleyicileri.
import { createSalesController } from './controller.js';
// Route tanımları.
import { createSalesRouter } from './routes.js';
// Cari taraf işlemleri (accounting public index).
import { buildPartyOperations } from '../accounting/index.js';
// Uç izinleri.
export { SALES_PERMISSIONS } from './policies.js';
// Kod yardımcıları (ekran ve testler).
export { customerCodePrefix,customerCodeCandidates,formatCustomerCode } from './schemas.js';
// notifications modülü için: zildeki uyarılar (K-134; salt okuma).
export { createSalesAlerts as buildSalesAlerts } from './alerts.js';
// search modülü için: genel arama (K-135; salt okuma).
export { createSalesSearch as buildSalesSearch } from './search.js';
// reports modülü için: standart rapor (K-137; salt okuma).
export { deliveryReport } from './report.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// Katmanları bağlayıp hazır Express router döndürür.
// Teklif katmanları ve firma profili okuyucusu (settings).
import { createQuotesRepository } from './quotes.repository.js';
import { createQuotesService } from './quotes.service.js';
import { createQuoteMailRepository } from './quote-mail.repository.js';
import { createQuoteMailService } from './quote-mail.service.js';
import { createBrevoProvider } from '../../core/mail/index.js';
import { buildCompanyProfileReader,buildProcessTypeReader,buildDefinitionReaders } from '../settings/index.js';
// Sipariş katmanları ve production işlemleri (parça kartı, iş emri).
import { createOrdersRepository } from './orders.repository.js';
import { createOrdersService } from './orders.service.js';
import { buildProductionOperations,buildShippingOperations } from '../production/index.js';
// Müşteri iadesi (K-115): UYG quality'den, personel kaydı users'tan.
import { createReturns } from './returns.js';
import { buildNonconformanceOperations } from '../quality/index.js';
import { buildStaffAccountReader } from '../users/index.js';
// Sevkiyat (Adım 12).
import { createShipments } from './shipments.js';
// Sevkiyat FAI kapısı (quality, K-107).
import { buildFaiGate,buildSuspectMaterialGate,buildObjectiveChecks } from '../quality/index.js';
export { formatShipmentNumber,formatCocNumber,SHIPMENT_STATUSES } from './shipments.js';
export { formatReturnNumber,RETURN_STATUSES,returnCreateInput,returnReceiveInput,returnCancelInput,presentReturn } from './returns.js';
export { formatQuoteNumber,displayQuoteNumber,paymentTermsText } from './quotes.schemas.js';
export function buildSalesRouter({db,guard,authenticate,requirePermission,mailConfig,mailProvider}) {
 // Taraf işlemleri aynı DB bağlantısıyla.
 const repository=createSalesRepository(db), parties=buildPartyOperations(db);
 const service=createSalesService(repository,{parties});
 // Teklif: müşteri okuma sales repository'sinden, firma profili settings'ten (çağıranın transaction'ında).
 const quoteRepository=createQuotesRepository(db),mailRepository=createQuoteMailRepository(db);
 const quotes=createQuotesService(quoteRepository,{parties,companyProfile:buildCompanyProfileReader(db),
  customers:{get:(id,transaction)=>repository.getCustomer(id,transaction)},materialPrices:buildDefinitionReaders(db).materialPrices,mailDeliveryGuard:mailRepository.unresolved});
 // Ara katmanlar auth modülünden.
 const orders=createOrdersService(createOrdersRepository(db),{production:buildProductionOperations(db),processTypes:buildProcessTypeReader(db),
  parties,companyProfile:buildCompanyProfileReader(db)});
 // Denetimde reddedilen adet için UYG (quality) ve kaydedenin personeli (users), K-122.
 const shipments=createShipments(db,{production:buildShippingOperations(db),companyProfile:buildCompanyProfileReader(db),fai:buildFaiGate(db),suspectMaterial:buildSuspectMaterialGate(db),
  nonconformances:buildNonconformanceOperations(db),staffAccounts:buildStaffAccountReader(db),objectives:buildObjectiveChecks(db)});
 const quoteMail=createQuoteMailService(mailRepository,{quotes:quoteRepository,provider:mailProvider??createBrevoProvider(mailConfig),logoUrl:mailConfig?.logoUrl||null});
 const returns=createReturns(db,{production:buildShippingOperations(db),nonconformances:buildNonconformanceOperations(db),staffAccounts:buildStaffAccountReader(db)});
 return createSalesRouter(createSalesController(service,quotes,orders,shipments,quoteMail,returns),{guard,authenticate,requirePermission});
// buildSalesRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / public arayüz. Durum: customers ve customer-requirements UYGULANDI (Adım 07); quotes (Adım 08, K-031);
 * orders (Adım 09: tekliften sipariş, onayda parça kartı ve iş emri production işlemleriyle). shipments (Adım 12: sevkiyat, COC, denetim) UYGULANDI; returns UYGULANDI (K-115: müşteri iadesi, UYG ile kalite kararı). Cari tarafı accounting modülünün public index'i üzerinden yazılır.
 */
