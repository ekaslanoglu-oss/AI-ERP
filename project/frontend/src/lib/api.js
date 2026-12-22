// Derleme zamanında verilen API adresi (VITE_API_BASE_URL), boşlukları kırpılmış.
const configured=import.meta.env.VITE_API_BASE_URL?.trim();
// Adres verilmemişse geliştirmede yerel backend, üretimde boş; sondaki '/' atılır.
const recoveryWorkspace=typeof document!=='undefined'&&document.querySelector('meta[name="erp-recovery-workspace"]')?.content==='true';
// Only the loopback Windows host injects this value. Other deployments keep their existing API URL.
let localServiceBase='';
if(typeof document!=='undefined'&&['localhost','127.0.0.1'].includes(location.hostname)){
 try{
  const u=new URL(document.querySelector('meta[name="erp-local-service-api"]')?.content||'');
  if(u.protocol==='http:'&&u.hostname===location.hostname&&u.port&&u.pathname==='/api/v1'&&!u.username&&!u.password&&!u.search&&!u.hash)localServiceBase=u.href;
 }catch{}
}
const base=(recoveryWorkspace?'/api/v1':localServiceBase||configured||(import.meta.env.DEV?'http://localhost:3000/api/v1':'')).replace(/\/$/,'');
// Backend hata kodlarının kullanıcıya gösterilecek Türkçe karşılıkları.
const messages={
 MANAGED_DISABLED:'Yerel hizmet yöneticisi etkin değil. Kurulum yöneticinize başvurun.',
 MANAGED_REJECTED:'Aktif sistem durumu değişmiş veya başka işlem devam ediyor. Durumu yenileyin.',
 MANAGED_RESULT_UNKNOWN:'İşlemin sonucu doğrulanamadı. Yeni geçiş başlatmayın.',
 ACTIVATION_DISABLED:'Aktif geçiş bu kurulumda etkin değil.',
 ACTIVATION_INVALID_JOB:'Bu kurtarma kaydı aktif geçiş için uygun değil. Durumu yenileyin ve sistem yöneticisine başvurun.',
 ERP_MAINTENANCE:'ERP bakımda. Sistem yöneticinizin işlemi tamamlamasını bekleyin.',
 BACKUP_CONFIG:'Yedekleme için kalıcı dizin ve anahtar dosyası tanımlanmalı.',
 BACKUP_FAILED:'İşlem başarısız. Yedekleme ayarlarını, araçları ve olay kaydını kontrol edin.',
 BACKUP_BUSY:'Başka bir yedek işlemi devam ediyor.',
 RECOVERY_WORKSPACE_INVALID:'Kurtarma kopyası veya belge doğrulaması başarısız.',
 RECOVERY_MIGRATION_UNKNOWN:'Sürüm farkı güvenle giderilemedi. Orijinal kurtarma kopyası korunuyor.',
 RECOVERY_BUSINESS_MISMATCH:'Sürüm yükseltmesinden sonra iş kayıtlarının sayıları eşleşmedi.',
 RECOVERY_WORKSPACE_DISABLED:'Yerel çalışma alanı etkin değil. Sistem yöneticinize başvurun.',
 RECOVERY_WORKSPACE_BUSY:'Başka bir kurtarma çalışma alanı açık.',
 RECOVERY_WORKSPACE_FAILED:'Çalışma alanı açılamadı veya kapatılamadı. Derleme, port ve kurtarma altyapısını kontrol edin.',
 RECOVERY_WORKSPACE_RESTRICTED:'Bu işlem kurtarma çalışma alanında kapalıdır.',
 RECOVERY_DISABLED:'Kurtarma altyapısı henüz yapılandırılmamış. Sistem yöneticinize başvurun.',
 RECOVERY_ISOLATION_REQUIRED:'Bağımsız kurtarma veritabanı doğrulanamadı. Güvenlik nedeniyle işlem engellendi.',
 RECOVERY_FAILED:'Kurtarma işlemi tamamlanamadı. Kurtarma geçmişini ve sistem yöneticisinin kontrollerini inceleyin.',
 RECOVERY_BUSY:'Başka bir kurtarma işlemi veya yükleme devam ediyor. Durumu kontrol edin.',
 RECOVERY_CONFLICT:'Bu kurtarma isteğinin durumu değişti. Geçmişi yenileyin.',
 RECOVERY_NOT_FOUND:'Kurtarma kaydı veya seçilen yedek bulunamadı.',
 RECOVERY_DISK_LOW:'Kurtarma dosyası için güvenli boş alan yetersiz. Depolama yöneticinizle görüşün.',
 RECOVERY_DOCUMENT_UNAVAILABLE:'Belge bulunamadı, değişmiş veya arşiv doğrulanamadı. Listeyi yeniden kontrol edin.',
 RECOVERY_DOCUMENT_LIMIT:'Belge tarayıcıdan güvenli inceleme boyutunu aşıyor. IT sorumlusu ile güvenli çıkarma yolunu kullanın.',
 RECOVERY_UPLOAD_LIMIT:'Dosya boyutu kurtarma yükleme sınırını aşıyor veya dosya boyutu doğrulanamadı.',
 RECOVERY_UPLOAD_QUOTA:'Bekleyen üç dosya var. Yeni yükleme öncesi kullanılmayan yüklemeleri kaldırın.',
 QUOTE_MAIL_NOT_CONFIGURED:'E-posta servisi yapılandırılmamış. Sistem yöneticinize bildirin.',
 QUOTE_MAIL_RECIPIENT_REQUIRED:'Dondurulmuş teklifin geçerli bir müşteri e-posta adresi yok. Yeni revizyonda iletişim adresini kaydedin.',
 QUOTE_MAIL_REVISION_UNAVAILABLE:'Yalnız güncel ve süresi dolmamış dondurulmuş teklif sürümü gönderilebilir.',
 QUOTE_MAIL_LANGUAGE_INVALID:'E-posta dilini seçin.',
 QUOTE_MAIL_PREVIEW_REQUIRED:'Önce güncel e-posta ve PDF önizlemesini hazırlayın.',
 QUOTE_MAIL_PREVIEW_CHANGED:'Önizleme değişti. Tekrar önizleyip alıcıyı ve belgeyi kontrol edin.',
 QUOTE_MAIL_ALREADY_REQUESTED:'Bu sürüm için başarılı veya sonucu belirsiz bir gönderim var. Geçmişi kontrol edin.',
 QUOTE_MAIL_KEY_CONFLICT:'Bu işlem anahtarı farklı e-posta içeriği için kullanılmış.',
 QUOTE_MAIL_RETRY_LIMIT:'Kısa sürede çok sayıda başarısız deneme oldu. Brevo ayarlarını kontrol edip 5 dakika sonra yeniden deneyin.',
 QUOTE_MAIL_OUTCOME_UNKNOWN:'Gönderim sonucu kaydedilemedi veya belirsiz. Tekrar göndermeden önce Brevo ve gönderim geçmişini kontrol edin.',
 QUOTE_MAIL_DOCUMENT_INVALID:'Dondurulmuş teklif belgesinin verileri eksik veya geçersiz.',
 QUOTE_MAIL_DOCUMENT_TOO_LARGE:'Teklif PDF belgesi e-posta eki boyut sınırını aşıyor.',
 QUOTE_MAIL_PDF_UNSUPPORTED_CHAR:'Teklif belgesinde PDF yazı tipinin desteklemediği bir karakter var. Belgeyi kontrol edin; veri kaybını önlemek için gönderim engellendi.',
 QUOTE_MAIL_ATTACHMENT_INTEGRITY:'Arşiv PDF dosyasının bütünlük kontrolü başarısız.',
 QUOTE_MAIL_RESOLUTION_INVALID:'Mutabakat kararını kontrol edin.',
 QUOTE_MAIL_RESOLUTION_REASON:'Mutabakat için gerekçe zorunlu (en çok 1000 karakter).',
 QUOTE_MAIL_MESSAGE_ID_REQUIRED:'Brevo mesaj kimliğini yazın.',
 QUOTE_MAIL_RESOLUTION_UNAVAILABLE:'Bu gönderim için mutabakat henüz mümkün değil veya zaten sonuçlandırılmış.',
 QUOTE_MAIL_UNRESOLVED:'Bu teklifin çözümlenmemiş e-posta gönderimi var. Önce geçmişi ve Brevo kayıtlarını kontrol edin.',
 // Yanlış e-posta/parola.
 INVALID_CREDENTIALS:'E-posta veya parola hatalı.',
 // Biçimsiz istek (giriş, parola değiştirme vb.).
 INVALID_INPUT:'Girilen bilgileri kontrol edin.',
 // Hız sınırı aşıldı.
 TOO_MANY_ATTEMPTS:'Çok fazla hatalı deneme yapıldı. 15 dakika sonra tekrar deneyin.',
 // Çerez yok.
 SESSION_REQUIRED:'Oturum bulunamadı. Yeniden giriş yapın. Çerezler engelleniyorsa sistem yöneticinize bildirin.',
 // Oturum süresi doldu / iptal edildi.
 SESSION_EXPIRED:'Oturumunuz sona erdi. Yeniden giriş yapın.',
 // İzin yok.
 FORBIDDEN:'Bu işlem için yetkiniz bulunmuyor.',
 // Origin/başlık kontrolü başarısız.
 CSRF_REJECTED:'Site adresi doğrulanamadı. Sistem yöneticiniz bağlantı ayarlarını kontrol etmeli.',
 // Backend'de auth yapılandırılmamış.
 AUTH_NOT_CONFIGURED:'Giriş hizmeti henüz yapılandırılmadı. Sistem yöneticinize bildirin.',
 // Liste süzgeci geçersiz (bilinmeyen alan, hatalı tarih vb.).
 INVALID_FILTER:'Süzgeç değerlerini kontrol edin.',
 // Kayıt bulunamadı.
 NOT_FOUND:'Kayıt bulunamadı.',
 // Henüz uygulanmamış özellik.
 NOT_IMPLEMENTED:'Bu özellik henüz kullanıma açılmadı.',
 // Parola işlemleri.
 PASSWORD_CHANGE_REQUIRED:'Devam etmek için önce parolanızı değiştirmeniz gerekiyor.',
 PASSWORD_POLICY:'Parola 12 ile 128 karakter arasında olmalı.',
 PASSWORD_REUSED:'Yeni parola mevcut paroladan farklı olmalı.',
 CURRENT_PASSWORD_INVALID:'Mevcut parola hatalı.',
 // Tekrar istek koruması.
 IDEMPOTENCY_KEY_REQUIRED:'İstek doğrulanamadı. Sayfayı yenileyip tekrar deneyin.',
 IDEMPOTENCY_KEY_INVALID:'İstek doğrulanamadı. Sayfayı yenileyip tekrar deneyin.',
 IDEMPOTENCY_KEY_REUSED:'Bu işlem farklı bilgilerle zaten gönderildi. Sayfayı yenileyip tekrar deneyin.',
 IDEMPOTENCY_IN_PROGRESS:'İşlem hâlâ sürüyor. Birkaç saniye sonra tekrar deneyin.',
 // Eşzamanlı düzenleme.
 VERSION_CONFLICT:'Kayıt siz düzenlerken başka biri tarafından değiştirildi. Güncel hâlini yükleyip tekrar deneyin.',
 // Tekillik.
 EMAIL_TAKEN:'Bu e-posta adresiyle kayıtlı bir kullanıcı zaten var.',
 EMPLOYEE_NO_TAKEN:'Bu sicil numarası başka bir kullanıcıda kayıtlı.',
 ROLE_CODE_TAKEN:'Bu rol kodu zaten kullanılıyor.',
 DUPLICATE_VALUE:'Aynı değerle kayıtlı başka bir kayıt var.',
 // Rol ve izin kuralları.
 UNKNOWN_ROLE:'Seçilen rollerden biri bulunamadı. Listeyi yenileyin.',
 ROLE_INACTIVE:'Pasif bir rol yeni atanamaz.',
 UNKNOWN_PERMISSION:'Seçilen izinlerden biri bulunamadı. Listeyi yenileyin.',
 LAST_ADMIN:'Son etkin sistem yöneticisi pasife alınamaz ve yönetici rolü kaldırılamaz.',
 PROTECTED_ROLE:'Sistem yöneticisi rolü pasife alınamaz ve silinemez.',
 ROLE_IN_USE:'Bu rol kullanıcılara atanmış, silinemez. Önce Kullanıcılar ekranında rolü bu kullanıcılardan kaldırın.',
 PROTECTED_PERMISSIONS:'Kullanıcı ve rol yönetimi izinleri sistem yöneticisi rolünden kaldırılamaz.',
 SELF_DEACTIVATION:'Kendi hesabınızı pasife alamazsınız.',
 SELF_PASSWORD_RESET:'Kendi parolanızı "Hesap & erişim" bölümünden değiştirin.',
 SELF_ROLE_CHANGE:'Kendi rollerinizi değiştiremezsiniz; başka bir yönetici değiştirmeli.',
 PERMISSION_NOT_HELD:'Sahip olmadığınız bir izni veya bu izni içeren bir rolü veremezsiniz.',
 TARGET_MORE_PRIVILEGED:'Bu hesap veya rol sizden fazla yetkiye sahip; yalnız en az onun kadar yetkili bir yönetici değiştirebilir.',
 USER_ALREADY_INACTIVE:'Kullanıcı zaten pasif.',
 USER_ALREADY_ACTIVE:'Kullanıcı zaten etkin.',
 // Alan bazlı biçim hataları.
 UNKNOWN_FIELD:'İstekte izin verilmeyen bir alan var.',
 INVALID_EMAIL:'E-posta adresini kontrol edin.',
 INVALID_FULL_NAME:'Ad soyad 1–120 karakter olmalı.',
 INVALID_EMPLOYEE_NO:'Sicil numarası harf veya rakamla başlamalı; en çok 50 karakter olabilir.',
 INVALID_ROLE_CODES:'Rol seçimini kontrol edin.',
 INVALID_ROLE_CODE:'Rol kodu küçük harfle başlamalı; yalnız küçük harf, rakam, ".", "_" ve "-" içerebilir (2–64 karakter).',
 INVALID_ROLE_NAME:'Rol adı 1–120 karakter olmalı.',
 INVALID_PERMISSION_CODES:'İzin seçimini kontrol edin.',
 INVALID_VERSION:'Kayıt sürümü okunamadı. Sayfayı yenileyin.',
 INVALID_REASON:'Açıklama çok uzun (teslim yeniden başlatmada 500, teklif kararlarında 1000 karakter).',
 INVALID_ACTIVE:'Durum değeri geçersiz.',
 NO_CHANGES:'Değiştirilecek bir bilgi girilmedi.',
 // Cari ve müşteri.
 TAX_ID_TAKEN:'Bu ülkede aynı vergi/kimlik numarasıyla kayıtlı bir cari zaten var.',
 INVALID_TAX_ID:'Vergi numarasını kontrol edin. Türkiye için şirkette 10, şahısta 11 hane olmalı.',
 INVALID_LEGAL_NAME:'Unvan 1–200 karakter olmalı.',
 INVALID_COUNTRY:'Ülke kodu iki harf olmalı (ör. TR, DE).',
 INVALID_PARTY_KIND:'Cari türünü seçin.',
 INVALID_ADDRESS:'Adres bilgilerini kontrol edin (tür, adres, şehir; en çok 20 adres).',
 INVALID_DELIVERY_ADDRESS:'Teslimat adresi en çok 1000 karakter olabilir.',
 INVALID_CONTACT:'Yetkili bilgilerini kontrol edin (ad, geçerli e-posta/telefon; en çok 20 yetkili).',
 UNKNOWN_ADDRESS:'Adres listesi güncel değil. Sayfayı yenileyin.',
 UNKNOWN_CONTACT:'Yetkili listesi güncel değil. Sayfayı yenileyin.',
 INVALID_CODE_PREFIX:'Müşteri kodu ön eki tam üç harf (A–Z) olmalı.',
 CODE_PREFIX_REQUIRED:'Unvandan boş bir müşteri kodu önerilemedi. Üç harflik bir kod girin.',
 CUSTOMER_CODE_TAKEN:'Bu müşteri kodu başka bir müşteride kullanılıyor. Başka üç harf girin.',
 INVALID_PAYMENT_TERM:'Ödeme vadesi 0–365 gün olmalı.',
 PARTY_REQUIRED:'Cari bilgisi eksik.',
 PARTY_ALREADY_CUSTOMER:'Bu cari zaten müşteri olarak kayıtlı.',
 PARTY_INACTIVE:'Pasif cariye müşteri kaydı açılamaz.',
 UNKNOWN_PARTY:'Cari bulunamadı.',
 UNKNOWN_CUSTOMER:'Müşteri bulunamadı.',
 REQUIREMENT_CODE_TAKEN:'Bu müşteride aynı kodlu bir şart zaten var.',
 INVALID_REQUIREMENT_CODE:'Şart kodu harf veya rakamla başlamalı; en çok 40 karakter (A–Z, 0–9, ".", "_", "-").',
 INVALID_DESCRIPTION:'Açıklama 1–1000 karakter olmalı.',
 INVALID_REQUIRED:'Zorunluluk değeri geçersiz.',
 // Olay teslimleri.
 INVALID_TAX_OFFICE:'Vergi dairesi en çok 100 karakter olabilir.',
 INVALID_IBAN:'IBAN geçersiz. Ülke kodu, kontrol hanesi ve hesap numarasını kontrol edin (TR IBAN 26 karakterdir).',
 INVALID_BANK_ACCOUNT:'Banka hesabı bilgilerini kontrol edin (para birimi, banka adı, IBAN).',
 DUPLICATE_CURRENCY:'Her para birimi için yalnız bir banka hesabı tanımlanabilir.',
 UNKNOWN_BANK_ACCOUNT:'Banka hesabı listesi güncel değil. Sayfayı yenileyin.',
 INVALID_SHORT_NAME:'Form başlığındaki ad 1–100 karakter olmalı.',
 INVALID_PHONE:'Telefon numarasını kontrol edin.',
 INVALID_FORM_CODE:'Form kodu en çok 30 karakter olabilir.',
 INVALID_FORM_DATE:'Form yayın tarihini kontrol edin.',
 INVALID_FORM_REVISION:'Form revizyonu en çok 30 karakter olabilir.',
 INVALID_NOTES:'Ek bilgi en çok 4000 karakter olabilir.',
 INVALID_CUSTOMER_ID:'Müşteri seçin.',
 CUSTOMER_INACTIVE:'Pasif müşteri için teklif veya sipariş işlemi yapılamaz.',
 INVALID_CURRENCY:'Para birimini seçin (TRY, USD, EUR).',
 INVALID_VAT_RATE:'KDV oranı 0–100 arasında olmalı (en çok 2 ondalık).',
 INVALID_VALIDITY:'Geçerlilik süresi 1–365 gün olmalı.',
 INVALID_LEAD_TIME:'Termin için süre (1–1000) ve birimi birlikte girilmeli.',
 INVALID_DELIVERY_PLACE:'Teslimat yeri en çok 200 karakter olabilir.',
 INVALID_FREIGHT:'Nakliye seçimini kontrol edin.',
 INVALID_PAYMENT_TERMS:'Ödeme koşulları en çok 300 karakter olabilir.',
 INVALID_RFQ_NO:'Müşteri talep numarası en çok 100 karakter olabilir.',
 INVALID_LINES:'Kalem listesini kontrol edin (en çok 100 kalem).',
 INVALID_LINE:'Kalem listesi güncel değil. Sayfayı yenileyin.',
 INVALID_LINE_KIND:'Kalem türünü seçin.',
 LINE_FIELD_NOT_ALLOWED:'Kalem türüyle uyuşmayan alan gönderildi. Sayfayı yenileyip yeniden deneyin.',
 INVALID_MATERIAL_SOURCE:'Malzemenin kimden olacağını seçin (dış proseste malzeme her zaman bizden gider).',
 MATERIAL_SOURCE_FROM_ORDER:'Malzeme kaynağı sipariş kaleminden gelir.',
 PURCHASE_ORDER_LINE_EXCEEDED:'Bu gönderim sipariş kaleminin adedini aşıyor.',
 LINE_ALREADY_COMPLETED:'Bu hizmet kalemi zaten tamamlandı.',
 WORK_ORDER_STATUS_INVALID:'İş emri planlı veya üretimde değil.',
 INVALID_PART_NO:'Her kalemde parça no girilmeli (en çok 100 karakter).',
 INVALID_LINE_DESCRIPTION:'Kalem açıklaması en çok 500 karakter olabilir.',
 INVALID_DRAWING_REVISION:'Resim revizyonu en çok 30 karakter olabilir.',
 INVALID_QUANTITY:'Adet sıfırdan büyük bir sayı olmalı (en çok 4 ondalık; binlik ayracı kullanmayın).',
 INVALID_UNIT_PRICE:'Birim fiyatı kontrol edin (en çok 4 ondalık; binlik ayracı kullanmayın).',
 INVALID_PRICE_SOURCE:'Fiyat kaynağı geçersiz.',
 INVALID_MARGIN:'Kâr oranı 0–1000 arasında olmalı (en çok 2 ondalık).',
 INVALID_COST_COMPONENT:'Maliyet satırlarını kontrol edin (miktar > 0; dış proses ve diğer satırlarda açıklama zorunlu; en çok 20 satır).',
 COSTING_FORBIDDEN:'Maliyet ve kâr oranı bilgisini düzenleme yetkiniz yok.',
 COSTING_INCOMPLETE:'Hesaplanan fiyat için en az bir maliyet satırı ve kâr oranı gerekli.',
 UNKNOWN_LINE:'Kalem listesi güncel değil. Sayfayı yenileyin.',
 QUOTE_NOT_EDITABLE:'Yalnız taslak teklif düzenlenebilir. Gönderilmiş teklifi değiştirmek için "Revize et"i kullanın.',
 INVALID_QUOTE_STATUS:'Bu işlem teklifin şu anki durumunda yapılamaz. Güncel hâl yüklendi.',
 QUOTE_HAS_NO_LINES:'Kalemi olmayan teklif gönderilemez.',
 LINE_PRICE_REQUIRED:'Her kalemin birim fiyatı sıfırdan büyük olmalı.',
 COMPANY_PROFILE_REQUIRED:'Teklif göndermeden önce "Firma bilgileri" tanımlanmalı.',
 BANK_ACCOUNT_REQUIRED:'Teklifin para birimi için "Firma bilgileri"nde banka hesabı tanımlı değil.',
 QUOTE_EXPIRED:'Teklifin geçerlilik süresi dolmuş. Kabul için önce revize edip yeniden gönderin.',
 INVALID_REFERENCE:'Referans en çok 100 karakter olabilir.',
 INVALID_REVISION:'Revizyon numarası geçersiz.',
 REASON_REQUIRED:'Gerekçe yazılmalı.',
 // Sipariş, parça kartı, iş emri, dış proses türü (Adım 09).
 INVALID_NAME:'Ad en çok 100 karakter olmalı ve boş bırakılamaz (parça adı en çok 500).',
 DUPLICATE_NAME:'Bu adla bir kayıt zaten var. (Dış proses türünde aynı ad yalnız farklı aşamayla ikinci kez eklenebilir.)',
 INVALID_STAGE:'Aşamayı seçin (talaşlı imalat öncesi / sonrası).',
 // Malzeme fiyat listesi (K-098).
 INVALID_DENSITY:'Yoğunluk sıfırdan büyük, en çok 30 g/cm³ ve en çok 4 ondalık basamak olmalı (ör. 2,81).',
 INVALID_PRICE:'Fiyat 0 veya daha büyük bir sayı olmalı (en çok 4 ondalık basamak).',
 INVALID_STANDARD:'Standart en çok 100 karakter olabilir.',
 INVALID_CUSTOMER_PO:'Müşteri sipariş numarası girilmeli (en çok 100 karakter).',
 DUPLICATE_CUSTOMER_PO:'Bu müşteride aynı sipariş numarası (PO) zaten kayıtlı.',
 QUOTE_NOT_ACCEPTED:'Yalnız müşterinin kabul ettiği teklif siparişe dönüştürülebilir.',
 UNKNOWN_QUOTE_LINE:'Kalem siparişin teklifinde bulunamadı. Sayfayı yenileyin.',
 ORDER_HAS_NO_LINES:'Siparişte en az bir kalem olmalı.',
 ORDER_NOT_EDITABLE:'Yalnız taslak sipariş düzenlenebilir. Onaylı siparişte kalem bilgisi, termin ve iptal kalem üzerinden yapılır.',
 INVALID_ORDER_STATUS:'Bu işlem siparişin şu anki durumunda yapılamaz. Güncel hâl yüklendi.',
 DUE_DATE_REQUIRED:'Onaydan önce sipariş termini girilmeli.',
 DUE_DATE_IN_PAST:'Termin bugünden önce olamaz.',
 LINE_NOT_OPEN:'Bu kalem iptal edilmiş veya kapanmış.',
 WORK_ORDER_STARTED:'Adımı başlamış veya tamamlanmış iş emri iptal edilemez.',
 WORK_ORDER_NOT_OPEN:'İptal edilmiş iş emri değiştirilemez.',
 PART_INACTIVE:'Bu parçanın kartı pasif. Sistem yöneticisine bildirin veya kalemi çıkarın.',
 UNKNOWN_PROCESS_TYPE:'Dış proses türü bulunamadı. Sayfayı yenileyin.',
 PROCESS_TYPE_INACTIVE:'Pasif dış proses türü yeni kaleme eklenemez.',
 INVALID_PROCESS:'Dış proses satırlarını kontrol edin (tür ve aşama seçili; en çok 20 satır).',
 INVALID_LOT_NO:'Kafile no en çok 60 karakter olabilir.',
 INVALID_MATERIAL:'Malzeme cinsi ve ölçüsü en çok 100 karakter olabilir.',
 INVALID_DUE_DATE:'Termin tarihini kontrol edin.',
 INVALID_ORDER_DATE:'Sipariş tarihini kontrol edin.',
 INVALID_URGENT:'Acil işaretini kontrol edin.',
 INVALID_NOTE:'Not çok uzun; kısaltın.',
 // İş emri hazırlığı, tanımlar, personel (Adım 10).
 INVALID_CODE:'Kod büyük harf, rakam ve - / . _ karakterlerinden oluşmalı.',
 DUPLICATE_CODE:'Bu kod zaten kullanılıyor.',
 INVALID_KIND:'Ekipman türünü seçin.',
 INVALID_MACHINE_GROUP:'Tezgâh grubu yalnız tezgâh/makinede seçilir ve etkin olmalı.',
 INVALID_CATEGORY:'Kategoriyi seçin.',
 INVALID_REQUIRES_MACHINE_GROUP:'Tezgâh grubu zorunluluğunu kontrol edin.',
 INVALID_EXECUTION_FLAGS:'İmalat / Fason işaretlerini kontrol edin.',
 EXECUTION_REQUIRED:'İşlem türü için "İmalat" veya "Fason" seçeneklerinden en az biri işaretli olmalı.',
 OPERATION_EXECUTION_NOT_ALLOWED:'Seçilen işlem türü bu yapılış şeklinde (İmalat / Fason) kullanılamaz. Türü değiştirin veya Tanımlar > İşlem türleri ekranında işaretleyin.',
 READ_ONLY_FIELD:'Bu alan değiştirilemez (sistem kaydının kategorisi / kullanımı veya eklenmiş türün kod ön eki).',
 DEFINITION_IN_USE:'Bu kayıt kullanılmış, silinemez. Kullanımdan kaldırmak için pasife alın.',
 SYSTEM_DEFINITION:'Sistem kaydı silinemez. Kullanımdan kaldırmak için pasife alın.',
 INVALID_DEPARTMENT:'Bölümü seçin.',
 INVALID_EMPLOYEE_NO:'Sicil no harf, rakam ve - / . _ içerebilir (en çok 30).',
 DUPLICATE_EMPLOYEE_NO:'Bu sicil no başka personelde kayıtlı.',
 INVALID_JOB_TITLE:'Görev seçin (etkin olmalı).',
 INVALID_USER:'Giriş hesabı bulunamadı.',
 USER_ALREADY_LINKED:'Bu giriş hesabı başka bir personele bağlı.',
 INVALID_STAFF:'Seçilen personel bulunamadı veya pasif.',
 INVALID_OPERATIONS:'İşlem sırasını kontrol edin (en çok 60 adım).',
 INVALID_OPERATION:'İşlem satırlarını kontrol edin: her satırda işlem türü (dış proseste dış proses türü) seçilmeli.',
 INVALID_SHEET:'Operasyon föyünü kontrol edin (alt operasyon en çok 20, her biri en çok 100 karakter).',
 INVALID_MINUTES:'Süreler dakika olarak sıfır veya pozitif sayı olmalı (en çok 2 ondalık).',
 INVALID_MEASUREMENT_RATIO:'Ölçüm aralığı 0–100 arasında olmalı.',
 INVALID_CAM:'CAM/tasarım alanlarını kontrol edin.',
 INVALID_DATE:'Tarihi kontrol edin.',
 INVALID_FIRST_ARTICLE:'İlk ürün işaretini kontrol edin.',
 UNKNOWN_OPERATION_TYPE:'İşlem türü bulunamadı veya pasif.',
 UNKNOWN_MACHINE_GROUP:'Tezgâh grubu bulunamadı veya pasif.',
 UNKNOWN_MACHINE:'Makine bulunamadı veya pasif.',
 PROCESS_STANDARD_REQUIRED:'Dış proses adımlarında uygulanacak standart yazılmalı (ör. MIL-A-8625 Tip II).',
 INVALID_PROCESS_STANDARD:'Uygulanacak standart en çok 200 karakter olabilir ve yalnız dış proses adımına yazılır.',
 ORDER_PROCESS_MISSING:'Siparişte tanımlı bir dış proses işlem sırasında yok. Adımı ekleyin veya siparişteki dış prosesi değiştirin.',
 PURCHASE_STEP_NOT_ALLOWED:'Hazır alım adımında yalnız sipariş, kontrol, paketleme ve sevkiyat işlemleri seçilebilir. İşlem gerekiyorsa yapılışı "Fason" seçin.',
 SHEET_NOT_ALLOWED:'Operasyon föyü yalnız yapılışı İmalat olan talaşlı adımda olur.',
 MACHINE_GROUP_MISMATCH:'Seçilen makine bu tezgâh grubunda değil.',
 MACHINE_GROUP_REQUIRED:'Talaşlı adımlarda tezgâh grubu seçilmeli.',
 MACHINE_GROUP_REQUIRED_FOR_MACHINE:'Tezgâh için tezgâh grubu seçin (ölçüm aleti ve diğer ekipmanda grup yoktur). Grubu olmayan eski tezgâh yalnız pasife alınabilir.',
 DESCRIPTION_REQUIRED:'"Diğer" işlem türünde açıklama yazılmalı.',
 MATERIAL_READY_REQUIRED:'Üretime açmak için "Malzeme hazır" beyanı gerekli.',
 LOT_NO_REQUIRED:'Üretime açmadan önce sipariş kaleminde kafile no girilmeli.',
 OPERATIONS_REQUIRED:'Üretime açmak için işlem sırası girilmeli.',
 WORK_ORDER_NOT_PLANNED:'İş emri zaten üretimde veya iptal edilmiş. Güncel hâl yüklendi.',
 ORDER_NOT_CONFIRMED:'Siparişi onaylı olmayan iş emri üretime açılamaz.',
 DELIVERY_NOT_DEAD:'Bu teslim artık başarısız durumda değil; yeniden başlatılamaz. Güncel durum yüklendi.',
 // Atölye, ilk parça, ölçüm ve uygunsuzluk (Adım 11).
 INVALID_PIN:'PIN 6 rakam olmalı.',
 INVALID_NEW_PIN:'Yeni PIN 6 rakam olmalı.',
 WEAK_PIN:'Bu PIN çok kolay tahmin edilir (111111, 123456 gibi). Başka bir PIN seçin.',
 PIN_UNCHANGED:'Yeni PIN eskisinden farklı olmalı.',
 PIN_INVALID:'PIN hatalı.',
 PIN_LOCKED:'Çok fazla hatalı PIN girildi; bu kişinin PIN\'i kilitlendi (15 dakika; tekrarlanırsa 30–60 dakika). Yönetici kilidi açabilir.',
 PIN_NOT_SET:'Bu kişiye henüz PIN verilmedi. Yönetici Tanımlar → Personel ekranından PIN verir.',
 PIN_CHANGE_REQUIRED:'Geçici veya eski (6 haneden kısa) PIN ile işlem yapılamaz. Önce kendi 6 haneli PIN\'inizi belirleyin.',
 STAFF_NOT_AVAILABLE:'Personel bulunamadı veya pasif.',
 CUSTOMER_PO_REQUIRED:'Müşteri sipariş numarası (PO) girilmeden sevk edilemez. Siparişler ekranından PO girin.',
 CUSTOMER_PO_ALREADY_SET:'Bu siparişin PO numarası zaten girilmiş.',
 RECEIVER_REQUIRED:'Teslim alan personeli seçin; kişi kendi PIN kodunu girer.',
 INVALID_STAFF:'Personeli seçin.',
 QUALITY_STAFF_REQUIRED:'Bu işlemi yalnız kalite bölümündeki personel yapabilir.',
 STAFF_NOT_AUTHORIZED_FOR_STEP:'Bu kişinin görevi bu adımda bu işlemi yapmaya yetkili değil. Yetkiler Tanımlar > Görevler ekranında belirlenir.',
 INVALID_STEP_ROLE:'Görevin adım yetkisi işaretlerini kontrol edin.',
 SHIPPING_FROM_OFFICE:'Sevkiyat adımı tabletten işlenmez; ofisteki Sevkiyat ekranından sevk kaydı girilince kendiliğinden ilerler.',
 SHIPMENT_QUANTITY_EXCEEDS:'Sevk edilebilir adetten fazlası girilemez. Adet, sevkiyattan önceki adımda sağlam kayıt girildikçe artar.',
 // Tedarikçi ve dış proses (K-075…K-077).
 PARTY_ALREADY_SUPPLIER:'Bu cari zaten tedarikçi olarak kayıtlı.',
 SUPPLIER_CODE_TAKEN:'Bu tedarikçi kodu kullanılıyor; başka üç harf seçin.',
 SUPPLIER_CODE_REQUIRED:'Unvandan kod çıkarılamadı; üç harfli kodu elle yazın.',
 INVALID_SUPPLIER_CODE:'Tedarikçi kodu üç harf olmalı (ör. KAP).',
 INVALID_APPROVAL_STATUS:'Onay durumunu seçin.',
 INVALID_PROCESS_TYPES:'Dış proses türü seçimini kontrol edin (pasif tür yeni eklenemez).',
 INVALID_SUPPLIER:'Tedarikçi seçin.',
 SUPPLIER_INACTIVE:'Tedarikçi pasif; dış proses gönderilemez ve satın alma siparişi verilemez.',
 SUPPLIER_NOT_APPROVED:'Tedarikçi onaysız; onaysız tedarikçiye dış proses gönderilemez ve satın alma siparişi onaylanamaz. Tedarikçiler ekranından onay durumunu kontrol edin.',
 SUPPLIER_APPROVAL_EXPIRED:'Tedarikçinin onay süresi geçmiş; gönderim için onayın yenilenmesi gerekir.',
 SUPPLIER_CANNOT_PERFORM:'Bu tedarikçinin kartında bu işlem yok. Tedarikçi kartında yapabildiği dış prosesleri (veya fason işaretini) kontrol edin.',
 NOT_EXTERNAL_STEP:'Bu adım dış proses / fason adımı değil veya tabletten işlenmiş eski bir adım.',
 DISPATCH_QUANTITY_EXCEEDS:'Gönderilebilir adetten fazlası gönderilemez. Dışarıdaki ve GKK bekleyen parçalar tekrar gönderilemez.',
 INVALID_RETURN_DATE:'Beklenen dönüş tarihi gidiş tarihinden önce olamaz.',
 LOSS_BALANCE_CHANGED:'Kayıp miktarı kalan miktarla eşleşmiyor. Gönderimi yenileyin.',
 DISPATCH_STATUS_INVALID:'Gönderim bu işlem için uygun durumda değil (kapanmış veya iptal).',
 DISPATCH_HAS_RECEIPTS:'Dönüşü kaydedilmiş gönderim iptal edilemez.',
 RECEIPT_QUANTITY_EXCEEDS:'Gelen adet, dönmesi beklenen adetten fazla olamaz.',
 RECEIPT_ALREADY_DECIDED:'Bu dönüş için GKK kararı zaten verilmiş.',
 DECISION_QUANTITY_MISMATCH:'Kabul + ret, gelen adede eşit olmalı.',
 QUALITY_STAFF_ACCOUNT_REQUIRED:'GKK kararı için giriş hesabınız bir personel kaydına bağlı olmalı (Tanımlar → Personel → Giriş hesabı).',
 // Depo (K-079…K-082).
 PURCHASE_REQUEST_EXISTS:'Bu çıkış isteği için satın alma talebi zaten açık.',
 NO_SHORTAGE:'Stok yeterli; satın almaya aktarılacak eksik yok.',
 INVALID_PURCHASE_REQUEST:'Satın alma talebi geçersiz.',
 PURCHASE_REQUEST_STATUS_INVALID:'Satın alma talebi bu işlem için uygun durumda değil.',
 PURCHASE_REQUEST_MISMATCH:'Mal kabul, talepteki malzemeyle aynı olmalı.',
 PURCHASE_REQUEST_HAS_RECEIPTS:'Mal kabulü yapılmış talep iptal edilemez.',
 // Satın alma siparişi (K-099).
 PURCHASE_REQUEST_ON_ORDER:'Talep bir satın alma siparişine bağlı; işlemi Satın alma → Talepler ve siparişler ekranında siparişten yapın.',
 PURCHASE_ORDER_STATUS_INVALID:'Satın alma siparişi bu işlem için uygun durumda değil.',
 PURCHASE_ORDER_HAS_RECEIPTS:'Mal kabulü yapılmış satın alma siparişi iptal edilemez.',
 PURCHASE_ORDER_OVER_RECEIPT:'Gelen adet, sipariş kalemindeki kalan adedi aşıyor.',
 PURCHASE_ORDER_LINE_MISMATCH:'Sipariş kalemi bu işle uyuşmuyor (malzeme / talep veya iş emri adımı aynı olmalı).',
 PURCHASE_ORDER_SUPPLIER_MISMATCH:'Tedarikçi, satın alma siparişindeki tedarikçiyle aynı olmalı.',
 INVALID_PURCHASE_ORDER_LINE:'Satın alma siparişi kalemi geçersiz.',
 PURCHASE_ORDER_LINE_REQUIRED:'Talep bir satın alma siparişine bağlı; mal kabulde "Satın alma siparişi kalemi"ni seçin (sipariş taslak veya onaylıysa önce tedarikçiye gönderilmeli).',
 LINES_REQUIRED:'En az bir kalem girin.',
 // Tezgâh bakımı (K-106).
 INVALID_INTERVAL_DAYS:'Bakım aralığı 1–3650 gün olmalı.',
 INVALID_PLAN:'Bakım planını seçin.',
 INVALID_INSTRUCTIONS:'Talimat en çok 2000 karakter olabilir.',
 NOTHING_TO_UPDATE:'Değiştirilecek bir alan yok.',
 INVALID_DURATION:'Süreyi dakika olarak girin (1–100000).',
 INVALID_WORK_DONE:'Yapılan işi yazın (en çok 2000 karakter).',
 PLAN_NAME_TAKEN:'Bu tezgâhta aynı adlı bir bakım planı zaten var.',
 PLAN_HAS_OPEN_ORDER:'Bu planın açık veya süren bir bakım emri var; önce onu tamamlayın ya da iptal edin.',
 PLAN_INACTIVE:'Pasif plandan bakım emri açılamaz.',
 PLAN_NOT_ALLOWED:'Arıza emri plana bağlanmaz.',
 MACHINE_FROM_PLAN:'Planlı bakımda tezgâh plandan alınır.',
 INVALID_MAINTENANCE_STATUS:'Emir bu durumda bu işlemi kabul etmiyor; sayfayı yenileyin.',
 // Planlama (K-108).
 SHIFTS_OVERLAP:'Aynı gündeki çalışma aralıkları çakışıyor.',
 INVALID_SHIFT_TIME:'Saatleri SS:DD biçiminde yazın; bitiş başlangıçtan sonra olmalı (en geç 24:00).',
 INVALID_SHIFTS:'Çalışma aralıkları geçersiz (en çok 50 aralık).',
 INVALID_WEEKDAY:'Haftanın günü geçersiz.',
 CALENDAR_EXCEPTION_EXISTS:'Bu tarih için zaten bir özel gün kaydı var. Önce onu silin.',
 INVALID_EXCEPTION:'Özel gün kaydı bulunamadı.',
 CALENDAR_MISSING:'Firma takvimi bulunamadı. Sistem yöneticisine bildirin.',
 MACHINE_NOT_COMPATIBLE:'Bu adım bu tezgâha konamaz: adımın tezgâh grubundaki bir tezgâh seçin.',
 OPERATION_NOT_SCHEDULABLE:'Yalnız üretime açılmış iş emirlerinin başlamamış, içeride yapılan adımları sıralanabilir. Sayfayı yenileyin.',
 MACHINE_INACTIVE:'Tezgâh pasif; sırası düzenlenemez.',
 INVALID_SCHEDULE_OPERATIONS:'Sıradaki adımlardan biri bulunamadı. Sayfayı yenileyin.',
 DUPLICATE_OPERATION:'Aynı adım listede iki kez geçiyor.',
 // FAI raporu (K-107).
 FAI_NOT_APPROVED:'Bu iş emri "İlk ürün" işaretli: onaylı FAI raporu olmadan kalite onayı (COC) verilemez ve sevk edilemez. Kalite → FAI raporları ekranından raporu tamamlayıp onaylayın.',
 FAI_NOT_REQUIRED:'Bu iş emri "İlk ürün" işaretli değil; FAI raporu açılmaz.',
 FAI_EXISTS:'Bu iş emrinin geçerli bir FAI raporu zaten var.',
 FAI_STATUS_INVALID:'Rapor bu işlem için uygun durumda değil. Sayfayı yenileyin.',
 FAI_NO_CHARACTERISTICS:'Form 3\'te en az bir karakteristik olmalı.',
 FAI_RESULT_MISSING:'Form 3\'te sonucu girilmemiş karakteristik var.',
 FAI_NONCONFORMANCE_REQUIRED:'Uygun olmayan karakteristiklere uygunsuzluk (UYG) numarası yazılmalı.',
 FAI_TEST_RESULT_MISSING:'Form 2\'deki testlerin sonucu girilmeli.',
 INVALID_FAI_TYPE:'FAI türünü seçin.',
 INVALID_FAI_REASON:'FAI nedenini seçin.',
 REASON_NOTE_REQUIRED:'Kısmi FAI ve "Diğer" neden için açıklama yazın.',
 INVALID_REASON_NOTE:'Açıklama en çok 500 karakter olabilir.',
 INVALID_FORM1:'Form 1 alanlarını kontrol edin (en çok 200 karakter).',
 INVALID_FORM2:'Form 2 satırlarını kontrol edin: her satırda ad dolu olmalı.',
 INVALID_FORM3:'Form 3 satırlarını kontrol edin: nominal ve sınırlar sayı olmalı (en çok 4 ondalık).',
 WORK_ORDER_CANCELLED:'İş emri iptal edilmiş.',
 MACHINE_UNDER_MAINTENANCE:'Bu tezgâh bakımda veya arızalı. Bakım / arıza emri kapanmadan bu tezgâhta iş başlatılamaz.',
 // Tedarikçi değerlendirme ve sertifikaları (K-100).
 INVALID_YEAR:'Yıl geçersiz (2000 ile bu yıl arası).',
 INVALID_PRICE_SCORE:'Fiyat puanı 1 ile 5 arası olmalı.',
 INVALID_COMMUNICATION_SCORE:'İletişim / doküman puanı 1 ile 5 arası olmalı.',
 EVALUATION_EXISTS:'Bu tedarikçi için o yılın değerlendirmesi zaten var; listeden açıp güncelleyin.',
 EVALUATION_COMPLETED:'Tamamlanmış değerlendirme değiştirilemez.',
 INVALID_CERTIFICATE_KIND:'Belge türünü seçin.',
 INVALID_CERTIFICATE_NAME:'"Diğer" türünde belge adı zorunlu (en çok 120 karakter); diğer türlerde ad girilmez.',
 INVALID_DOCUMENT_NO:'Belge no zorunlu, en çok 100 karakter.',
 INVALID_ISSUER:'Veren kuruluş en çok 120 karakter.',
 CERTIFICATE_EXISTS:'Bu türde aynı belge no zaten kayıtlı.',
 CERTIFICATE_REMOVED:'Belge kaldırılmış; değiştirilemez.',
 TOO_MANY_LINES:'Bir siparişte en çok 100 kalem olabilir.',
 DUPLICATE_PURCHASE_REQUEST:'Aynı talep iki kaleme bağlanamaz.',
 INVALID_PRICE:'Birim fiyat geçersiz (en çok 4 ondalık, negatif olamaz).',
 INVALID_SUPPLIER_REFERENCE:'Tedarikçi teklif no geçersiz.',
 INVALID_PAYMENT_TERMS:'Ödeme şartı geçersiz.',
 INVALID_DELIVERY_TERMS:'Teslim şartı geçersiz.',
 INVALID_ORDER_NO:'Sipariş no en çok 50 karakter.',
 INVALID_TOOLS:'Takım listesini kontrol edin: yalnız etkin kesici takım / tutucu kartı, adet 1–999, en çok 30 satır.',
 INVALID_REQUEST:'Çıkış isteği geçersiz.',
 REQUEST_NOT_OPEN:'Çıkış isteği açık değil (kapanmış veya iptal).',
 REQUEST_HAS_RESERVATIONS:'Tahsis bağlanmış istek iptal edilemez; önce tahsisi iptal edin.',
 REQUEST_MISMATCH:'Tahsis, isteğin iş emri ve malzemesiyle aynı olmalı.',
 REQUEST_QUANTITY_EXCEEDS:'Tahsis, isteğin kalan adedini aşamaz.',
 INSTRUMENT_CODE_TAKEN:'Bu cihaz kodu kullanılıyor.',
 SERIAL_NO_TAKEN:'Bu seri no başka bir cihazda kayıtlı.',
 INVALID_INSTRUMENT_CODE:'Cihaz kodu harf, rakam ve . / _ - içerebilir (en çok 30).',
 INVALID_INTERVAL:'Kalibrasyon periyodu 1–120 ay olmalı.',
 INSTRUMENT_SCRAPPED:'Hurdaya ayrılmış cihaza kalibrasyon girilemez.',
 LOCATION_CODE_TAKEN:'Bu raf kodu kullanılıyor.',
 INVALID_LOCATION_CODE:'Raf kodu harf, rakam ve . / _ - içerebilir (en çok 30).',
 INVALID_LOCATION:'Raf seçin (pasif raf seçilemez).',
 INVALID_CAPACITY:'Kapasite sıfırdan büyük bir adet olmalı.',
 ITEM_CODE_TAKEN:'Bu stok kodu kullanılıyor.',
 INVALID_ITEM_CODE:'Stok kodu harf, rakam ve . / _ - içerebilir (en çok 40).',
 INVALID_ITEM_KIND:'Malzeme türünü seçin (tür pasifse önce Stok türleri\'nden etkinleştirin).',
 DUPLICATE_PREFIX:'Bu kod ön eki başka bir türde kullanılıyor.',
 INVALID_PREFIX:'Kod ön eki 2–4 harf olmalı (Türkçe karakter olmadan, ör. YM).',
 INVALID_USAGE:'Kullanım biçimini seçin.',
 DUPLICATE_LINE:'Aynı kalem iki kez gönderildi.',
 INVALID_ITEM:'Malzeme seçin.',
 ITEM_INACTIVE:'Malzeme kartı pasif.',
 LOT_NO_TAKEN:'Bu firmadan bu malzemenin aynı lot numarası zaten kabul edilmiş.',
 LOT_ALREADY_DECIDED:'Bu lot için GKK kararı zaten verilmiş.',
 CERTIFICATE_REQUIRED:'Sertifika numarası olmadan lot serbest bırakılamaz.',
 LOT_NOT_RELEASED:'Lot serbest değil (karantinada veya reddedilmiş); tahsis / çıkış yapılamaz.',
 STOCK_NOT_AVAILABLE:'Kullanılabilir adetten fazlası tahsis edilemez.',
 SHELF_NOT_ASSIGNED:'Etkin bir raf seçin ve rafı Depolar sekmesinden bir depoya bağlayın.',
 SHELF_ALREADY_ASSIGNED:'Bu raf pasif veya zaten bir depoya bağlı. Listeyi yenileyin.',
 WAREHOUSE_CODE_TAKEN:'Depo kodu kullanımda.',
 COUNT_CHANGED:'Sayım sonrası lot hareketi var veya raf değişti. Lotu yeniden kontrol edin.',
 WHOLE_LOT_REQUIRED:'Transfer için güncel lot bakiyesinin tamamı gerekli. Listeyi yenileyin.',
 DOCUMENT_STATE:'Fiş bu işlem için uygun durumda değil. Listeyi yenileyin.',
 UNIT_EXISTS:'Birim kodu zaten kayıtlı.',
 INVALID_TOOL:'Etkin bir kesici takım veya tutucu seçin.',
 INVALID_RECIPIENT:'Etkin kullanıcı hesabı olan bir personel seçin.',
 LOT_IN_TRANSIT:'Lot yolda. Önce transferi teslim alın.',
 SHELF_IN_TRANSIT:'Bu rafa gelen transfer var. Teslim alınmadan raf pasife alınamaz.',
 STOCK_RESERVED:'Bakiye, tahsis edilmiş adedin altına düşürülemez.',
 NEGATIVE_STOCK:'Stok eksiye düşemez.',
 WORK_ORDER_CLOSED:'İş emri iptal edilmiş veya tamamlanmış.',
 RESERVATION_NOT_ACTIVE:'Tahsis etkin değil (tamamı verilmiş veya iptal).',
 ISSUE_QUANTITY_EXCEEDS:'Çıkış adedi, tahsisin kalanını aşamaz.',
 RETURN_QUANTITY_EXCEEDS:'İade adedi, çıkış adedini aşamaz.',
 MATERIAL_NOT_ISSUED:'Bu iş emrine tahsis edilen malzemenin çıkış fişi kesilmeden ilk talaşlı adım başlatılamaz (Depo → Tahsis ve çıkış).',
 EXTERNAL_FROM_OFFICE:'Dış proses / fason adımı tabletten işlenmez; Üretim → Dış proses ekranından gönderim ve dönüş kaydıyla ilerler.',
 SHIPMENT_STATUS_INVALID:'Sevkiyatın durumu bu işleme uygun değil. Sayfayı yenileyip yeniden deneyin.',
 INVALID_WORK_ORDER:'İş emri bulunamadı.',
 INVALID_RESULT:'Denetim sonucunu seçin (kabul veya ret).',
 INVALID_WAYBILL:'İrsaliye numarasını kontrol edin (en çok 50 karakter).',
 INVALID_CARRIER:'Taşıyıcı / teslim alan bilgisini kontrol edin (en çok 200 karakter).',
 SHOP_TERMINAL_REQUIRED:'Üretim adımının işlemleri atölye tabletinden (atölye terminali hesabından) yapılır; bu hesaptan yalnız kalite işlemleri yapılır.',
 QUALITY_ACCOUNT_REQUIRED:'Kontrol adımının kaydı kalite hesabından girilir; bu hesabın kalite kararı yetkisi yok.',
 SELF_CHECK_NOT_ALLOWED:'Kaydı giren kişi kendi kaydını onaylayamaz; başka bir kalite personeli onaylamalı.',
 WORK_ORDER_NOT_RELEASED:'İş emri üretimde değil.',
 OPERATION_ALREADY_STARTED:'Bu adım zaten başlatılmış. Güncel hâl yüklendi.',
 OPERATION_NOT_STARTED:'Adım başlatılmamış veya bitmiş. Güncel hâl yüklendi.',
 OPERATION_COMPLETED:'Adım bitmiş; kaydı değiştirilemez.',
 PREVIOUS_STEP_NOT_COMPLETED:'Önceki adımlar bitmeden bu işlem yapılamaz.',
 PREVIOUS_STEP_NO_GOOD:'Önceki adımda henüz sağlam parça yok.',
 STOCK_ISSUE_PENDING:'Önceki dış proses adımından kabul edilen parçalar depoda. Depo → Yarı mamul sekmesinden üretime verilmeden bu adım başlamaz / kapanmaz.',
 ALREADY_STORED:'Bu GKK kaydı zaten depoya alınmış. Güncel hâl yüklendi.',
 QUANTITY_EXCEEDS_STOCK:'Verilen adet raftaki kalanı aşıyor.',
 NEXT_STEP_COMPLETED:'Sonraki adım bitmiş; bu parça üretime verilemez.',
 SEMI_FINISHED_LEGACY:'Bu kayıt depo köprüsünden önce doğrudan sonraki adıma geçmiş; depodan verilmez.',
 MACHINE_REQUIRED:'Bu adımda çalışılan tezgâhı seçin.',
 MACHINE_CHANGE_REASON_REQUIRED:'Planlanandan farklı tezgâh seçtiniz; nedenini yazın.',
 INVALID_MACHINE:'Seçilen makine bulunamadı, pasif veya tezgâh değil.',
 SETUP_NOT_APPLICABLE:'Bu adımda ayar açılmaz.',
 FIRST_PIECE_PENDING:'İlk parça kalite kararı bekliyor.',
 FIRST_PIECE_NOT_PENDING:'Bu ayarın ilk parçası zaten karara bağlanmış. Güncel hâl yüklendi.',
 FIRST_PIECE_NOT_APPROVED:'İlk parça kalite tarafından onaylanmadan adet girilemez.',
 FIRST_PIECE_NOT_MEASURED:'Onay için ilk parçada bütün ölçüler ölçülmüş olmalı.',
 FIRST_PIECE_HAS_FAILURES:'İlk parçada tolerans dışı ölçü var; onaylanamaz. Reddedip uygunsuzluk açın.',
 NO_CHARACTERISTICS:'Bu adımda ölçü tanımlı değil; ilk parça doğrudan karara bağlanır.',
 UNKNOWN_CHARACTERISTIC:'Ölçü bu adıma ait değil. Sayfayı yenileyin.',
 INVALID_MEASUREMENT:'Ölçüm değerlerini kontrol edin (sayı veya uygun/uygun değil).',
 DUPLICATE_MEASUREMENT:'Aynı parça ve ölçü iki kez girilmiş.',
 FAILED_PIECES_NOT_COUNTED:'Tolerans dışı ölçülen parçalar hatalı adede sayılmalı.',
 NOT_A_QUANTITY_STEP:'Bu adımda adet girilmez; yalnız başlatılıp bitirilir.',
 QUANTITY_EXCEEDS_AVAILABLE:'Girilen adet, önceki adımdan gelen sağlam adedi aşıyor.',
 NONCONFORMANCE_DESCRIPTION_REQUIRED:'Hatalı adet veya red için uygunsuzluk açıklaması yazın.',
 INVALID_DESCRIPTION:'Açıklama en çok 2000 karakter olabilir.',
 INVALID_DECISION:'Kararı seçin.',
 ENTRY_NOT_PENDING:'Bu kayıt zaten onaylanmış veya iptal edilmiş. Güncel hâl yüklendi.',
 ENTRIES_PENDING_CHECK:'Kontrol bekleyen kayıtlar var; önce kalite onaylamalı.',
 NONCONFORMANCE_OPEN:'Açık uygunsuzluk raporu var; önce kalite karar vermeli.',
 NO_ENTRIES:'Adımı bitirmek için en az bir adet kaydı gerekli.',
 FIRST_ARTICLE_JOIN_INVALID:'İlk ürünlerin katılacağı adım, ilk ürün üretiminden sonraki tek bir seri adım olmalı.',
 SHORT_CLOSE_REASON_REQUIRED:'Kalan adet var. Adımı eksik kapatmak için gerekçe yazın.',
 ENTRY_ALREADY_CANCELLED:'Kayıt zaten iptal edilmiş.',
 ENTRY_HAS_NONCONFORMANCE:'Uygunsuzluk raporu açılmış kayıt iptal edilemez.',
 ENTRY_QUANTITY_USED:'Bu kaydın adedi sonraki adımda kullanıldı; iptal edilemez.',
 INVALID_DISPOSITION:'Kararı seçin (hurda, yeniden işlem, olduğu gibi kullan, iade).',
 DEVIATION_NO_REQUIRED:'Olduğu gibi kullanmak için müşteri sapma onay numarası gerekli.',
 INVALID_DEVIATION_NO:'Sapma onay numarası en çok 100 karakter olabilir.',
 NONCONFORMANCE_NOT_OPEN:'Bu rapora zaten karar verilmiş. Güncel hâl yüklendi.',
 NONCONFORMANCE_NOT_IN_REWORK:'Rapor yeniden işlemde değil.',
 INVALID_ACCEPTED_QUANTITY:'Kabul edilen adet, rapordaki adedi aşamaz.',
 OPERATION_STARTED:'Başlamış adımlar değiştirilemez, silinemez ve yeri değişemez.',
 CHARACTERISTICS_NOT_ALLOWED:'Ölçü yalnız İmalat talaşlı adımlarına ve İmalat / Hazır alım kontrol adımlarına girilir.',
 DUPLICATE_BALLOON:'Aynı adımda aynı balon no iki kez girilmiş.',
 INVALID_CHARACTERISTIC:'Ölçü satırını kontrol edin (balon no zorunlu, en çok 100 ölçü).',
 INVALID_LIMITS:'Ölçüde nominal, alt ve üst limit sayı olmalı; alt limit üst limitten büyük olamaz.',
 // Balon listesi (K-090).
 DUPLICATE_BALLOON_NO:'Balon listesinde aynı balon no iki kez geçiyor (büyük/küçük harf farkı sayılmaz).',
 INVALID_BALLOON_NO:'Balon no zorunlu, en çok 20 karakter.',
 // DÖF (CAPA, K-094).
 CAPA_EXISTS:'Bu uygunsuzluk raporuna zaten bir DÖF açılmış.',
 CAPA_NOT_OPEN:'DÖF kapalı veya iptal edilmiş; değiştirilemez. Güncel hâl yüklendi.',
 STEP_LOCKED:'Etkin kararı verildiği için D1–D7 değiştirilemez.',
 STEPS_INCOMPLETE:'Önce gerekli adımları tamamlayın.',
 EFFECTIVENESS_REQUIRED:'Kapatmak için önce "Etkin" kararı verilmeli.',
 ALREADY_EFFECTIVE:'Bu DÖF için etkin kararı zaten verilmiş.',
 OWNER_NOT_ACTIVE:'Seçilen sorumlu etkin bir kullanıcı değil.',
 NONCONFORMANCE_NOT_FOUND:'Uygunsuzluk raporu bulunamadı.',
 INVALID_NONCONFORMANCE:'Uygunsuzluk raporu seçin.',
 STEP_CONTENT_REQUIRED:'Tamamlanan adımın içeriği boş olamaz.',
 INVALID_STEP:'Adım geçersiz.',
 INVALID_STEP_CONTENT:'Adım içeriği en çok 4000 karakter olabilir.',
 INVALID_TITLE:'Konu zorunlu, en çok 200 karakter.',
 INVALID_OWNER:'Sorumlu seçin.',
 INVALID_METHOD:'DÖF yöntemi geçersiz.',
 INVALID_EVIDENCE:'Kanıt zorunlu (en çok 2000 karakter); belge yeri en çok 300 karakter.',
 INVALID_EFFECTIVENESS:'Etkinlik kararını seçin.',
 INVALID_EFFECTIVENESS_NOTE:'Etkinlik değerlendirmesi zorunlu, en çok 2000 karakter.',
 INVALID_CLOSE_NOTE:'Kapanış notu en çok 1000 karakter olabilir.',
 INVALID_CANCEL_REASON:'İptal gerekçesi zorunlu, en çok 500 karakter.',
// Mesaj tablosu sonu.
};
// Backend'e istek atar; başarılıysa JSON verisini, hatalıysa Türkçe mesajlı Error fırlatır.
// idempotencyKey: veri değiştiren komutlarda tekrar koruması anahtarı (aynı işlem tekrar gönderilirse aynı anahtar).
export async function api(path,{method='GET',body,idempotencyKey,binary=false,raw=false,noRetry=false}={}) {
 // API adresi yoksa istek atılmaz.
 if(!base)throw new Error('Uygulamanın API adresi ayarlanmamış. Sistem yöneticinize bildirin.');
 // Sunucu yanıtı.
 let response;
 // Ara katman reddi (K-096): Render önündeki Cloudflare'in bot doğrulaması (HTML 429) veya uyanan sunucunun HTML 502/503/504'ü.
 // Bu yanıtlar backend'e ulaşmamış isteklerdir; yeniden göndermek güvenlidir (komutlarda Idempotency-Key de aynı kalır). ~30 sn boyunca tekrar denenir.
 const edgeRejected=r=>[429,502,503,504].includes(r.status)&&!(r.headers.get('content-type')??'').includes('application/json');
 const waits=[2000,3000,5000,8000,12000];
 for(let attempt=0;;attempt++) {
  // Ağ hatası yakalanır.
  try{
   // Çerezler gönderilir (credentials), CSRF başlığı eklenir, gövde varsa JSON tipi, anahtar varsa Idempotency-Key.
   response=await fetch(base+path,{method,credentials:'include',headers:{'X-ERP-Request':'1',...(body?{'Content-Type':raw?'application/octet-stream':'application/json'}:{}),
    // Tekrar koruması başlığı.
    ...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{})},
    // Gövde JSON'a çevrilir; 30 sn'de yanıt gelmezse istek iptal edilir.
    body:body?(raw?body:JSON.stringify(body)):undefined,signal:AbortSignal.timeout(path.startsWith('/backups')?3600000:30000)});
  // Sunucuya ulaşılamadı veya zaman aşımı.
  }catch{throw new Error('Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.');}
  if(noRetry||!edgeRejected(response)||attempt>=waits.length) break;
  await new Promise(resolve=>setTimeout(resolve,waits[attempt]));
 }
 // Denemeler bittiyse anlaşılır mesaj.
 if(edgeRejected(response)) throw new Error(noRetry?'İşlemin sonucu doğrulanamadı. Tekrar işlem başlatmadan önce kurtarma geçmişini kontrol edin.':'Sunucu bağlantısı şu an kurulamıyor (ara katman engeli). Bir iki dakika sonra tekrar deneyin; veriniz kaybolmadı.');
 // 204 İçerik Yok (ör. çıkış) → null.
 if(response.status===204)return null;
 if(binary&&response.ok){
  if(!response.headers.get('content-disposition')?.startsWith('attachment'))throw Error('Geçersiz dosya yanıtı.');
  return response.blob();
 }
 // Yanıt gövdesi.
 let data;
 // JSON olmayan yanıt (ör. proxy hata sayfası) anlaşılır mesaja çevrilir.
 try{data=await response.json();}catch{throw new Error('Sunucudan beklenmeyen yanıt alındı.');}
 // Başarısız durum kodunda Türkçe mesajlı, HTTP kodlu ve makine okunur kodlu hata fırlatılır.
 if(!response.ok){const error=new Error(messages[data.error]||'İşlem tamamlanamadı. Lütfen tekrar deneyin.');error.status=response.status;error.code=data.error;throw error;}
 // Başarılı veri döner.
 return data;
