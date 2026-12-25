// Tezgâh bakımı (Adım 23, K-106).
import { createMaintenance,createMaintenanceGuard } from './maintenance.js';
// Çalışma takvimi (Adım 25, K-108).
import { createCalendars,createScheduleInputs } from './calendars.js';
export { weekInput,exceptionInput,exceptionRemoveInput,MAX_SHIFTS } from './calendars.js';
export { MAINTENANCE_KINDS,MAINTENANCE_STATUSES,DUE_SOON_DAYS,formatMaintenanceNumber,addDays,dueState,blocksMachine,
 planCreateInput,planUpdateInput,orderCreateInput,orderCompleteInput,orderCancelInput } from './maintenance.js';
// HTTP işleyicileri ve route'lar.
import { createMachinesController } from './controller.js';
import { createMachinesRouter } from './routes.js';
// Uç izinleri.
export { MACHINES_PERMISSIONS } from './policies.js';
// notifications modülü için: zildeki uyarılar (K-134; salt okuma).
export { createMachineAlerts as buildMachineAlerts } from './alerts.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// production modülü için: atölyede tezgâh kilidi (çağıranın transaction'ında; bakımdaki tezgâhta başlatma / yeni ayar 409).
export const buildMaintenanceGuard=db=>createMaintenanceGuard(db);
// production modülü için: çizelge girdisi (takvim + bakım engelleri; çağıranın transaction'ında).
export const buildScheduleInputs=db=>createScheduleInputs(db);
// Katmanları bağlayıp hazır Express router döndürür.
export function buildMachinesRouter({db,guard,authenticate,requirePermission}) {
 return createMachinesRouter(createMachinesController(createMaintenance(db),createCalendars(db)),{guard,authenticate,requirePermission});
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: machines modülü / public arayüz (modülün tek giriş kapısı) — tezgâh bakımı.
 * Durum: bakım planı ve bakım / arıza emri UYGULANDI (Adım 23, K-106); firma takvimi UYGULANDI (Adım 25, K-108). Makine ve tezgâh grubu tanımları settings modülündedir.
 * Diğer modüller bakıma yalnız buradan erişir: production modülü atölyede buildMaintenanceGuard ile tezgâhın bakımda olmadığını denetler.
 */
