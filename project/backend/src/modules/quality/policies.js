// quality modülünün uygulanmış uç izinleri (migration 20261114000100 ve 20261115000100 ile aynı).
export const QUALITY_PERMISSIONS=Object.freeze({
 // Uygunsuzluk raporları: liste, ayrıntı, çıktı.
 nonconformancesRead:'quality.nonconformances.read',
 // Kalite işlemleri (K-055): ilk parça ölçümü ve kararı, kayıt kontrol onayı, kontrol adımı kaydı, uygunsuzluk kararı, yeniden işlem kontrolü.
 // Uçlar PIN'li atölye uçlarıdır; hesapta bu izin, PIN sahibinde kalite bölümü birlikte aranır.
 inspectionsDecide:'quality.inspections.decide',
 // Balon listesi (K-090; migration 20261128000100): görüntüleme ve girme/düzeltme.
 controlPlansRead:'quality.control-plans.read',
 controlPlansUpdate:'quality.control-plans.update',
 // DÖF (CAPA, K-094; migration 20261128000300): görüntüleme, UYG'den açma, konu/sorumlu/termin, adım ve kanıt, etkinlik kararı, kapatma/iptal.
 correctiveActionsRead:'quality.corrective-actions.read',
 correctiveActionsCreate:'quality.corrective-actions.create',
 correctiveActionsAssign:'quality.corrective-actions.assign',
 correctiveActionsUpdate:'quality.corrective-actions.update',
 correctiveActionsVerify:'quality.corrective-actions.verify-effectiveness',
 correctiveActionsClose:'quality.corrective-actions.close',
 // FAI raporu (K-107; migration 20261213000200): görüntüleme, açma/düzenleme/yeniden doldurma/iptal, gönderme (hazırlayan), onay ve taslağa döndürme.
 faiRead:'quality.fai-reports.read',faiCreate:'quality.fai-reports.create',faiSubmit:'quality.fai-reports.submit',faiApprove:'quality.fai-reports.approve',
 // Denetimler (K-118; migration 20261219000100): görüntüleme, planlama/iptal, yapıldı + bulgu, kapatma.
 // CMM programları (K-119; migration 20261219000200): görüntüleme, kaydetme / düzeltme / geçersiz yapma.
 cmmRead:'quality.cmm-programs.read',cmmManage:'quality.cmm-programs.manage',
 // CMM sütun eşleme (K-120; migration 20261219000300).
 mappingsRead:'quality.column-mappings.read',mappingsManage:'quality.column-mappings.manage',
 // Kalite blokajı (K-121; migration 20261219000400).
 holdsRead:'quality.holds.read',holdsCreate:'quality.holds.create',holdsRelease:'quality.holds.release',
 // Yönetim gözden geçirmesi (K-123; migration 20261222000100): görüntüleme, planlama/iptal, yapıldı + yorum + karar, kapatma.
 reviewsRead:'quality.management-reviews.read',reviewsCreate:'quality.management-reviews.create',reviewsRecord:'quality.management-reviews.record',reviewsClose:'quality.management-reviews.close',
 // Risk ve fırsat kaydı (K-124; migration 20261222000200): görüntüleme, ekleme/düzenleme/gözden geçirme/önlem, kapatma.
 // Hurda (K-125; migration 20261222000300): görüntüleme / rapor, stoktan hurda + hurda alanı + imha + maliyet, satış.
 scrapRead:'quality.scrap.read',scrapManage:'quality.scrap.manage',scrapSales:'quality.scrap.sales',
 // Doküman yönetimi (K-130; migration 20261225000100): görüntüleme, ekleme / düzeltme / gözden geçirme, onay, yürürlükten kaldırma.
 documentsRead:'quality.documents.read',documentsCreate:'quality.documents.create',documentsRelease:'quality.documents.release',documentsObsolete:'quality.documents.obsolete',
 // Şüpheli malzeme (K-128; migration 20261224000100): görüntüleme, kayıt açma + bildirim, karar + iş emrinin sevk engelini kaldırma.
 suspectRead:'quality.suspect-material.read',suspectCreate:'quality.suspect-material.create',suspectDecide:'quality.suspect-material.decide',
 // Kalite hedefleri (K-133; migration 20261225000400): görüntüleme, ekleme / düzeltme / sonuç / kapatma, tutmayan hedefe açıklama.
 objectivesRead:'quality.objectives.read',objectivesManage:'quality.objectives.manage',objectivesExplain:'quality.objectives.explain',
 // Müşteri şikâyetleri (K-142; migration 20261226000500): görüntüleme (sorumlusu karar ve cevap yazar), kayıt + bütün işlemler.
 complaintsRead:'quality.complaints.read',complaintsManage:'quality.complaints.manage',
 risksRead:'quality.risks.read',risksManage:'quality.risks.manage',risksClose:'quality.risks.close',
 auditsRead:'quality.audits.read',auditsCreate:'quality.audits.create',auditsRecord:'quality.audits.record-finding',auditsClose:'quality.audits.close',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / yetki politikası (Adım 11). Kalite kararı iki koşula bağlıdır (K-055): oturum açan hesapta
 * quality.inspections.decide izni (atölye terminalinde yoktur) ve PIN sahibinin görevinin kalite bölümünde olması;
 * ikinci kural production atölye servisindedir.
 */