// api sonu.
}
// Public maintenance health is queried only for a local ERP installation.
export function managedHealthSupported(){
 if(recoveryWorkspace||typeof location==='undefined'||!base)return false;
 try{return ['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&['localhost','127.0.0.1','[::1]'].includes(new URL(base,location.href).hostname);}catch{return false;}
}
export async function managedHealth(id){
 if(!managedHealthSupported())return {managed:false,busy:false,apiReady:true,phase:'idle'};
 const response=await fetch(base+'/health/maintenance'+(id?'?id='+encodeURIComponent(id):''),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000)});
 if(response.status===404||response.status===501)return {managed:false,busy:false,apiReady:true,phase:'idle'};
 if(!response.ok)throw Error('MANAGED_STATUS_UNAVAILABLE');
 const value=await response.json();
 if(typeof value.managed!=='boolean'||typeof value.busy!=='boolean'||typeof value.apiReady!=='boolean'||!['idle','queued','draining','switching','starting','complete','failed','needs_operator'].includes(value.phase))throw Error('MANAGED_STATUS_UNAVAILABLE');
 return value;
}
// Komut anahtarı üretici: aynı içerik tekrar gönderilirse (ör. ağ hatası sonrası) aynı anahtar, içerik değişirse yeni anahtar.
export function commandKeys() {
 // Son gönderilen içerik ve anahtarı.
 let last=null;
 // Anahtar yönetimi.
 return {
  // İçerik için anahtar: değişmediyse öncekini kullanır.
  keyFor(payload) {
   // İçerik metni.
   const text=JSON.stringify(payload);
   // Yeni içerik → yeni anahtar.
   if(!last||last.text!==text) last={text,key:crypto.randomUUID()};
   // Anahtar.
   return last.key;
  // keyFor sonu.
  },
  // Başarılı işlemden sonra sıfırlanır (sonraki işlem yeni anahtar alır).
  reset(){last=null;},
 // Nesne sonu.
 };
// commandKeys sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / API istemcisi (backend ile tek iletişim noktası).
 * Tüm ekranlar backend'e yalnız bu fonksiyonla istek atar. Görevleri: API adresini belirlemek (VITE_API_BASE_URL veya
 * geliştirmede localhost:3000), oturum çerezini göndermek (credentials: include), CSRF için X-ERP-Request başlığını eklemek,
 * veri değiştiren komutlarda Idempotency-Key başlığını eklemek, 30 sn zaman aşımı uygulamak ve backend hata kodlarını
 * kullanıcıya gösterilecek Türkçe mesajlara çevirmek.
 * Hata nesnesi HTTP kodunu (error.status) ve backend kodunu (error.code) taşır; ekranlar 401'de giriş ekranına döner.
 * commandKeys: istemci tekrarı yeni kimlik üretmemeli (docs/v3/api-and-security.md). Aynı içerik yeniden gönderilirse
 * (ör. zaman aşımı sonrası) aynı anahtar kullanılır ve sunucu işi ikinci kez yapmaz; içerik değişirse yeni anahtar üretilir.
 * Yeni bir backend hata kodu eklendiğinde Türkçe karşılığı buraya yazılmalıdır.
 */
