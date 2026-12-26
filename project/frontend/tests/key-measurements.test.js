import test from 'node:test';
import assert from 'node:assert/strict';
import { keyNeed,passes,keyProgress,unassignedKeys,intervalBody } from '../src/features/production/key-measurements.js';
import { keyRequired } from '../../backend/src/modules/production/key-measurements.js';
test('kritik ölçü: ekrandaki hesap sunucuyla aynı',()=>{
 for(const interval of [1,3,5]) for(let good=0;good<12;good++) for(let passed=0;passed<5;passed++) for(let adding=0;adding<12;adding++)
  assert.equal(keyNeed({is_key:true,key_interval:interval,key_measured:passed},good,adding),keyRequired({interval,good,passed,adding}));
});
test('kritik ölçü: yalnız sınırlar içindeki ve farklı parçadaki ölçüm sayılır',()=>{
 const ch={id:'1',balloon_no:'7',kind:'variable',lower_limit:'19.95',upper_limit:'20.05',is_key:true,key_interval:5,key_measured:0};
 assert.deepEqual(['20','20,05','20,06','',' ','x'].map(v=>passes(ch,v)),[true,true,false,false,false,false]);
 assert.deepEqual([passes({kind:'attribute'},'true'),passes({kind:'attribute'},'false')],[true,false]);
 const pieces=[{piece_no:'1',values:{1:'20'}},{piece_no:'1',values:{1:'20'}},{piece_no:'2',values:{1:'21'}}];
 assert.deepEqual(keyProgress({good_recorded:0,characteristics:[ch,{id:'2',is_key:false}]},20,pieces),[{id:'1',balloon_no:'7',interval:5,need:4,done:1}]);
 assert.deepEqual(keyProgress({good_recorded:0,characteristics:[ch]},0,[]),[]);
});
test('kritik ölçü: adımlara eklenmeyen kritik balonlar',()=>{
 const list={characteristics:[{balloon_no:'1',is_key:true},{balloon_no:'2A',is_key:true},{balloon_no:'3',is_key:false}]};
 assert.deepEqual(unassignedKeys(list,[{characteristics:[{balloon_no:'2a',is_key:true},{balloon_no:'1',is_key:false}]}]),['1']);
 assert.deepEqual(unassignedKeys(null,[]),[]);
 assert.deepEqual([intervalBody({is_key:true,key_interval:'5'}),intervalBody({is_key:true,key_interval:''}),intervalBody({is_key:false,key_interval:'5'})],[5,null,null]);
});
