import {readFile} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import {allChoices,filtersPending,qualityData,visibleQueues,openJobs} from '../src/lib/page-data.js';
import {taxProps} from '../src/lib/tax-input.js';

test('Kalite eksik kaynağı bildirir, başarılı lotları son sayfaya kadar sayar',async()=>{
 const result=await qualityData(async url=>{
  if(url==='/stock/instruments')throw Error('offline');
  assert.match(url,/status=quarantine&limit=100&offset=(0|100)$/);
  return url.endsWith('=0')?{items:Array.from({length:100},(_,id)=>({id})),has_more:true}:{items:[{id:100}]};
 },visibleQueues(['stock.items.read','stock.instruments.read']));
 assert.equal(result.data.lots.items.length,101);
 assert.deepEqual(result.failed,['Kalibrasyon']);
 assert.deepEqual(visibleQueues([]),[]);
});
test('Kalite kutusu türlere göre mükerrer kayıtları ayırır',async()=>{
 const {data}=await qualityData(async url=>({entries:[{id:1}],setups:[{id:1}],nonconformances:[],next_offset:url.endsWith('=0')?200:null}),visibleQueues(['production.shop-floor.use']));
 assert.equal(data.inbox.entries.length,1);
 assert.equal(data.inbox.setups.length,1);
});
test('Oturum hatası gizlenmez',async()=>{
 await assert.rejects(qualityData(async()=>{throw {status:401}},visibleQueues(['stock.instruments.read'])),e=>e.status===401);
});
test('Seçimlerde filtreler korunur ve yeni süzgeç bekliyorsa sayfa değişmez',async()=>{
 const {items}=await allChoices(async q=>{
  assert.equal(q.status,'open');
  return {items:[{id:q.offset}],total:2};
 },{status:'open'});
 assert.equal(items.length,2);
 assert.equal(filtersPending({applied:{q:'a'}},{q:'b'}),true);
 assert.equal(filtersPending({applied:{q:'a'}},{q:'a'}),false);
});
test('Aynı siparişin kapanan iş emirleri stok seçimine gelmez',()=>{
 const jobs=openJobs([{order:{customer:'A'},work_orders:['planned','completed','cancelled','released'].map(status=>({status}))}]);
 assert.deepEqual(jobs.map(j=>j.status),['planned','released']);
});
test('TR şirket ve şahıs ayrımı, baştaki sıfır, yabancı ülke',()=>{
 let value='';
 const field=taxProps({kind:'company',country_code:'tr'},{value,onChange:e=>value=e.target.value});
 assert.equal(field.maxLength,10);
 for(const v of ['0123456789','01234567890','A'])field.onChange({target:{value:v}});
 assert.equal(value,'0123456789');
 assert.equal(taxProps({country_code:'TR',kind:'person'},{}).maxLength,11);
 assert.equal(taxProps({country_code:'DE'},{}).pattern,undefined);
});
test('Uzun VKN yapıştırılırken kırpılmaz, seçilen hane değiştirilebilir',()=>{
 const field=taxProps({kind:'company',country_code:'TR'},{});
 let prevented=0;
 for(const end of [0,1])field.onPaste({currentTarget:{value:'0123456789',selectionStart:0,selectionEnd:end,setCustomValidity(){},reportValidity(){}},clipboardData:{getData:()=> '2'},preventDefault:()=>prevented++});
 assert.equal(prevented,1);
});
test('Süzgeç denetimi: çok alan, geri alma, sayfa yokken ve yalnız sunucuda olan alan',()=>{
 const page={applied:{q:'',status:'open',urgent:false}};
 assert.equal(filtersPending(page,{q:'',status:'open',urgent:false}),false);
 for(const change of [{q:'IE'},{status:'all'},{urgent:true}])assert.equal(filtersPending(page,{q:'',status:'open',urgent:false,...change}),true,JSON.stringify(change));
 assert.equal(filtersPending(null,{q:'x'}),false);
 assert.equal(filtersPending({applied:{q:'',kind:'tool'}},{q:''}),true);
});
test('Üretim takibinde yeni süzgeç uygulanmadan eski listeye satır eklenemez',async()=>{
 // Eski hatanın (BUG-005) tekrarını önler: devam isteği uygulanmış süzgeçle gider ve düğme değişiklikte kapanır.
 const source=await readFile(new URL('../src/features/production/pages/tracking.page.jsx',import.meta.url),'utf8');
 assert.match(source,/changed=filtersPending\(page,filters\)/);
 assert.match(source,/disabled=\{busy\|\|changed\} onClick=\{\(\)=>load\(page\.applied,page\.items\.length\)\}/);
});
