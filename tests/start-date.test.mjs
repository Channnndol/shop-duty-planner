import test from 'node:test';
import assert from 'node:assert/strict';
import {ensureMonth,generate,newMonth,swapAssignments,unavailableReason,validateState} from '../engine.js';

function setup() {
  const state={version:1,current:'2027-02',roster:[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C',startDate:'2027-02-16'}],months:{}};
  ensureMonth('2027-02',state,{});
  const month=state.months['2027-02'];
  return {state,month,days:()=>generate('2027-02',month,{}).days};
}
test('start date joins the existing rotation rather than jumping to that person',()=>{
  const {days}=setup(),work=days().filter(d=>d.kind!=='off');
  assert.deepEqual(work.slice(0,10).map(d=>d.id),['a','b','a','b','a','b','a','b','a','b']);
  assert.deepEqual(work.slice(10,13).map(d=>[d.date,d.id]),[['2027-02-15','a'],['2027-02-16','b'],['2027-02-17','c']]);
});
test('unavailable members are skipped including when nobody has joined yet',()=>{
  const {month,days}=setup();month.roster.forEach(p=>p.startDate='2027-02-02');
  assert.equal(days()[0].id,null);assert.match(days()[0].warning,/배정 가능한/);assert.equal(days()[1].id,'a');
});
test('fixed assignment falls back to rotation before the person joins',()=>{
  const {month,days}=setup();month.fixed={1:'c'};
  const before=days()[0],after=days()[21];
  assert.equal(before.id,'a');assert.match(before.warning,/시작 전/);
  assert.equal(after.date,'2027-02-22');assert.equal(after.id,'c');assert.equal(after.kind,'fixed');
});
test('preexisting manual assignments are preserved with a clear warning and swapping is blocked',()=>{
  const {month,days}=setup();month.overrides['2027-02-01']='c';
  assert.equal(days()[0].id,'c');assert.match(days()[0].warning,/시작 전/);
  delete month.overrides['2027-02-01'];
  const swap=swapAssignments('2027-02',month,{},'2027-02-01','2027-02-17');
  assert.equal(swap.ok,false);assert.match(swap.error,/시작 전/);
  assert.equal(unavailableReason(month,'c','2027-02-01'),'순환 참여 시작 전');
});
test('existing swaps survive a later start-date change and expose a warning',()=>{
  const {month,days}=setup();delete month.roster[2].startDate;
  assert.equal(swapAssignments('2027-02',month,{},'2027-02-01','2027-02-03').ok,true);
  const saved=structuredClone({overrides:month.overrides,swaps:month.swaps});
  month.roster[2].startDate='2027-02-16';
  assert.deepEqual({overrides:month.overrides,swaps:month.swaps},saved);
  assert.equal(days()[0].id,'c');assert.match(days()[0].warning,/시작 전/);
});
test('future months inherit start dates while existing months keep their snapshot',()=>{
  const {state}=setup();ensureMonth('2027-03',state,{});
  state.roster[2].startDate='2027-04-12';
  assert.equal(state.months['2027-03'].roster[2].startDate,'2027-02-16');
  const april=newMonth('2027-04',state,{});
  assert.equal(april.roster[2].startDate,'2027-04-12');
});
test('backup validation accepts legacy and valid dates but rejects invalid dates',()=>{
  const {state}=setup();assert.equal(validateState(state),true);
  delete state.roster[2].startDate;delete state.months['2027-02'].roster[2].startDate;
  assert.equal(validateState(state),true);
  for(const date of ['2027-02-29','2028-02-30','2027-04-31','0000-01-01','abc',null]){
    const invalid=structuredClone(state);invalid.roster[2].startDate=date;assert.equal(validateState(invalid),false,String(date));
  }
  state.roster[2].startDate='2028-02-29';assert.equal(validateState(state),true);
});
