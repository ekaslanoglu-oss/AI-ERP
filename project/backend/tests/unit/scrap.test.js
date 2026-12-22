// Hurda (K-125) gövde doğrulaması: DB gerektirmez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatScrapNumber,formatScrapSaleNumber,decimalText,createInput,quarantineInput,destroyInput,costInput,listQuery,saleInput,saleCancelInput,salesQuery,reportQuery }
 from '../../src/modules/quality/scrap.js';
const code=work=>{try{work();}catch(error){return error.message;}return null;};

test('Scrap numbers and decimal text',()=>{
 assert.equal(formatScrapNumber(2026,3),'HRD-2026-0003');
 assert.equal(formatScrapSaleNumber(2026,12),'HST-2026-0012');
 assert.equal(decimalText(' 007.50 ','X'),'7.50');
 for(const value of ['0','-1','1.12345','abc',5,'']) assert.equal(code(()=>decimalText(value,'X')),'X');
 assert.equal(decimalText('0','X',{positive:false}),'0');
 assert.equal(code(()=>decimalText('1.123','X',{scale:2})),'X');
});

test('Scrap bodies: stock scrap, quarantine, destruction, cost',()=>{
 assert.deepEqual(createInput({lot_id:'4',quantity:'2.5',reason_id:'',description:' Eğildi '}),{lotId:'4',quantity:'2.5',reasonId:null,description:'Eğildi'});
 assert.equal(code(()=>createInput({lot_id:'4',quantity:'2',description:''})),'INVALID_SCRAP_DESCRIPTION');
 assert.equal(code(()=>createInput({lot_id:'4',quantity:'2',description:'x',status:'destroyed'})),'UNKNOWN_FIELD');
 assert.deepEqual(quarantineInput({version:0,location:'Hurda kafesi',staff_id:'3'}),{version:0,location:'Hurda kafesi',staffId:'3'});
 assert.equal(code(()=>quarantineInput({version:0,location:'',staff_id:'3'})),'INVALID_QUARANTINE_LOCATION');
 const destroy={version:1,destroyed_on:'2026-12-22',method:'cut',note:null,staff_id:'3'};
 assert.deepEqual(destroyInput(destroy),{version:1,destroyedOn:'2026-12-22',method:'cut',note:null,staffId:'3'});
 assert.equal(code(()=>destroyInput({...destroy,method:'burned'})),'INVALID_DESTRUCTION_METHOD');
 assert.equal(code(()=>destroyInput({...destroy,method:'other'})),'DESTRUCTION_NOTE_REQUIRED');
 assert.equal(destroyInput({...destroy,method:'other',note:'Presle ezildi'}).note,'Presle ezildi');
 assert.equal(code(()=>destroyInput({...destroy,destroyed_on:'2026-02-30'})),'INVALID_DESTROYED_ON');
 assert.deepEqual(costInput({version:2,unit_cost:'0',currency:'EUR'}),{version:2,unitCost:'0',currency:'EUR'});
 assert.equal(code(()=>costInput({version:2,unit_cost:'1',currency:'GBP'})),'INVALID_CURRENCY');
});

test('Scrap lists, sales and report range',()=>{
 assert.deepEqual(listQuery({}),{q:null,status:'open',source:null,limit:50,offset:0});
 for(const q of [{status:'closed'},{source:'shop'}]) assert.equal(code(()=>listQuery(q)),'INVALID_FILTER');
 const sale={sold_on:'2026-12-20',buyer:'Hurdacı',material:'aluminum',form:'chips',weight_kg:'125.500',amount:'',currency:null};
 assert.deepEqual(saleInput(sale),{soldOn:'2026-12-20',buyer:'Hurdacı',material:'aluminum',form:'chips',weightKg:'125.500',amount:null,currency:null,documentNo:null,note:null});
 assert.equal(code(()=>saleInput({...sale,amount:'10'})),'AMOUNT_CURRENCY_TOGETHER');
 assert.equal(code(()=>saleInput({...sale,material:'gold'})),'INVALID_SALE_MATERIAL');
 assert.equal(code(()=>saleInput({...sale,form:'dust'})),'INVALID_SALE_FORM');
 assert.equal(code(()=>saleInput({...sale,weight_kg:'1.2345'})),'INVALID_WEIGHT');
 assert.equal(code(()=>saleCancelInput({version:0,reason:''})),'INVALID_CANCEL_REASON');
 assert.equal(salesQuery({}).status,'recorded');
 const range=reportQuery({},'2026-03');
 assert.deepEqual([range.from,range.to,range.months.length,range.months[0],range.months[11]],['2025-04','2026-03',12,'2025-04','2026-03']);
 assert.deepEqual(reportQuery({from:'2026-01',to:'2026-01'},'2026-12').months,['2026-01']);
 assert.equal(code(()=>reportQuery({from:'2026-05',to:'2026-01'},'2026-12')),'INVALID_MONTH');
 assert.equal(code(()=>reportQuery({from:'2023-01',to:'2026-01'},'2026-12')),'REPORT_RANGE_TOO_LONG');
 assert.equal(reportQuery({from:'2023-02',to:'2026-01'},'2026-12').months.length,36);
});
