import test from 'node:test';
import assert from 'node:assert/strict';
import { FILE_KINDS,fileName } from '../../src/modules/files/store.js';
import { documentCreateInput,documentListQuery,linkedQuery,documentDecisionInput } from '../../src/modules/quality/documents.js';
import settings from '../../config/values.cjs';
const base={code:'PR-01',title:'Satın alma',category:'procedure',revision:'00',location:'Dolap 3'};
test('Documents: input rules',()=>{
 assert.equal(documentCreateInput(base).fileId,null);
 assert.throws(()=>documentCreateInput({...base,location:' '}),{code:'DOCUMENT_FILE_REQUIRED'});
 assert.throws(()=>documentCreateInput({...base,category:'drawing'}),{code:'DRAWING_PART_REQUIRED'});
 assert.throws(()=>documentCreateInput({...base,category:'toString'}),{code:'INVALID_DOCUMENT_CATEGORY'});
 assert.throws(()=>documentCreateInput({...base,review_months:0}),{code:'INVALID_REVIEW_MONTHS'});
 assert.throws(()=>documentCreateInput({...base,status:'released'}),{code:'UNKNOWN_FIELD'});
 assert.throws(()=>documentDecisionInput({version:0,revision_id:'1',note:''},{required:true}),{code:'INVALID_DECISION_NOTE'});
 assert.throws(()=>documentListQuery({view:'x'}),{code:'INVALID_FILTER'});
 assert.throws(()=>linkedQuery({}),{code:'INVALID_FILTER'});
 assert.throws(()=>linkedQuery({customer_id:'1',work_order_id:'2'}),{code:'INVALID_FILTER'});
});
test('Files: name, extension and content signature',()=>{
 assert.deepEqual(fileName('Gövde Çizimi.STEP'),{name:'Gövde Çizimi.STEP',extension:'step'});
 for(const name of ['a.exe','a.svg','a.html','a','a.constructor']) assert.throws(()=>fileName(name),{code:'FILE_TYPE_NOT_ALLOWED'},name);
 for(const name of ['../a.pdf','a\\b.pdf','a\n.pdf']) assert.throws(()=>fileName(name),{code:'INVALID_FILE_NAME'});
 assert.ok(FILE_KINDS.dwg.check(Buffer.from('AC1032....')));assert.ok(FILE_KINDS.stp.check(Buffer.from('ISO-10303-21;\nHEADER;')));
 assert.ok(!FILE_KINDS.pdf.check(Buffer.from('<html>')));
});
test('FILE_STORAGE_DIR must be an absolute path',()=>{
 assert.equal(settings.readEnvironment({NODE_ENV:'test'}).fileStorageDir,'');
 assert.throws(()=>settings.readEnvironment({NODE_ENV:'test',FILE_STORAGE_DIR:'uploads'}),/FILE_STORAGE_DIR/);
});
