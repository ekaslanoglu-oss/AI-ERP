// Read-only evidence summary: no operation, no credentials or filesystem paths.
export function finalCheck({logical,pitr,active,tool,now=Date.now()}={}){
 const checks=[];
 const add=(id,state,detail)=>checks.push({id,state,detail});
 const recent=(t,ms)=>Number.isFinite(Date.parse(t))&&Date.parse(t)<=now&&now-Date.parse(t)<ms;
 add('logical',logical?.configured&&logical.items?.length?'observed':'review','Arşiv envanteri; kurtarma kanıtı değildir.');
 add('logical-schedule',logical?.configured&&!logical.overdue&&recent(logical.lastCheck,26*3600000)?'observed':'review','Son planlı kontrol; Windows görevinin gelecekte çalışacağını garanti etmez.');
 const items=logical?.items||[];
 add('mirror',logical?.mirrorState==='reachable'&&items.length&&items.every(i=>i.copyPresent===true)?'observed':'review','İkinci konumda dosya varlığı; fiziksel bağımsızlık ve bütünlük ayrı doğrulanır.');
 add('offsite',logical?.offsiteState==='reachable'&&items.length&&items.every(i=>i.offsitePresent===true)?'observed':'review','Üçüncü konum; uzak veya bağımsız olduğunu IT doğrular.');
 add('logical-capacity',logical?.capacity?.local?.state==='ok'&&logical.capacity?.mirror?.state==='ok'&&logical.capacity?.offsite?.state==='ok'?'observed':'review','Üç depoda boş alan kontrolü.');
 add('documents',logical?.documents===true?'observed':'review','Belge klasörü tanımlı; tarih uyumu ayrıca doğrulanır.');
 add('pitr',pitr?.state==='observed'?'observed':'review','Güncel arşiv gözlemi; geri yükleme kanıtı değildir.');
 add('pitr-drill',pitr?.checked?.drill===true&&recent(pitr.checked.at,7*86400000)&&pitr.candidate&&pitr.checked.from===pitr.candidate.from?'observed':'review','Aynı güncel temel yedek üzerinde son gerçek kurtarma; daha yeni WAL aralığı için ayrı doğrulama gerekir.');
 add('pitr-offsite',pitr?.offsiteConfigured&&pitr.capacity?.offsite?.state==='ok'&&pitr.lastProtection?.ok&&recent(pitr.lastProtection.at,26*3600000)?'observed':'review','Son koruma kontrolü, uzak kopyanın gerçek bağımsız kurtarma provası değildir.');
 add('pitr-documents',pitr?.documentSnapshots&&pitr.lastProtection?.ok&&recent(pitr.lastProtection.at,26*3600000)?'observed':'review','Gözlemlenmiş belge sürümleri, saniye düzeyi dosya kurtarma değildir.');
 add('active',active?.enabled&&active.phase==='ready'?'observed':'review','Aktif işaretçi; API erişimi ayrı kontrol edilir.');
 add('quarantine',active?.enabled&&active.quarantine===false?'observed':'review','Karantina açıksa dış mutabakat tamamlanana dek koruyun.');
 add('alerts',logical?.alertConfigured===true?'observed':'review','E-posta ayarı tanımlı; sağlayıcı teslimi veya okunma kanıtı değildir.');
 add('standalone-tool',tool===true?'observed':'review','Bağımsız kurtarma aracı kaynak dosyaları mevcut; temiz bilgisayarda kabul gerekir.');
 return {version:'10.9.1',at:new Date(now).toISOString(),state:checks.every(x=>x.state==='observed')?'observed':'review',productionAcceptance:false,checks};
}
