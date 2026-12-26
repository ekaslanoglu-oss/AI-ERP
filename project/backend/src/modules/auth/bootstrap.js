// İstek kimliği verilmezse komut için benzersiz kimlik üretmek.
import { randomUUID } from 'node:crypto';
// Parolayı scrypt ile özetleyen fonksiyon.
import { hashPassword } from './password.js';
// E-postayı doğrulayıp normalleştiren fonksiyon.
import { emailValue } from './schemas.js';
// Denetim izi yazıcısı (kurulum transaction'ında).
import { appendAudit } from '../../core/audit/append.js';
// İlk yönetici rolüne verilen izinler. Denetim ve kullanıcı yönetimi izinleri geçicidir; rol matrisi (Q13) kesinleşince gözden geçirilir.
export const ADMIN_PERMISSIONS=Object.freeze([
 // Yetki kataloğunu görme.
 ['system.permissions.read','Yetki kataloğunu görüntüleme'],
 // Değişiklik denetim izini görme.
 ['audit.audit-logs.read','Denetim kayıtlarını görüntüleme'],
 // Hassas okuma izini görme.
 ['audit.access-logs.read','Hassas okuma kayıtlarını görüntüleme'],
 // Kullanıcı yönetimi (migration 20261102000100 ile aynı kod ve açıklamalar).
 ['users.users.read','Kullanıcıları görüntüleme'],
 ['users.users.create','Kullanıcı oluşturma'],
 ['users.users.update','Kullanıcı bilgilerini ve rollerini güncelleme'],
 ['users.users.deactivate','Kullanıcıyı pasife alma ve yeniden etkinleştirme'],
 ['users.users.reset-password','Kullanıcıya geçici parola verme'],
 // Rol ve izin yönetimi.
 ['users.roles.read','Rolleri görüntüleme'],
 ['users.roles.create','Rol oluşturma'],
 ['users.roles.update','Rol adını ve etkinliğini güncelleme'],
 ['users.roles.assign-permissions','Role izin atama'],
 ['users.permissions.read','İzin kataloğunu görüntüleme'],
 // Olay teslimi yönetimi (migration 20261103000100 ile aynı kod ve açıklamalar).
 ['settings.failed-deliveries.read','Olay teslimlerini ve teslim hatalarını görüntüleme'],
 ['settings.failed-deliveries.retry','Başarısız olay teslimini yeniden başlatma'],
 // Cari ve müşteri (migration 20261104000100 ile aynı kod ve açıklamalar).
 ['accounting.parties.read','Cari (ticari taraf) kayıtlarını görüntüleme'],
 ['accounting.parties.create','Cari (ticari taraf) oluşturma'],
 ['accounting.parties.update','Cari bilgilerini, adreslerini ve yetkililerini güncelleme'],
 ['sales.customers.read','Müşterileri görüntüleme'],
 ['sales.customers.create','Müşteri oluşturma'],
 ['sales.customers.update','Müşteri bilgilerini güncelleme ve pasife alma'],
 ['sales.customer-requirements.read','Müşteri kalite/belge şartlarını görüntüleme'],
 ['sales.customer-requirements.create','Müşteri kalite/belge şartı ekleme'],
 ['sales.customer-requirements.update','Müşteri kalite/belge şartını güncelleme'],
 ['sales.quotes.read','Teklifleri görüntüleme'],
 ['sales.quotes.create','Teklif oluşturma'],
 ['sales.quotes.update','Taslak teklifi düzenleme'],
 ['sales.quotes.revise','Gönderilmiş teklifi revize etme'],
 ['sales.quotes.send','Teklifi müşteriye gönderildi olarak işaretleme ve sürümü dondurma'],
 ['sales.quotes.email','Dondurulmuş teklif sürümünü e-posta ile gönderme ve gönderim geçmişini görme'],
 ['sales.quotes.email.resolve','Belirsiz e-posta sonucunu sağlayıcı kayıtlarıyla manuel mutabakat etme'],
 ['sales.quotes.accept','Teklifin müşteri tarafından kabulünü kaydetme'],
 ['sales.quotes.reject','Teklifin müşteri tarafından reddini kaydetme'],
 ['sales.quotes.cancel','Teklifi iptal etme'],
 ['sales.quotes.costing','Teklif maliyet satırlarını ve kâr oranını görme ve düzenleme'],
 ['settings.company-profile.read','Firma bilgilerini ve banka hesaplarını görüntüleme'],
 ['settings.company-profile.update','Firma bilgilerini ve banka hesaplarını güncelleme'],
 // Sipariş, parça kartı, iş emri, dış proses türü (migration 20261109000100 ile aynı kod ve açıklamalar).
 ['sales.orders.read','Siparişleri görüntüleme'],
 ['sales.orders.create','Kabul edilmiş tekliften sipariş oluşturma'],
 ['sales.orders.update','Sipariş taslağını ve kalem bilgilerini (kafile, malzeme, dış proses) düzenleme'],
 ['sales.orders.confirm','Siparişi onaylama (parça kartı ve iş emirleri açılır)'],
 ['sales.orders.cancel','Siparişi veya sipariş kalemini iptal etme'],
 ['sales.orders.change-due','Sipariş kalemi terminini değiştirme'],
 // Sevkiyat (Adım 12; migration 20261116000400). Kalite onayı (COC) ve denetim sonucu quality.inspections.decide ister.
 ['sales.shipments.read','Sevkiyatları ve COC belgelerini görüntüleme'],
 ['sales.shipments.manage','Sevkiyat hazırlama, sevk etme ve iptal'],
 // Tedarikçi ve dış proses (migration 20261124000100).
 ['purchasing.suppliers.read','Tedarikçileri görüntüleme'],
 ['purchasing.suppliers.create','Tedarikçi kartı açma'],
 ['purchasing.suppliers.update','Tedarikçi kartını güncelleme'],
 ['purchasing.supplier-approvals.approve','Tedarikçi onay durumunu belirleme (onaylı tedarikçi listesi)'],
 ['external.dispatches.read','Dış proses gönderimlerini ve dönüşlerini görüntüleme'],
 ['external.dispatches.close-loss','Dış proses gönderiminde kalan miktarı gerekçeli kayıp olarak kapatma'],
 ['external.dispatches.create','Dış prosese parça gönderme ve gönderim iptali'],
 ['external.receipts.receive','Dış prosesten dönen parçayı kaydetme'],
 ['external.receipts.decide-quality','Dış proses dönüşünde GKK kararı (kabul / ret)'],
 // Depo / stok (migration 20261125000100).
 ['stock.units.read','Birim görüntüleme'],
 ['stock.units.create','Birim oluşturma'],
 ['stock.units.update','Birim düzenleme'],
 ['stock.calibrations.read','Kalibrasyon geçmişini okuma'],
 ['stock.tool-loans.read','Zimmet okuma'],
 ['stock.tool-loans.issue','Takım teslim etme'],
 ['stock.tool-loans.return','Takım iade alma'],
 ['stock.tool-life.read','Takım geçmişi okuma'],
 ['stock.tool-life.record','Takım kullanımı ve bileme kaydı'],
 ['stock.warehouses.read','Depo görüntüleme'],
 ['stock.warehouses.create','Depo oluşturma'],
 ['stock.warehouses.update','Depo güncelleme ve raf bağlama'],
 ['stock.stocktakes.read','Sayım fişi görüntüleme'],
 ['stock.stocktakes.create','Sayım fişi oluşturma'],
 ['stock.stocktakes.count','Sayım fişi sayma'],
 ['stock.stocktakes.approve','Sayım fişi onaylama'],
 ['stock.transfers.read','Transfer fişi görüntüleme'],
 ['stock.transfers.create','Transfer fişi oluşturma'],
 ['stock.transfers.dispatch','Transfer fişi gönderme'],
 ['stock.transfers.receive','Transfer fişi teslim alma'],
 ['stock.items.read','Stok kartlarını, lotları ve hareketleri görüntüleme'],
 ['stock.items.manage','Stok kartı açma ve güncelleme'],
 ['stock.lots.receive','Mal kabul (lot girişi)'],
 ['stock.lots.decide-quality','Gelen malzemede GKK kararı (lot serbest / ret)'],
 ['stock.reservations.reserve','İş emrine malzeme tahsisi ve tahsis iptali'],
 ['stock.issues.issue','Malzeme çıkış fişi ve iade'],
 ['stock.movements.adjust','Sayım düzeltmesi (karşı hareket)'],
 ['stock.reservations.read','İş emri malzemelerini (tahsis ve çıkış) görüntüleme'],
 ['stock.instruments.read','Ölçüm aletlerini ve kalibrasyon durumunu görüntüleme'],
 ['stock.instruments.manage','Ölçüm aleti kartı açma ve güncelleme'],
 ['stock.calibrations.record','Kalibrasyon sonucu kaydetme'],
 ['stock.requests.create','Malzeme çıkış isteği açma ve iptal (planlama)'],
 ['purchasing.requests.read','Satın alma taleplerini görüntüleme'],
 ['purchasing.requests.approve','Satın alma talebini siparişe çevirme ve iptal'],
 // Satın alma siparişi (migration 20261207000100 ile aynı kod ve açıklamalar; K-099).
 ['purchasing.orders.read','Satın alma siparişlerini görüntüleme (fiyatlar dahil)'],
 ['purchasing.orders.create','Satın alma siparişi taslağı açma ve düzenleme'],
 ['purchasing.quality-requirements.manage','Satın alma kalite şartları listesini düzenleme'],
 ['purchasing.orders.approve','Satın alma siparişini onaylama, gönderme ve iptal'],
 // Tedarikçi teklifi (migration 20261218000100 ile aynı kod ve açıklamalar; K-112).
 ['purchasing.supplier-quotes.read','Tedarikçi tekliflerini ve fiyatlarını görüntüleme'],
 ['purchasing.supplier-quotes.create','Tedarikçiden teklif isteme, cevabı (fiyatı) girme ve iptal'],
 ['purchasing.supplier-quotes.select','Tedarikçi teklifini seçip satın alma siparişine çevirme'],
 // Tedarikçi proses onayı (migration 20261218000200 ile aynı kod ve açıklamalar; K-113). Onay / ret: purchasing.supplier-approvals.approve.
 ['purchasing.supplier-approvals.read','Tedarikçi proses onay kayıtlarını görüntüleme'],
 ['purchasing.supplier-approvals.create','Tedarikçi proses onay talebi açma'],
 ['purchasing.supplier-approvals.revoke','Onaylı tedarikçi proses onayını geri alma'],
 ['external.emails.read','Tedarikçiye giden e-posta geçmişini görüntüleme'],
 ['external.emails.send','Sipariş / teklif talebi / dış proses gönderimini tedarikçiye e-postayla gönderme'],
 ['sales.returns.read','Müşteri iadelerini görüntüleme'],
 ['sales.returns.create','Müşteri iadesi kaydı açma ve teslim alınmamış iadeyi iptal etme'],
 ['sales.returns.receive','Müşteri iadesini teslim alma (giriş kalite; UYG açar) ve kapatma'],
 ['production.part-revisions.manage','Parça revizyonu açma, yayınlama ve geçersiz kılma'],
 ['production.routings.manage','Parça revizyonunun standart rotasını kaydetme'],
 ['production.boms.manage','Parça revizyonunun reçetesini (malzeme listesi) kaydetme'],
 ['users.skills.read','Personel yetkinliklerini görüntüleme'],
 ['users.skills.manage','Personel yetkinliği ekleme, güncelleme ve geri alma'],
 ['settings.definitions.read','Duruş ve hurda nedeni listelerini görüntüleme'],
 ['settings.definitions.update','Duruş ve hurda nedeni listelerini düzenleme'],
 // Tedarikçi değerlendirme (migration 20261208000100 ile aynı kod ve açıklamalar; K-100).
 ['purchasing.evaluations.read','Tedarikçi değerlendirmelerini görüntüleme'],
 ['purchasing.evaluations.record','Tedarikçi değerlendirmesi yapma ve tamamlama'],
 // Tezgâh bakımı (K-106; migration 20261213000100 ile aynı kod ve açıklamalar).
 ['machines.maintenance-plans.read','Bakım planlarını ve tezgâh bakım durumunu görüntüleme'],
 ['machines.maintenance-plans.create','Bakım planı oluşturma'],
 ['machines.maintenance-plans.update','Bakım planını güncelleme ve pasife alma'],
 ['machines.maintenance-orders.read','Bakım ve arıza emirlerini görüntüleme'],
 ['machines.maintenance-orders.create','Arıza bildirimi ve planlı bakım emri açma, açık emri iptal etme'],
 ['machines.maintenance-orders.start','Bakım / arıza emrine başlama'],
 ['machines.maintenance-orders.complete','Bakım / arıza emrini yapılan iş ve süreyle tamamlama'],
 ['machines.maintenance-orders.approve','Tamamlanan bakım / arıza emrini onaylama'],
 // FAI raporu (K-107; migration 20261213000200 ile aynı kod ve açıklamalar).
 ['quality.fai-reports.read','İlk ürün muayene raporlarını (FAI) görüntüleme'],
 ['quality.fai-reports.create','FAI raporu açma, düzenleme, sistemden yeniden doldurma ve iptal'],
 ['quality.fai-reports.submit','FAI raporunu hazırlayan olarak imzalayıp onaya gönderme'],
 ['quality.fai-reports.approve','FAI raporunu onaylama veya gerekçeyle taslağa döndürme'],
 ['quality.audits.read','İç ve dış denetimleri görüntüleme'],
 ['quality.audits.create','Denetim planlama, plan bilgisini değiştirme ve iptal etme'],
 ['quality.audits.record-finding','Denetimi yapıldı olarak kaydetme, bulgu girme ve gözlem bulgusunu kapatma'],
 ['quality.audits.close','Bulguları kapanmış denetimi kapatma'],
 ['quality.management-reviews.read','Yönetim gözden geçirmelerini (YGG) görüntüleme'],
 ['quality.management-reviews.create','YGG planlama, plan bilgisini değiştirme ve iptal etme'],
 ['quality.management-reviews.record','YGG\'yi yapıldı olarak kaydetme, yorum ve karar girme, kararı tamamlama'],
 ['quality.management-reviews.close','Kararları tamamlanmış YGG\'yi kapatma'],
 ['quality.scrap.read','Hurda kayıtlarını, satışlarını ve hurda raporunu görüntüleme'],
 ['quality.scrap.manage','Stoktan hurda ayırma, hurda alanına alma, imha kaydı ve maliyet girme'],
 ['quality.scrap.sales','Hurda satışı kaydetme ve iptal etme'],
 ['quality.documents.read','Geçerli dokümanları görüntüleme ve indirme'],
 ['quality.documents.create','Doküman ve yeni revizyon ekleme, düzeltme, gözden geçirme'],
 ['quality.documents.release','Başkasının eklediği doküman revizyonunu onaylama veya reddetme'],
 ['quality.documents.obsolete','Dokümanı yürürlükten kaldırma'],
 ['quality.suspect-material.read','Şüpheli malzeme kayıtlarını görüntüleme'],
 ['quality.suspect-material.create','Şüpheli malzeme kaydı açma ve bildirim yazma'],
 ['quality.suspect-material.decide','Şüpheli malzeme kararı (gerçek / sahte) ve iş emrinin sevk engelini kaldırma'],
 ['quality.objectives.read','Kalite hedeflerini görüntüleme'],
 ['quality.objectives.manage','Kalite hedefi ekleme, düzeltme, sonuç girme, kapatma ve iptal'],
 ['quality.objectives.explain','Tutmayan kalite hedefine neden ve yapılacakları yazma'],
 ['quality.complaints.read','Müşteri şikâyetlerini görüntüleme; sorumlusu olduğu şikâyete karar ve cevap yazma'],
 ['quality.complaints.manage','Müşteri şikâyeti ekleme, düzeltme, sorumlu seçme, karar, cevap, kapatma ve iptal'],
 ['quality.risks.read','Risk ve fırsat kaydını görüntüleme'],
 ['quality.risks.manage','Risk / fırsat ekleme, düzenleme, gözden geçirme ve önlem girme / tamamlama'],
 ['quality.risks.close','Önlemleri tamamlanmış risk / fırsat kaydını kapatma'],
 ['quality.cmm-programs.read','CMM programlarını görüntüleme'],
 ['quality.cmm-programs.manage','CMM programı kaydetme, düzeltme ve geçersiz yapma'],
 ['quality.column-mappings.read','CMM rapor sütun eşleme şablonlarını görüntüleme'],
 ['quality.column-mappings.manage','CMM rapor sütun eşleme şablonu ekleme ve düzenleme'],
 ['quality.holds.read','Kalite blokajlarını görüntüleme'],
 ['quality.holds.create','Kalite blokajı koyma (lot, yarı mamul, sevk edilecek parça)'],
 ['quality.holds.release','Kalite blokajı kararı (serbest / red)'],
 // Planlama (K-108; migration 20261213000300 ile aynı kod ve açıklamalar).
 ['machines.calendars.read','Çalışma takvimini (vardiyalar, tatil ve özel günler) görüntüleme'],
 ['machines.calendars.update','Çalışma takvimini değiştirme: haftalık vardiyalar, tatil ve özel günler'],
 ['production.schedule.read','Tezgâh çizelgesini ve termin riskini görüntüleme'],
 ['production.schedule.update','Tezgâh sırasını elle düzenleme (adımı tezgâha ve sıraya yerleştirme)'],
 ['production.parts.read','Parça kartlarını görüntüleme'],
 ['production.parts.update','Parça kartını düzenleme ve pasife alma'],
 ['production.work-orders.read','İş emirlerini görüntüleme'],
 ['production.work-orders.mark-urgent','İş emrini acil olarak işaretleme'],
 ['settings.process-types.read','Dış proses türlerini görüntüleme'],
 ['settings.process-types.update','Dış proses türü ekleme ve düzenleme'],
 // İş emri hazırlığı, tanımlar ve personel (migration 20261112000100 ile aynı kod ve açıklamalar).
 ['production.work-orders.update','İş emri kapak bilgilerini, imalat yöntemini, işlem sırasını ve operasyon föylerini düzenleme'],
 ['production.work-orders.release','İş emrini üretime açma'],
 ['settings.machines.read','Tezgâh gruplarını ve makine/ekipman listesini görüntüleme'],
 ['settings.machines.update','Tezgâh grubu ve makine/ekipman ekleme ve düzenleme'],
 ['settings.operation-types.read','İşlem türlerini görüntüleme'],
 ['settings.operation-types.update','İşlem türü ekleme ve düzenleme'],
 ['users.staff.read','Personel ve görev listesini görüntüleme'],
 ['users.staff.update','Personel ve görev ekleme ve düzenleme'],
 // Atölye takibi ve kalite (migration 20261114000100 ile aynı kod ve açıklamalar).
 ['production.shop-floor.use','Atölye ekranı: personel PIN\'iyle adım başlatma, adet kaydı ve adım bitirme'],
 ['production.operations.correct','Atölye adet kaydını gerekçeyle iptal etme'],
 ['production.operations.approve-skip','Adım atlama isteğini onaylama veya reddetme (proje yöneticisi)'],
 // Sistem ayarları (migration 20261226000200, K-139).
 ['settings.settings.read','Sistem ayarlarını görüntüleme'],
 ['settings.settings.update','Sistem ayarlarını değiştirme (uyarı günleri, PIN deneme sayısı)'],
 // Eğitim kayıtları (migration 20261226000300, K-140).
 ['users.trainings.read','Eğitim kayıtlarını görüntüleme; sorumlusu olduğu eğitimi değerlendirme'],
 ['users.trainings.manage','Eğitim ve eğitim konusu ekleme, düzenleme; bütün eğitimleri değerlendirme'],
 // Raporlar (migration 20261226000100, K-137).
 ['reports.standard.read','Raporları görüntüleme (termin, üretim, kalite, tedarikçi, stok)'],
 ['reports.production-people.read','Üretim raporunda kişi dökümünü görme'],
 ['users.staff.pin','Personele geçici atölye PIN\'i verme ve PIN kilidini açma'],
 ['quality.nonconformances.read','Uygunsuzluk raporlarını görüntüleme ve basma'],
 // Kalite kararı (migration 20261115000100, K-055).
 ['quality.inspections.decide','Kalite işlemleri (kalite personelinin PIN\'iyle): ilk parça ölçümü ve kararı, adet kaydı kontrol onayı, kontrol adımı kaydı, uygunsuzluk kararı ve yeniden işlem kontrolü'],
 // Balon listesi (migration 20261128000100, K-090).
 ['quality.control-plans.read','Balon listelerini görüntüleme'],
 ['quality.control-plans.update','Balon listesi girme ve düzeltme (Excel\'den aktarma dahil)'],
 // DÖF (CAPA, migration 20261128000300, K-094).
 ['quality.corrective-actions.read','DÖF (CAPA) kayıtlarını görüntüleme ve basma'],
 ['quality.corrective-actions.create','Uygunsuzluk raporundan DÖF açma'],
 ['quality.corrective-actions.assign','DÖF konusunu, sorumlusunu ve terminini değiştirme'],
 ['quality.corrective-actions.update','DÖF adımlarını (8D) doldurma ve kanıt ekleme'],
 ['quality.corrective-actions.verify-effectiveness','DÖF etkinlik kararı verme'],
 ['quality.corrective-actions.close','DÖF kapatma ve iptal etme'],
 // Malzeme fiyat listesi (migration 20261201000200 ile aynı kod ve açıklamalar).
 ['settings.material-prices.read','Malzeme fiyat listesini görüntüleme'],
 ['settings.material-prices.update','Malzeme fiyat listesine ekleme ve düzenleme'],
// İzin listesi sonu.
]);
// Boş sisteme ilk yöneticiyi kurar; sistemde kullanıcı varsa çalışmaz.
export async function bootstrapAdmin(db,models,{email,fullName,password},{requestId='cli:'+randomUUID()}={}) {
 // E-posta doğrulanır, kırpılır, küçük harfe çevrilir.
 email=emailValue(email);
 // Ad soyad metin olmalı, boş olmamalı, en çok 120 karakter.
 if(typeof fullName!=='string'||!fullName.trim()||fullName.length>120) throw new Error('Ad soyad 1–120 karakter olmalı.');
 // Parola özeti transaction dışında hesaplanır (yavaş işlem kilidi uzun tutmasın).
 const passwordHash=await hashPassword(password);
 // Tüm kayıtlar tek transaction'da: biri başarısızsa hiçbiri yazılmaz.
 return db.transaction(async transaction=>{
  // Kurulum adımlarının ortak audit alanları: sistem aktörü, komut kimliği, neden.
  const audit=entry=>appendAudit(transaction,{actorKind:'system',requestId,reason:'İlk yönetici kurulumu',...entry});
  // Sabit anahtarlı DB kilidi: iki kurulum aynı anda çalışırsa ikincisi bekler.
  await db.query("SELECT pg_advisory_xact_lock(741930021)",{transaction});
  // Kilit alındıktan sonra kontrol: herhangi bir kullanıcı varsa kurulum reddedilir.
  if(await models.User.count({transaction})) throw new Error('İlk kullanıcı zaten var; ilk yönetici kurulumu tekrar çalıştırılamaz.');
  // Yönetici kullanıcı kaydı oluşturulur.
  const user=await models.User.create({email,full_name:fullName.trim(),password_hash:passwordHash},{transaction});
  // Kullanıcı oluşturma yazılır; parola özeti yazılmaz.
  await audit({action:'auth.user.created',entityType:'system.users',entityId:user.id,after:{email:user.email,full_name:user.full_name,active:user.active}});
  // system_admin rolü yoksa oluşturulur, varsa mevcut olan alınır.
  const [role,roleCreated]=await models.Role.findOrCreate({where:{code:'system_admin'},defaults:{name:'Sistem yöneticisi',active:true},transaction});
  // Rol pasifse yönetici işe yaramaz; kurulum iptal edilir (transaction geri alınır).
  if(!role.active) throw new Error('Mevcut yönetici rolü pasif; kurulum iptal edildi.');
  // Yeni oluşturulan rol yazılır.
  if(roleCreated) await audit({action:'system.role.created',entityType:'system.roles',entityId:role.id,after:{code:role.code,name:role.name,active:role.active}});
  // Her izin için: yoksa oluşturulur, role bağlanır, yeni olanlar yazılır.
  for(const [code,description] of ADMIN_PERMISSIONS) {
   // İzin yoksa oluşturulur.
   const [permission,permissionCreated]=await models.Permission.findOrCreate({where:{code},defaults:{description},transaction});
   // Yeni izin yazılır.
   if(permissionCreated) await audit({action:'system.permission.created',entityType:'system.permissions',entityId:permission.id,after:{code,description}});
   // İzin role bağlanır (zaten bağlıysa tekrar eklenmez).
   const [link,linkCreated]=await models.RolePermission.findOrCreate({where:{role_id:role.id,permission_id:permission.id},transaction});
   // Yeni bağ yazılır.
   if(linkCreated) await audit({action:'system.role-permission.granted',entityType:'system.role_permissions',entityId:link.id,
    // Rol, izin ve izin kodu.
    after:{role_id:role.id,permission_id:permission.id,permission_code:code}});
  // İzin döngüsü sonu.
  }
  // Atölye terminali rolü (Adım 11): migration 20261114000100 bu rolü yalnız yönetici varken oluşturur; boş sisteme kurulumda
  // (migration'lar yöneticiden önce çalışır) burada aynı kod, ad ve tek izinle (production.shop-floor.use) oluşturulur.
  const [terminal,terminalCreated]=await models.Role.findOrCreate({where:{code:'shop_floor_terminal'},defaults:{name:'Atölye terminali',active:true},transaction});
  if(terminalCreated) await audit({action:'system.role.created',entityType:'system.roles',entityId:terminal.id,after:{code:terminal.code,name:terminal.name,active:terminal.active}});
  const shopFloor=await models.Permission.findOne({where:{code:'production.shop-floor.use'},transaction});
  const [terminalLink,terminalLinkCreated]=await models.RolePermission.findOrCreate({where:{role_id:terminal.id,permission_id:shopFloor.id},transaction});
  if(terminalLinkCreated) await audit({action:'system.role-permission.granted',entityType:'system.role_permissions',entityId:terminalLink.id,
   after:{role_id:terminal.id,permission_id:shopFloor.id,permission_code:'production.shop-floor.use'}});
  // Rol kullanıcıya atanır.
  const assignment=await models.UserRole.create({user_id:user.id,role_id:role.id},{transaction});
  // Rol ataması yazılır.
  await audit({action:'system.user-role.assigned',entityType:'system.user_roles',entityId:assignment.id,after:{user_id:user.id,role_id:role.id,role_code:role.code}});
  // Yalnız ID ve e-posta döner (parola özeti dönmez).
  return {id:user.id,email:user.email};
 // Transaction sonu.
 });
// bootstrapAdmin sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / servis — ilk kurulum iş kuralı.
 * Boş sisteme ilk yöneticiyi kurar: kullanıcı + system_admin rolü + ADMIN_PERMISSIONS izinleri + bağlar + atölye terminali rolü
 * (shop_floor_terminal; yalnız production.shop-floor.use), hepsi tek transaction'da (biri başarısızsa hiçbiri yazılmaz). Her adım aynı transaction'da core.audit_logs'a 'system' aktörüyle
 * ve 'cli:<uuid>' istek kimliğiyle yazılır; parola özeti audit'e girmez.
 * Eşzamanlılık: sabit anahtarlı pg_advisory_xact_lock ile iki kurulum aynı anda çalışamaz; kilitten sonra kullanıcı sayısı
 * kontrol edilir, böylece "iki ilk yönetici" yarış durumu oluşmaz.
 * Yalnız scripts/create-admin.js tarafından çağrılır; HTTP üzerinden erişilemez (uzaktan yönetici oluşturma yolu yok).
 */
