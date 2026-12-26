import test from 'node:test';
import assert from 'node:assert/strict';
import {trackRead,watchReads} from '../src/lib/read-watch.js';
const bad=()=>Promise.reject(new Error('bağlantı yok')),ok=()=>Promise.resolve(1),read=(work,path='/x',method='GET')=>trackRead(path,method,work).catch(()=>{});
const result=async w=>{const r=await w.done();w.stop();return r;};
test('Ekranın kendi içinde yakaladığı okuma hatası görülür; hata yine çağırana gider',async()=>{const w=watchReads();await assert.rejects(trackRead('/x','GET',bad));await read(ok);assert.deepEqual(await result(w),{seen:2,failed:true});});
test('Başarılı okuma',async()=>{const w=watchReads();assert.equal(await trackRead('/x','GET',ok),1);assert.deepEqual(await result(w),{seen:1,failed:false});});
test('Bildirim zili ve kayıt komutları sayılmaz',async()=>{const w=watchReads();await read(bad,'/notifications/notifications');await read(bad,'/x','POST');assert.deepEqual(await result(w),{seen:0,failed:false});});
test('Sonradan başlayan ve yavaş okuma beklenir',async()=>{const w=watchReads();setTimeout(()=>read(()=>new Promise((_,no)=>setTimeout(no,200))),30);assert.deepEqual(await result(w),{seen:1,failed:true});});
