// Yalnız uygulanmış modeller ilişkilendirilir. Taslakların glob ile yüklenmesi yok.
// Kimlik modelleri arasındaki ilişkileri tek noktada kaydeder.
export function registerAssociations({ ToolLoan,ToolLoanLine,ToolLifeEvent,StockWarehouse,StockLocation,StockTransfer,StockTransferLine,Stocktake,StocktakeLine,Lot,StockItem,User, Role, Permission, UserRole, RolePermission, Session, LoginAttempt, AuditLog, AccessLog, IdempotencyRecord, OutboxEvent, EventDelivery, ProcessedEvent,
  NumberCounter, Party, PartyAddress, PartyContact, Customer, CustomerRequirement,
  CompanyProfile, CompanyBankAccount, Quote, QuoteLine, QuoteCostComponent, QuoteRevision, QuoteEmailDelivery,
  ProcessType, Part, PartRevision, Order, OrderLine, OrderLineProcess, WorkOrder,
  MachineGroup, Machine, OperationType, JobTitle, Staff, WorkOrderOperation, WorkOrderOperationSheet,
  WorkOrderCharacteristic, OperationSetup, OperationEntry, Measurement, Nonconformance, MaintenancePlan, MaintenanceOrder, FaiReport,
  WorkCalendar, CalendarShift, CalendarException, MachineSchedule, ScheduleSlot }) {
  // İlişkiler zaten kaydedilmişse tekrar kaydedilmez (çift çağrıya karşı koruma).
  if (User.associations.roles) return;
  for(const [source,target,as,foreignKey] of [
   [ToolLoan,User,'recipient','user_id'],[ToolLoanLine,ToolLoan,'loan','loan_id'],
   [ToolLoanLine,StockItem,'item','item_id'],[ToolLoanLine,Lot,'lot','lot_id'],
   [ToolLifeEvent,StockItem,'item','item_id'],[ToolLifeEvent,Machine,'machine','machine_id'],
   [StockLocation,StockWarehouse,'warehouse','warehouse_id'],[Stocktake,StockWarehouse,'warehouse','warehouse_id'],
   [StockTransfer,StockWarehouse,'source','from_warehouse_id'],[StockTransfer,StockWarehouse,'destination','to_warehouse_id'],
   [StocktakeLine,Stocktake,'stocktake','stocktake_id'],[StocktakeLine,StockItem,'item','item_id'],
   [StocktakeLine,Lot,'lot','lot_id'],[StocktakeLine,StockLocation,'location','location_id'],
   [StockTransferLine,StockTransfer,'transfer','transfer_id'],[StockTransferLine,Lot,'lot','lot_id'],
   [StockTransferLine,StockLocation,'source','from_location_id'],[StockTransferLine,StockLocation,'destination','to_location_id']
  ])source.belongsTo(target,{as,foreignKey,onDelete:'RESTRICT'});
  // Her oturum bir kullanıcıya aittir; oturumu olan kullanıcının silinmesi engellenir.
  Session.belongsTo(User,{as:'user',foreignKey:'user_id',onDelete:'RESTRICT'});
  // Bir kullanıcının birden çok oturumu olabilir.
  User.hasMany(Session,{as:'sessions',foreignKey:'user_id',onDelete:'RESTRICT'});
  // Giriş denemesi kaydını oluşturan kullanıcı (isteğe bağlı).
  LoginAttempt.belongsTo(User,{as:'creator',foreignKey:{name:'created_by',allowNull:true},onDelete:'RESTRICT'});
  // Kullanıcı ↔ rol çoka-çok ilişkisi user_roles ara tablosu üzerinden.
  User.belongsToMany(Role, { as: 'roles', through: UserRole, foreignKey: 'user_id', otherKey: 'role_id', onDelete: 'RESTRICT' });
  // Aynı ilişkinin rol tarafından görünümü.
  Role.belongsToMany(User, { as: 'users', through: UserRole, foreignKey: 'role_id', otherKey: 'user_id', onDelete: 'RESTRICT' });
  // Rol ↔ izin çoka-çok ilişkisi role_permissions ara tablosu üzerinden.
  Role.belongsToMany(Permission, { as: 'permissions', through: RolePermission, foreignKey: 'role_id', otherKey: 'permission_id', onDelete: 'RESTRICT' });
  // Aynı ilişkinin izin tarafından görünümü.
  Permission.belongsToMany(Role, { as: 'roles', through: RolePermission, foreignKey: 'permission_id', otherKey: 'role_id', onDelete: 'RESTRICT' });
  // Kullanıcı-rol satırından kullanıcıya erişim.
  UserRole.belongsTo(User, { as: 'user', foreignKey: 'user_id', onDelete: 'RESTRICT' });
  // Kullanıcı-rol satırından role erişim.
  UserRole.belongsTo(Role, { as: 'role', foreignKey: 'role_id', onDelete: 'RESTRICT' });
  // Rol-izin satırından role erişim.
  RolePermission.belongsTo(Role, { as: 'role', foreignKey: 'role_id', onDelete: 'RESTRICT' });
  // Rol-izin satırından izne erişim.
  RolePermission.belongsTo(Permission, { as: 'permission', foreignKey: 'permission_id', onDelete: 'RESTRICT' });
  // Denetim kaydını yapan kullanıcı (sistem işlemlerinde boş).
  AuditLog.belongsTo(User,{as:'actor',foreignKey:{name:'actor_id',allowNull:true},onDelete:'RESTRICT'});
  // Denetim kaydını oluşturan kullanıcı (aktörle aynı; ortak kolon sözleşmesi).
  AuditLog.belongsTo(User,{as:'creator',foreignKey:{name:'created_by',allowNull:true},onDelete:'RESTRICT'});
  // Hassas okumayı yapan kullanıcı (zorunlu).
  AccessLog.belongsTo(User,{as:'user',foreignKey:'user_id',onDelete:'RESTRICT'});
  // Okuma kaydını oluşturan kullanıcı.
  AccessLog.belongsTo(User,{as:'creator',foreignKey:{name:'created_by',allowNull:true},onDelete:'RESTRICT'});
  // Olayı üreten kullanıcı ve olayı oluşturan kullanıcı (sistem olaylarında boş).
  OutboxEvent.belongsTo(User,{as:'actor',foreignKey:{name:'actor_id',allowNull:true},onDelete:'RESTRICT'});
  OutboxEvent.belongsTo(User,{as:'creator',foreignKey:{name:'created_by',allowNull:true},onDelete:'RESTRICT'});
  // Teslim ve işlenme kanıtı olaya dışa açık event_id (UUID) ile bağlanır.
  EventDelivery.belongsTo(OutboxEvent,{as:'event',foreignKey:'event_id',targetKey:'event_id',onDelete:'RESTRICT'});
  OutboxEvent.hasMany(EventDelivery,{as:'deliveries',foreignKey:'event_id',sourceKey:'event_id',onDelete:'RESTRICT'});
  ProcessedEvent.belongsTo(OutboxEvent,{as:'event',foreignKey:'event_id',targetKey:'event_id',onDelete:'RESTRICT'});
  ProcessedEvent.belongsTo(User,{as:'creator',foreignKey:{name:'created_by',allowNull:true},onDelete:'RESTRICT'});
  // Cari: taraf → adresler ve yetkililer; taraf ↔ tek müşteri profili; müşteri → şartlar.
  Party.hasMany(PartyAddress,{as:'addresses',foreignKey:'party_id',onDelete:'RESTRICT'});
  PartyAddress.belongsTo(Party,{as:'party',foreignKey:'party_id',onDelete:'RESTRICT'});
  Party.hasMany(PartyContact,{as:'contacts',foreignKey:'party_id',onDelete:'RESTRICT'});
  PartyContact.belongsTo(Party,{as:'party',foreignKey:'party_id',onDelete:'RESTRICT'});
  Party.hasOne(Customer,{as:'customer',foreignKey:'party_id',onDelete:'RESTRICT'});
  Customer.belongsTo(Party,{as:'party',foreignKey:'party_id',onDelete:'RESTRICT'});
  Customer.hasMany(CustomerRequirement,{as:'requirements',foreignKey:'customer_id',onDelete:'RESTRICT'});
  CustomerRequirement.belongsTo(Customer,{as:'customer',foreignKey:'customer_id',onDelete:'RESTRICT'});
  // Teklif: müşteri → teklifler → kalemler → maliyet satırları; teklif → dondurulmuş sürümler.
  Customer.hasMany(Quote,{as:'quotes',foreignKey:'customer_id',onDelete:'RESTRICT'});
  Quote.belongsTo(Customer,{as:'customer',foreignKey:'customer_id',onDelete:'RESTRICT'});
  Quote.belongsTo(User,{as:'preparer',foreignKey:'prepared_by',onDelete:'RESTRICT'});
  Quote.belongsTo(User,{as:'decider',foreignKey:{name:'decided_by',allowNull:true},onDelete:'RESTRICT'});
  Quote.hasMany(QuoteLine,{as:'lines',foreignKey:'quote_id',onDelete:'RESTRICT'});
  QuoteLine.belongsTo(Quote,{as:'quote',foreignKey:'quote_id',onDelete:'RESTRICT'});
  QuoteLine.hasMany(QuoteCostComponent,{as:'costComponents',foreignKey:'quote_line_id',onDelete:'RESTRICT'});
  QuoteCostComponent.belongsTo(QuoteLine,{as:'line',foreignKey:'quote_line_id',onDelete:'RESTRICT'});
  Quote.hasMany(QuoteRevision,{as:'revisions',foreignKey:'quote_id',onDelete:'RESTRICT'});
  QuoteRevision.belongsTo(Quote,{as:'quote',foreignKey:'quote_id',onDelete:'RESTRICT'});
  QuoteRevision.belongsTo(User,{as:'sender',foreignKey:'sent_by',onDelete:'RESTRICT'});
  QuoteRevision.belongsTo(User,{as:'creator',foreignKey:{name:'created_by',allowNull:true},onDelete:'RESTRICT'});
  QuoteRevision.hasMany(QuoteEmailDelivery,{as:'emailDeliveries',foreignKey:'quote_revision_id',onDelete:'RESTRICT'});
  QuoteEmailDelivery.belongsTo(QuoteRevision,{as:'quoteRevision',foreignKey:'quote_revision_id',onDelete:'RESTRICT'});
  QuoteEmailDelivery.belongsTo(User,{as:'requester',foreignKey:'requested_by',onDelete:'RESTRICT'});
  QuoteEmailDelivery.belongsTo(User,{as:'resolver',foreignKey:{name:'resolved_by',allowNull:true},onDelete:'RESTRICT'});
  // Sipariş (Adım 09): müşteri/teklif → sipariş → kalemler → dış prosesler; parça kartı ve revizyonu; kalem → iş emri.
  Customer.hasMany(Part,{as:'parts',foreignKey:'customer_id',onDelete:'RESTRICT'});
  Part.belongsTo(Customer,{as:'customer',foreignKey:'customer_id',onDelete:'RESTRICT'});
  Part.hasMany(PartRevision,{as:'revisions',foreignKey:'part_id',onDelete:'RESTRICT'});
  PartRevision.belongsTo(Part,{as:'part',foreignKey:'part_id',onDelete:'RESTRICT'});
  Customer.hasMany(Order,{as:'orders',foreignKey:'customer_id',onDelete:'RESTRICT'});
  Order.belongsTo(Customer,{as:'customer',foreignKey:'customer_id',onDelete:'RESTRICT'});
  Quote.hasMany(Order,{as:'orders',foreignKey:'quote_id',onDelete:'RESTRICT'});
  Order.belongsTo(Quote,{as:'quote',foreignKey:'quote_id',onDelete:'RESTRICT'});
  Order.belongsTo(User,{as:'confirmer',foreignKey:{name:'confirmed_by',allowNull:true},onDelete:'RESTRICT'});
  Order.belongsTo(User,{as:'canceller',foreignKey:{name:'cancelled_by',allowNull:true},onDelete:'RESTRICT'});
  Order.hasMany(OrderLine,{as:'lines',foreignKey:'order_id',onDelete:'RESTRICT'});
  OrderLine.belongsTo(Order,{as:'order',foreignKey:'order_id',onDelete:'RESTRICT'});
  OrderLine.belongsTo(QuoteLine,{as:'quoteLine',foreignKey:'quote_line_id',onDelete:'RESTRICT'});
  QuoteLine.hasMany(OrderLine,{as:'orderLines',foreignKey:'quote_line_id',onDelete:'RESTRICT'});
  OrderLine.belongsTo(Part,{as:'part',foreignKey:{name:'part_id',allowNull:true},onDelete:'RESTRICT'});
  OrderLine.belongsTo(PartRevision,{as:'partRevision',foreignKey:{name:'part_revision_id',allowNull:true},onDelete:'RESTRICT'});
  OrderLine.belongsTo(User,{as:'canceller',foreignKey:{name:'cancelled_by',allowNull:true},onDelete:'RESTRICT'});
  OrderLine.hasMany(OrderLineProcess,{as:'processes',foreignKey:'order_line_id',onDelete:'RESTRICT'});
  OrderLineProcess.belongsTo(OrderLine,{as:'line',foreignKey:'order_line_id',onDelete:'RESTRICT'});
  OrderLineProcess.belongsTo(ProcessType,{as:'processType',foreignKey:'process_type_id',onDelete:'RESTRICT'});
  Order.hasMany(WorkOrder,{as:'workOrders',foreignKey:'order_id',onDelete:'RESTRICT'});
  WorkOrder.belongsTo(Order,{as:'order',foreignKey:'order_id',onDelete:'RESTRICT'});
  OrderLine.hasMany(WorkOrder,{as:'workOrders',foreignKey:'order_line_id',onDelete:'RESTRICT'});
  WorkOrder.belongsTo(OrderLine,{as:'orderLine',foreignKey:'order_line_id',onDelete:'RESTRICT'});
  WorkOrder.belongsTo(PartRevision,{as:'partRevision',foreignKey:'part_revision_id',onDelete:'RESTRICT'});
  WorkOrder.belongsTo(User,{as:'canceller',foreignKey:{name:'cancelled_by',allowNull:true},onDelete:'RESTRICT'});
  // İş emri hazırlığı (Adım 10): makine → tezgâh grubu; personel → görev ve giriş hesabı; iş emri → işlem sırası → föy; sorumlular.
  MachineGroup.hasMany(Machine,{as:'machines',foreignKey:{name:'machine_group_id',allowNull:true},onDelete:'RESTRICT'});
  Machine.belongsTo(MachineGroup,{as:'group',foreignKey:{name:'machine_group_id',allowNull:true},onDelete:'RESTRICT'});
  JobTitle.hasMany(Staff,{as:'staff',foreignKey:'job_title_id',onDelete:'RESTRICT'});
  Staff.belongsTo(JobTitle,{as:'jobTitle',foreignKey:'job_title_id',onDelete:'RESTRICT'});
  Staff.belongsTo(User,{as:'user',foreignKey:{name:'user_id',allowNull:true},onDelete:'RESTRICT'});
  User.hasOne(Staff,{as:'staffRecord',foreignKey:{name:'user_id',allowNull:true},onDelete:'RESTRICT'});
  WorkOrder.hasMany(WorkOrderOperation,{as:'operations',foreignKey:'work_order_id',onDelete:'RESTRICT'});
  WorkOrderOperation.belongsTo(WorkOrder,{as:'workOrder',foreignKey:'work_order_id',onDelete:'RESTRICT'});
  WorkOrderOperation.belongsTo(OperationType,{as:'operationType',foreignKey:{name:'operation_type_id',allowNull:true},onDelete:'RESTRICT'});
  WorkOrderOperation.belongsTo(ProcessType,{as:'processType',foreignKey:{name:'process_type_id',allowNull:true},onDelete:'RESTRICT'});
  WorkOrderOperation.belongsTo(MachineGroup,{as:'machineGroup',foreignKey:{name:'machine_group_id',allowNull:true},onDelete:'RESTRICT'});
  WorkOrderOperation.belongsTo(Machine,{as:'machine',foreignKey:{name:'machine_id',allowNull:true},onDelete:'RESTRICT'});
  WorkOrderOperation.hasOne(WorkOrderOperationSheet,{as:'sheet',foreignKey:'operation_id',onDelete:'RESTRICT'});
  WorkOrderOperationSheet.belongsTo(WorkOrderOperation,{as:'operation',foreignKey:'operation_id',onDelete:'RESTRICT'});
  for(const [as,field] of [['projectManager','project_manager_id'],['productionManager','production_manager_id'],['qualityManager','quality_manager_id'],['planningEngineer','planning_engineer_id']])
   WorkOrder.belongsTo(Staff,{as,foreignKey:{name:field,allowNull:true},onDelete:'RESTRICT'});
  WorkOrder.belongsTo(User,{as:'releaser',foreignKey:{name:'released_by',allowNull:true},onDelete:'RESTRICT'});
  WorkOrder.belongsTo(User,{as:'materialConfirmer',foreignKey:{name:'material_ready_confirmed_by',allowNull:true},onDelete:'RESTRICT'});
  for(const [as,field] of [['defaultProductionManager','default_production_manager_id'],['defaultQualityManager','default_quality_manager_id'],['defaultPlanningEngineer','default_planning_engineer_id']])
   CompanyProfile.belongsTo(Staff,{as,foreignKey:{name:field,allowNull:true},onDelete:'RESTRICT'});
  // Atölye takibi ve kalite (Adım 11).
  WorkOrderOperation.hasMany(WorkOrderCharacteristic,{as:'characteristics',foreignKey:'operation_id',onDelete:'RESTRICT'});
  WorkOrderCharacteristic.belongsTo(WorkOrderOperation,{as:'operation',foreignKey:'operation_id',onDelete:'RESTRICT'});
  WorkOrderOperation.hasMany(OperationSetup,{as:'setups',foreignKey:'operation_id',onDelete:'RESTRICT'});
  OperationSetup.belongsTo(WorkOrderOperation,{as:'operation',foreignKey:'operation_id',onDelete:'RESTRICT'});
  OperationSetup.belongsTo(Machine,{as:'machine',foreignKey:{name:'machine_id',allowNull:true},onDelete:'RESTRICT'});
  WorkOrderOperation.hasMany(OperationEntry,{as:'entries',foreignKey:'operation_id',onDelete:'RESTRICT'});
  OperationEntry.belongsTo(WorkOrderOperation,{as:'operation',foreignKey:'operation_id',onDelete:'RESTRICT'});
  OperationEntry.belongsTo(OperationSetup,{as:'setup',foreignKey:{name:'setup_id',allowNull:true},onDelete:'RESTRICT'});
  OperationEntry.belongsTo(User,{as:'canceller',foreignKey:{name:'cancelled_by',allowNull:true},onDelete:'RESTRICT'});
  Measurement.belongsTo(WorkOrderCharacteristic,{as:'characteristic',foreignKey:'characteristic_id',onDelete:'RESTRICT'});
  Measurement.belongsTo(WorkOrderOperation,{as:'operation',foreignKey:'operation_id',onDelete:'RESTRICT'});
  Measurement.belongsTo(OperationSetup,{as:'setup',foreignKey:{name:'setup_id',allowNull:true},onDelete:'RESTRICT'});
  Measurement.belongsTo(OperationEntry,{as:'entry',foreignKey:{name:'entry_id',allowNull:true},onDelete:'RESTRICT'});
  Nonconformance.belongsTo(WorkOrder,{as:'workOrder',foreignKey:'work_order_id',onDelete:'RESTRICT'});
  Nonconformance.belongsTo(WorkOrderOperation,{as:'operation',foreignKey:'operation_id',onDelete:'RESTRICT'});
  Nonconformance.belongsTo(OperationSetup,{as:'setup',foreignKey:{name:'setup_id',allowNull:true},onDelete:'RESTRICT'});
  Nonconformance.belongsTo(OperationEntry,{as:'entry',foreignKey:{name:'entry_id',allowNull:true},onDelete:'RESTRICT'});
  // Personel bağları (gerçekleştiren, kontrol eden, karar veren…).
  for(const [model,fields] of [[WorkOrderOperation,['started_by_staff_id','completed_by_staff_id']],[OperationSetup,['started_by_staff_id','decided_by_staff_id']],
   [OperationEntry,['performed_by_staff_id','checked_by_staff_id']],[Measurement,['measured_by_staff_id']],
   [Nonconformance,['detected_by_staff_id','disposition_by_staff_id','closed_by_staff_id']]])
   for(const field of fields) model.belongsTo(Staff,{as:field.replace(/_staff_id$/,'').replace(/_([a-z])/g,(_,c)=>c.toUpperCase())+'Staff',foreignKey:{name:field,allowNull:true},onDelete:'RESTRICT'});
  // Tezgâh bakımı (K-106): plan ve emir tezgâha, planlı emir plana bağlı.
  MaintenancePlan.belongsTo(Machine,{as:'machine',foreignKey:{name:'machine_id',allowNull:false},onDelete:'RESTRICT'});
  MaintenanceOrder.belongsTo(Machine,{as:'machine',foreignKey:{name:'machine_id',allowNull:false},onDelete:'RESTRICT'});
  MaintenanceOrder.belongsTo(MaintenancePlan,{as:'plan',foreignKey:{name:'plan_id',allowNull:true},onDelete:'RESTRICT'});
  // FAI raporu (K-107): iş emri ve parça revizyonuna bağlı.
  FaiReport.belongsTo(WorkOrder,{as:'workOrder',foreignKey:{name:'work_order_id',allowNull:false},onDelete:'RESTRICT'});
  FaiReport.belongsTo(PartRevision,{as:'partRevision',foreignKey:{name:'part_revision_id',allowNull:false},onDelete:'RESTRICT'});
  // Planlama (K-108): takvim → vardiya / özel gün; tezgâh → sıra → elle sıralanan adım.
  WorkCalendar.hasMany(CalendarShift,{as:'shifts',foreignKey:'calendar_id',onDelete:'RESTRICT'});
  CalendarShift.belongsTo(WorkCalendar,{as:'calendar',foreignKey:'calendar_id',onDelete:'RESTRICT'});
  WorkCalendar.hasMany(CalendarException,{as:'exceptions',foreignKey:'calendar_id',onDelete:'RESTRICT'});
  CalendarException.belongsTo(WorkCalendar,{as:'calendar',foreignKey:'calendar_id',onDelete:'RESTRICT'});
  MachineSchedule.belongsTo(Machine,{as:'machine',foreignKey:{name:'machine_id',allowNull:false},onDelete:'RESTRICT'});
  MachineSchedule.hasMany(ScheduleSlot,{as:'slots',foreignKey:'schedule_id',onDelete:'RESTRICT'});
  ScheduleSlot.belongsTo(MachineSchedule,{as:'schedule',foreignKey:'schedule_id',onDelete:'RESTRICT'});
  ScheduleSlot.belongsTo(WorkOrderOperation,{as:'operation',foreignKey:'operation_id',onDelete:'RESTRICT'});
  // Denetim alanları olan her model için oluşturan/güncelleyen kullanıcı ilişkisi.
  for (const model of [User, Role, Permission, UserRole, RolePermission, Session, IdempotencyRecord, EventDelivery,
    NumberCounter, Party, PartyAddress, PartyContact, Customer, CustomerRequirement,
    CompanyProfile, CompanyBankAccount, Quote, QuoteLine, QuoteCostComponent,
    ProcessType, Part, PartRevision, Order, OrderLine, OrderLineProcess, WorkOrder,
    MachineGroup, Machine, OperationType, JobTitle, Staff, WorkOrderOperation, WorkOrderOperationSheet,
    WorkOrderCharacteristic, OperationSetup, OperationEntry, Measurement, Nonconformance, MaintenancePlan, MaintenanceOrder, FaiReport, WorkCalendar, MachineSchedule]) {
    // Kaydı oluşturan kullanıcı (sistem işlemlerinde boş olabilir).
    model.belongsTo(User, { as: 'creator', foreignKey: { name: 'created_by', allowNull: true }, onDelete: 'RESTRICT' });
    // Kaydı son güncelleyen kullanıcı (boş olabilir).
    model.belongsTo(User, { as: 'updater', foreignKey: { name: 'updated_by', allowNull: true }, onDelete: 'RESTRICT' });
  // Döngü sonu.
  }
// registerAssociations sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / ilişki kayıt noktası.
 * Mimari kural: "association tek noktada". Modeller arası tüm Sequelize ilişkileri yalnız bu dosyada tanımlanır;
 * model dosyaları birbirini import etmez, böylece döngüsel bağımlılık oluşmaz.
 * Yalnız gerçekten uygulanmış (migration'ı olan) modeller ilişkilendirilir; taslak model dosyaları glob ile yüklenmez.
 * Tüm ilişkiler onDelete RESTRICT'tir: ilişkili kaydı olan satır silinemez (kör cascade delete yok). Bu, migration'daki
 * FOREIGN KEY ... ON DELETE RESTRICT kısıtlarıyla birebir eşleşir.
 * Çift kayıt koruması sayesinde initModels birden çok kez çağrılsa da ilişkiler çoğalmaz.
 */
