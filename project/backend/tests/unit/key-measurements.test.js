import test from 'node:test';
import assert from 'node:assert/strict';
import { keyRequired,missingKeyMeasurements } from '../../src/modules/production/key-measurements.js';
// Kritik ölçü sıklığı (K-145).
test('Critical interval: one passing measurement per started group, capped by the entry',()=>{
 const need=(interval,good,passed,adding)=>keyRequired({interval,good,passed,adding});
 assert.deepEqual([need(5,0,0,20),need(5,0,0,21),need(5,0,0,1),need(1,0,0,8),need(5,3,1,2),need(5,5,1,1)],[4,5,1,8,0,1]);
 // İptalden kalan eksik en çok bu kaydın adedi kadar istenir; fazla ölçüm sonraki kayda sayılır.
 assert.deepEqual([need(5,20,0,1),need(5,5,3,5),need(5,10,2,0)],[1,0,0]);
});
test('Missing list: failed and cancelled measurements do not count, plain characteristics are ignored',()=>{
 const characteristics=[{id:'1',balloon_no:'7',is_key:true,key_interval:5},{id:'2',balloon_no:'8',is_key:false,key_interval:null}];
 const saved=[{characteristic_id:'1',piece_no:1,result:'pass'},{characteristic_id:'1',piece_no:2,result:'fail'}];
 assert.deepEqual(missingKeyMeasurements({characteristics,previous:[],saved,good:0,adding:20}),[{balloon_no:'7',missing:3}]);
 assert.deepEqual(missingKeyMeasurements({characteristics,previous:[],saved,good:0,adding:5}),[]);
});
