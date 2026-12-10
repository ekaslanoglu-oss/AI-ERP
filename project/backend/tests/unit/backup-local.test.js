import test from 'node:test';
import assert from 'node:assert/strict';
import {config} from '../../scripts/backup-lab.mjs';
import {localOptions,cleanEnv} from '../../scripts/backup-local.mjs';
test('Ön kontrol yalnız yerel PostgreSQL adresi kabul eder',()=>{
 for(const addr of ['server','192.168.1.1','localhost.example.org','localhost:5432/db?host=remote'])assert.throws(()=>localOptions({DATABASE_URL:'postgres://demo@'+addr+'/demo'}));
});
test('Ön kontrol salt okunur ve sınırlı süreli',()=>{
 const env=localOptions({DATABASE_URL:'postgres://demo@localhost:5555/demo'});
 assert.equal(env.PGHOSTADDR,'127.0.0.1');assert.equal(env.PGPORT,'5555');
 assert.match(env.PGOPTIONS,/default_transaction_read_only=on/);
 assert.match(env.PGOPTIONS,/statement_timeout=5000/);
});
test('Prova bağlantı ve uygulama sırlarını miras almaz',()=>{
 assert.deepEqual(cleanEnv({DATABASE_URL:'x',PGHOST:'remote',PGSERVICE:'x',PGPASSWORD:'x',BACKUP_KEY_FILE:'x',PATH:'ok'}),{PATH:'ok'});
});
test('WAL komutları sadece geçici ortamın kardeş dizinini kullanır',()=>{
 for(const win of [true,false]){
  const a=config(5566,false,win),b=config(5588,true,win);
  assert.match(a,/archive_mode = on/);assert.match(a,/127\.0\.0\.1/);
  assert.match(b,/archive_mode = off/);assert.match(b,/admasol_before_delete/);
  assert.match(b,/restore_command/);assert.match(b,/promote/);
 }
 assert.throws(()=>config('x'));
});
