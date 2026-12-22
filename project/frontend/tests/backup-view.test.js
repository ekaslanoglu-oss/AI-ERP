import test from 'node:test';
import assert from 'node:assert/strict';
import {actorLabel,backupLabel,backupSummary,dateLabel,sizeLabel,eventName,eventLabel,filterBackups,groupEvents,health} from '../src/features/backups/backup-view.js';
const manual='manual-a.erp',daily='daily-b.erp';
const item=(name,copyPresent=true)=>({name,bytes:1048576,at:'2026-12-16T14:00:00Z',copyPresent});
const good={items:[item(manual),item(daily)],mirrorState:'reachable',lastCheck:'2026-12-16T14:00:00Z',documents:true,alertConfigured:true,overdue:false,busy:false};
const e=(event,name=daily,actor='scheduler')=>({event,name,actor,at:'2026-12-16T14:00:00Z'});
const newest=(...events)=>events.reverse();
test('Türler, filtreler ve toplam ikinci kopya sayısı',()=>{
 assert.equal(backupLabel(manual),'Manuel yedek');assert.equal(filterBackups(good.items,'auto').length,1);assert.equal(filterBackups(good.items,'release').length,0);
 assert.equal(backupSummary(good).copies,2);assert.equal(backupSummary(good).total,2097152);assert.equal(backupSummary({...good,mirrorState:'off'}).copies,null);
});
test('Eksik ikinci kopya, eski kontrol, bilinmeyen durum ve kilit yeşil gösterilmez',()=>{
 assert.equal(health(good).tone,'ok');for(const changes of [{overdue:true},{lastCheck:null},{mirrorState:'unavailable'},{mirrorState:'off'},{documents:false},{alertConfigured:false},{items:[item(manual,false)]},{items:[]},{busy:true}])assert.notEqual(health({...good,...changes}).tone,'ok');assert.notEqual(health(good,true).tone,'ok');assert.notEqual(health(null).tone,'ok');
});
test('Aynı günlük dosyanın iki farklı işlemi ayrı kalır, tekrar kayıtları kaybolmaz',()=>{
 const input=newest(e('create.start'),e('copy.ok'),e('create.ok'),e('create.start'),e('copy.ok'),e('create.ok'));
 const groups=groupEvents(input);assert.equal(groups.length,2);assert.deepEqual(groups.map(g=>g.entries.length),[3,3]);assert.equal(eventLabel(groups[0].terminal),'Otomatik yedekleme kontrolü tamamlandı');
});
test('Hata ve ikinci kopya hatası gizlenmez',()=>{
 const input=newest(e('create.start'),e('copy.failed'),e('create.failed'),e('alert.failed'));
 const groups=groupEvents(input);assert.equal(groups.length,2);assert.ok(groups.every(g=>g.hasFailure));assert.equal(groups.flatMap(g=>g.entries).length,input.length);
});
test('Eksik, araya başka aktör girmiş veya farklı referanslı kayıtlar birleştirilmez',()=>{
 const input=newest(e('create.start'),e('download.request',manual,'1'),e('create.ok'),e('restore.start',manual,'cli'),e('restore.ok','erp_check_example','cli'));
 assert.equal(groupEvents(input).length,input.length);assert.equal(groupEvents([e('create.ok')]).length,1);
});
test('Eski nesne biçimli doğrulama referansı güvenle okunur',()=>{
 const old=e('verify.ok',{name:manual,documents:2},'1');assert.equal(eventName(old),manual);assert.equal(groupEvents(newest(e('verify.start',manual,'1'),old)).length,1);assert.equal(eventName(e('verify.ok',{})),'—');
});
test('Kullanıcı kimliği tahmin edilmez, indirme isteği teslim sayılmaz',()=>{
 assert.equal(actorLabel('1',{id:1,full_name:'Test Yönetici'}),'Test Yönetici');assert.equal(actorLabel('2',{id:1,full_name:'Test Yönetici'}),'Yetkili kullanıcı');assert.equal(actorLabel('cli'),'Yönetici komutu');assert.equal(eventLabel(e('download.request')),'Şifreli indirme istendi');
});
test('Boyut ve zaman formatları belirsiz veriyi başarı saymaz',()=>{
 assert.equal(sizeLabel(null),'Ölçülemedi');assert.equal(sizeLabel(1e9),'1 GB');assert.equal(dateLabel(null),'Kayıt yok');assert.match(dateLabel('2026-12-16T14:00:00Z'),/17:00:00/);
});

test('Uzak kopya eksikliği ve ölçülemeyen disk sağlığı başarı değildir',()=>{
 assert.equal(health({...good,offsiteState:'reachable',items:[{...item(manual),offsitePresent:false}]}).tone,'warn');
 assert.equal(health({...good,capacity:{local:{state:'critical'}}}).tone,'warn');
 assert.equal(health({...good,capacity:{mirror:{state:'unknown'}}}).tone,'warn');
});
