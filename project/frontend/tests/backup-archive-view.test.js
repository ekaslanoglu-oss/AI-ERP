import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveActions,archiveCopy,archiveInventory,archiveQuery,archivePage,archiveIdentity,archiveVerification,archiveFailure,visibleVerification,pruneVerification,validArchiveName,istanbulDay,validDay,defaultArchiveQuery} from '../src/features/backups/archive-view.js';
import {protectionGuidance} from '../src/features/backups/overview-view.js';
const mk=(kind,id,at,bytes,copyPresent,offsitePresent)=>({name:kind+'-00000000-0000-4000-8000-'+String(id).padStart(12,'0')+'.erp',at,bytes,copyPresent,offsitePresent});
const first=mk('daily',1,'2026-12-21T20:59:59.999Z',100,true,true);
const second=mk('weekly',2,'2026-12-21T21:00:00.000Z',300,false,true);
const third=mk('manual',3,'2026-12-22T09:00:00.000Z',200,true,false);
const fourth=mk('release',4,'2026-12-22T12:00:00.000Z',400,undefined,undefined);
const fifth=mk('monthly',5,'2026-12-20T09:00:00.000Z',500,true,true);
const rows=[first,second,third,fourth,fifth],state={mirrorState:'reachable',offsiteState:'reachable'};
const at='2026-12-22T12:45:00Z',good={name:first.name,documents:2,metadata:{startedAt:'2026-12-21T20:50:00.000Z',release:'10.9.1'}};
test('Tür ve arama birleşir, otomatik türler günlük/haftalık/aylık olarak korunur',()=>{
 assert.deepEqual(archiveQuery(rows,{type:'auto'},state).rows.map(x=>x.name),[second.name,first.name,fifth.name]);
 assert.deepEqual(archiveQuery(rows,{type:'weekly',search:'HAFTALIK'},state).rows,[second]);
 assert.deepEqual(archiveQuery(rows,{search:first.name},state).rows,[first]);
 assert.deepEqual(archiveQuery(rows,{type:'manual',search:first.name},state).rows,[]);
 assert.deepEqual(archiveQuery(rows,{search:'22.12.2026',type:'manual'},state).rows,[third]);
});
test('İstanbul gün sınırları ve iki uç dahil tarih aralığı, geçersiz veya ters gün reddedilir',()=>{
 assert.equal(istanbulDay(first.at),'2026-12-21');assert.equal(istanbulDay(second.at),'2026-12-22');
 assert.deepEqual(archiveQuery(rows,{from:'2026-12-22',to:'2026-12-22'},state).rows,[fourth,third,second]);
 assert.ok(archiveQuery(rows,{from:'2026-12-23',to:'2026-12-22'},state).error);
 assert.ok(archiveQuery(rows,{from:'2026-02-30'},state).error);
 assert.equal(validDay('2024-02-29'),true);assert.equal(validDay('2026-02-29'),false);
});
test('Kopya durumları mevcut, eksik, tanımsız, erişilemez ve belirsiz olarak ayrılır',()=>{
 assert.equal(archiveCopy('reachable',true).tone,'neutral');
 assert.equal(archiveCopy('reachable',false).key,'missing');
 assert.equal(archiveCopy('reachable',undefined).key,'unknown');
 assert.equal(archiveCopy('off',true).key,'off');
 assert.equal(archiveCopy('unavailable',true).key,'unavailable');
 assert.equal(archiveCopy('reachable',true,true).key,'unknown');
});
test('Kopya filtreleri eksik bilgiyi eksik dosya veya başarılı iki kopya saymaz',()=>{
 assert.deepEqual(archiveQuery(rows,{copies:'mirrorMissing'},state).rows,[second]);
 assert.deepEqual(archiveQuery(rows,{copies:'offsiteMissing'},state).rows,[third]);
 assert.deepEqual(archiveQuery(rows,{copies:'bothPresent'},state).rows,[first,fifth]);
 assert.deepEqual(archiveQuery(rows,{copies:'attention'},state).rows,[fourth,third,second]);
 assert.equal(archiveQuery(rows,{copies:'bothPresent'},{...state,stale:true}).rows.length,0);
 assert.equal(archiveQuery(rows,{copies:'mirrorMissing'},{...state,mirrorState:'unavailable'}).rows.length,0);
});
test('Arşiv envanteri filtrelenmemiş toplamı, varlığı ve bilinmeyenleri gösterir',()=>{
 const inventory=archiveInventory(rows,state);
 assert.equal(inventory.count,5);assert.equal(inventory.total,1500);
 assert.equal(inventory.mirror.count,3);assert.equal(inventory.mirror.missing,1);assert.equal(inventory.mirror.unknown,1);
 assert.equal(inventory.offsite.count,3);
 assert.equal(archiveInventory(rows,{...state,stale:true}).mirror.count,null);
 assert.equal(archiveInventory([{...first,bytes:null}],state).total,null);
});
test('Sıralama kaynak diziyi değiştirmez, geçersiz tarih ve boyut en sona alınır',()=>{
 const invalid=mk('daily',6,'invalid',null,true,true),original=[...rows,invalid];
 assert.equal(archiveQuery(original,{sort:'largest'},state).rows[0].name,fifth.name);
 for(const sort of ['newest','oldest','largest','smallest'])assert.equal(archiveQuery(original,{sort},state).rows.at(-1).name,invalid.name);
 assert.deepEqual(original,[...rows,invalid]);assert.deepEqual(defaultArchiveQuery,{search:'',type:'all',from:'',to:'',copies:'all',sort:'newest'});
});
test('Sayfa sınırı filtre veya yeni envanter sonrası güvenli konuma çekilir',()=>{
 const many=Array.from({length:31},(_,i)=>({...first,name:String(i)}));
 assert.deepEqual(archivePage(many,8,10),{index:3,pages:4,limit:10,rows:many.slice(30),from:31,to:31});
 assert.equal(archivePage(many,-1,20).index,0);assert.equal(archivePage(many,0,20).rows.length,20);
 assert.equal(archivePage([],9,999).from,0);assert.equal(archivePage([],9,999).to,0);
});
test('Doğrudan doğrulama yanıtı yalnız tam dosya adı ve geçerli belge sayısına bağlanır',()=>{
 const v=archiveVerification(first,good,at);
 assert.equal(v.documents,2);assert.equal(v.release,'10.9.1');assert.equal(v.identity,archiveIdentity(first));
 assert.equal(archiveVerification(first,{...good,name:second.name},at),null);
 for(const documents of [null,-1,1.5,'2'])assert.equal(archiveVerification(first,{...good,documents},at),null);
 assert.equal(archiveVerification({...first,bytes:null},good,at),null);
});
test('Eski veya değişen envanter sonucu başka dosyada taşınmaz; kaybolan dosya ayıklanır',()=>{
 const v=archiveVerification(first,good,at);
 assert.equal(visibleVerification(first,v,false),v);
 assert.equal(visibleVerification(first,v,true),null);
 assert.equal(visibleVerification({...first,at:at},v,false),null);
 assert.equal(visibleVerification({...first,bytes:101},v,false),null);
 assert.equal(visibleVerification(second,v,false),null);
 assert.deepEqual(pruneVerification([second],{[first.name]:v}),{});
 assert.deepEqual(pruneVerification([first,second],{[first.name]:v}),{[first.name]:v});
 const failed=archiveFailure(first,at);assert.equal(failed.state,'failed');assert.equal(failed.documents,undefined);
});
test('Yetki, güncel durum ve kilitler korunur; geçersiz ada hiçbir eylem verilmez',()=>{
 const args={item:first,current:true,actionBusy:false,storageBusy:false,recoveryBusy:false,canRecover:true};
 assert.deepEqual(archiveActions(args),{verify:true,download:true,recover:true});
 assert.deepEqual(archiveActions({...args,canRecover:false}),{verify:true,download:true,recover:false});
 assert.deepEqual(archiveActions({...args,recoveryBusy:true}),{verify:true,download:true,recover:false});
 assert.deepEqual(archiveActions({...args,storageBusy:true}),{verify:false,download:true,recover:false});
 for(const a of [{current:false},{actionBusy:true},{item:undefined},{item:{...first,name:'../secret'}}])assert.deepEqual(archiveActions({...args,...a}),{verify:false,download:false,recover:false});
 assert.equal(validArchiveName(first.name),true);assert.equal(validArchiveName('C:/test.erp'),false);
});
test('Koruma rehberi durumla uyumlu, karantina kaldırma/elle WAL silme önermez',()=>{
 assert.match(protectionGuidance({id:'remote',tone:'warn'}).text,/uzak depo/i);
 assert.equal(protectionGuidance({id:'remote',tone:'warn'}).owner,'IT sorumlusu');
 assert.match(protectionGuidance({id:'quarantine',tone:'warn'}).text,/kapalı kalmalıdır/);
 assert.match(protectionGuidance({id:'disk-local',tone:'bad'}).text,/WAL dosyalarını elle silmeyin/);
 assert.equal(protectionGuidance({id:'schedule',tone:'ok'}).owner,null);
});

test('Hızlı gün filtreleri İstanbul takvim günleri ve kapsayıcı aralık kullanır',async()=>{
 const {archiveDateRange}=await import('../src/features/backups/archive-view.js');
 const now='2026-12-21T21:01:00Z';
 assert.deepEqual(archiveDateRange(1,now),{from:'2026-12-22',to:'2026-12-22'});
 assert.deepEqual(archiveDateRange(7,now),{from:'2026-12-16',to:'2026-12-22'});
 assert.deepEqual(archiveDateRange(30,now),{from:'2026-11-23',to:'2026-12-22'});
 assert.deepEqual(archiveDateRange(0,now),{from:'',to:''});
});
