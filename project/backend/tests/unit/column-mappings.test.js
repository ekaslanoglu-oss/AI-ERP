import test from 'node:test';
import assert from 'node:assert/strict';
import { createInput,updateInput } from '../../src/modules/quality/column-mappings.js';

const base={name:' Calypso ',delimiter:'auto',decimal_separator:'comma',header_row:2,balloon_column:'Özellik',value_column:'Ölçülen'};
const code=fn=>{try{fn();}catch(e){return e.code??e.message;}return 'OK';};

test('Column mapping input: header names or column numbers, required choices',()=>{
 const input=createInput(base);
 assert.deepEqual([input.name,input.headerRow,input.balloonColumn,input.valueColumn,input.software,input.balloonPrefix,input.notes,input.active],['Calypso',2,'Özellik','Ölçülen',null,null,null,true]);
 assert.equal(createInput({...base,header_row:null,balloon_column:'1',value_column:'12'}).headerRow,null);
 assert.equal(code(()=>createInput({...base,header_row:null})),'COLUMN_NUMBER_REQUIRED');
 assert.equal(code(()=>createInput({...base,header_row:null,balloon_column:'0',value_column:'2'})),'COLUMN_NUMBER_REQUIRED');
 assert.equal(code(()=>createInput({...base,value_column:'ÖZELLİK'})),'SAME_COLUMN');
 assert.equal(code(()=>createInput({...base,header_row:51})),'INVALID_HEADER_ROW');
 assert.equal(code(()=>createInput({...base,header_row:1.5})),'INVALID_HEADER_ROW');
 assert.equal(code(()=>createInput({...base,delimiter:'|'})),'INVALID_DELIMITER');
 assert.equal(code(()=>createInput({...base,decimal_separator:undefined})),'INVALID_DECIMAL_SEPARATOR');
 assert.equal(code(()=>createInput({...base,name:''})),'INVALID_MAPPING_NAME');
 assert.equal(code(()=>createInput({...base,balloon_column:''})),'INVALID_BALLOON_COLUMN');
 assert.equal(code(()=>createInput({...base,balloon_prefix:'x'.repeat(21)})),'INVALID_BALLOON_PREFIX');
 assert.equal(code(()=>createInput({...base,active:'yes'})),'INVALID_ACTIVE');
 assert.equal(code(()=>createInput({...base,version:0})),'UNKNOWN_FIELD');
 assert.equal(updateInput({...base,version:3,active:false}).active,false);
 assert.equal(code(()=>updateInput(base)),'INVALID_VERSION');
});
