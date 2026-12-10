import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBoard,calendarOf } from '../../src/modules/production/machine-board.js';

// 19.11.2026 Perşembe 10:30 Türkiye saati = 07:30 UTC.
const thursday=new Date('2026-11-19T07:30:00Z');
const machines=[{id:'1',code:'CNC-001',name:null,machine_group_id:'10',machine_group_name:'3 eksen'},{id:'2',code:'CNC-002',name:null,machine_group_id:'10',machine_group_name:'3 eksen'}];
const row=(over)=>({operation_id:'op',work_order_id:'w',work_order_number:'IE-2026-0001-001',is_urgent:false,step_no:3,status:'planned',machine_id:'1',
 machine_group_id:'10',machine_group_name:'3 eksen',type_name:'Frezeleme',description:null,part_no:'PRT-1',part_name:null,quantity:'10',good:'0',nonconforming:'0',
 cycle_minutes:'6',setup_minutes:'30',started_at:null,first_piece_status:null,due_date:'2026-12-01',...over});

test('Calendar: work minutes from 08:00 Turkey time; weekend and after-hours start on the next work day',()=>{
 const c=calendarOf(thursday);
 assert.equal(c.now,150);assert.deepEqual(c.days.slice(0,3),['2026-11-19','2026-11-20','2026-11-23']);assert.equal(c.days.length,10);
 assert.equal(calendarOf(new Date('2026-11-21T09:00:00Z')).days[0],'2026-11-23');
 const late=calendarOf(new Date('2026-11-19T15:00:00Z'));assert.deepEqual([late.now,late.days[0]],[0,'2026-11-20']);
 assert.equal(calendarOf(new Date('2026-11-19T04:00:00Z')).now,0);
});

test('Board: current job, priority queue (urgent, due date), estimates from sheet, unassigned group steps',()=>{
 const board=buildBoard(machines,[
  row({operation_id:'a',status:'started',good:'4',nonconforming:'1',started_at:'2026-11-19T06:00:00Z',first_piece_status:'approved'}),
  row({operation_id:'b',work_order_number:'IE-2026-0002-001',due_date:'2026-11-25'}),
  row({operation_id:'c',work_order_number:'IE-2026-0003-001',is_urgent:true,due_date:'2026-12-20',cycle_minutes:null}),
  row({operation_id:'d',machine_id:null}),
  row({operation_id:'e',machine_id:'2',status:'started',first_piece_status:'pending'}),
 ],thursday);
 const [m1,m2]=board.machines;
 assert.equal(m1.status,'running');assert.equal(m2.status,'setup');
 // Başlamış adım: kalan 5 adet × 6 dk, ayar yok.
 assert.deepEqual([m1.current[0].minutes,m1.current[0].start,m1.current[0].end],[30,150,180]);
 // Sıra: acil (birim süre yok → 60 dk yer tutucu, tahmini değil), sonra termini yakın olan (30 + 10×6 = 90 dk).
 assert.deepEqual(m1.queue.map(q=>[q.operation_id,q.minutes,q.start,q.end]),[['c',null,180,240],['b',90,240,330]]);
 assert.deepEqual(m1.bars.map(b=>[b.operation_id,b.estimated]),[['a',true],['c',false],['b',true]]);
 assert.equal(m1.load_minutes,180);
 assert.deepEqual(board.unassigned.map(g=>[g.machine_group_name,g.items.map(i=>i.operation_id)]),[['3 eksen',['d']]]);
 // Boşta makine.
 assert.equal(buildBoard(machines,[],thursday).machines[0].status,'idle');
});
