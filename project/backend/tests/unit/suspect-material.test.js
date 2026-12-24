// Şüpheli malzeme (K-128) gövde doğrulaması: DB gerektirmez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSuspectNumber,createInput,decideInput,clearInput,notifyInput,listQuery } from '../../src/modules/quality/suspect-material.js';
const code=work=>{try{work();}catch(error){return error.message;}return null;};

test('Suspect material: create and decision bodies',()=>{
 assert.equal(formatSuspectNumber(2026,7),'SML-2026-0007');
 assert.deepEqual(createInput({target_type:'stock_lot',target_id:'4',description:' Döküm no tutmuyor '}),{targetType:'stock_lot',targetId:'4',description:'Döküm no tutmuyor'});
 assert.equal(code(()=>createInput({target_type:'shipping',target_id:'4',description:'x'})),'INVALID_TARGET_TYPE');
 assert.equal(code(()=>createInput({target_type:'wip_lot',target_id:'4',description:' '})),'INVALID_SUSPICION');
 assert.equal(code(()=>createInput({target_type:'wip_lot',target_id:'a',description:'x'})),'INVALID_TARGET');
 assert.deepEqual(decideInput({version:1,decision:'counterfeit',note:'Analiz uygun değil'}),{version:1,decision:'counterfeit',note:'Analiz uygun değil'});
 // Tedarikçiye iade kararı yoktur.
 for(const decision of ['return','return_to_supplier','open',undefined]) assert.equal(code(()=>decideInput({version:1,decision,note:'x'})),'INVALID_DECISION');
 assert.equal(code(()=>decideInput({version:1,decision:'genuine'})),'INVALID_DECISION_NOTE');
});
test('Suspect material: clearance, notification and list query',()=>{
 assert.deepEqual(clearInput({version:2,work_order_id:'9',note:'Parçalar ayrıldı'}),{version:2,workOrderId:'9',note:'Parçalar ayrıldı'});
 assert.equal(code(()=>clearInput({version:2,work_order_id:'9',note:''})),'INVALID_CLEARANCE_NOTE');
 const body={version:0,party_kind:'customer',party_name:'Test Savunma',notified_on:'2026-12-24'};
 assert.deepEqual(notifyInput(body),{version:0,partyKind:'customer',partyName:'Test Savunma',notifiedOn:'2026-12-24',note:null});
 assert.equal(code(()=>notifyInput({...body,party_kind:'press'})),'INVALID_PARTY_KIND');
 assert.equal(code(()=>notifyInput({...body,notified_on:'2026-02-30'})),'INVALID_NOTIFIED_ON');
 assert.equal(code(()=>notifyInput({...body,party_name:' '})),'INVALID_PARTY_NAME');
 assert.equal(listQuery({}).status,'open');
 assert.equal(code(()=>listQuery({status:'closed'})),'INVALID_FILTER');
});
