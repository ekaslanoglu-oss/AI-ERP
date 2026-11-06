// Yalnız uygulanmış modeller ilişkilendirilir. Taslakların glob ile yüklenmesi yok.
// Kimlik modelleri arasındaki ilişkileri tek noktada kaydeder.
export function registerAssociations({ User, Role, Permission, UserRole, RolePermission, Session, LoginAttempt, AuditLog, AccessLog, IdempotencyRecord, OutboxEvent, EventDelivery, ProcessedEvent,
  NumberCounter, Party, PartyAddress, PartyContact, Customer, CustomerRequirement,
  CompanyProfile, CompanyBankAccount, Quote, QuoteLine, QuoteCostComponent, QuoteRevision }) {
  // İlişkiler zaten kaydedilmişse tekrar kaydedilmez (çift çağrıya karşı koruma).
  if (User.associations.roles) return;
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
  // Denetim alanları olan her model için oluşturan/güncelleyen kullanıcı ilişkisi.
  for (const model of [User, Role, Permission, UserRole, RolePermission, Session, IdempotencyRecord, EventDelivery,
    NumberCounter, Party, PartyAddress, PartyContact, Customer, CustomerRequirement,
    CompanyProfile, CompanyBankAccount, Quote, QuoteLine, QuoteCostComponent]) {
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
