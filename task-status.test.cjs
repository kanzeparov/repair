const test = require('node:test');
const assert = require('node:assert/strict');
const status = require('./task-status.js');
const rollover = require('./task-rollover.cjs');

const day = '2026-12-18', yesterday = '2026-12-17';
const task = {id:1,date:yesterday,txt:'Дело',done:false};
test('Срок, скрытие и выполнение', () => {
  assert.ok(status.missed(task,yesterday));
  assert.ok(status.missed(task,day));
  assert.ok(!status.canMove(task,day));
  for (const fields of [{date:null},{date:'2026-12-19'},{done:true},{arch:true},{archived:true},{hideUntil:'2026-12-19'}]) {
    assert.ok(!status.missed({...task,...fields},day));
    assert.ok(!status.canMove({...task,...fields,optional:true},day));
  }
});
test('Только явная пометка позволяет перенос', () => {
  for (const fields of [{optional:true},{nonUrgent:true},{status:'несрочная'},{priority:'optional'},
    {txt:'🪒 Побриться (опционально)'},{txt:'⏭ 16.12 → 17.12 (страница задач дня, +1 д). Несрочно — читать'}]) {
    const t = {...task,...fields};
    assert.ok(!status.missed(t,day));
    assert.ok(!status.canMove(t,yesterday));
    assert.ok(status.canMove(t,day));
  }
  for (const fields of [{txt:'Срочно — позвонить'},{txt:'Спросить, срочно или несрочно'},
    {optional:false,txt:'Дело (опционально)'},{urgent:true,optional:true}]) {
    assert.ok(status.missed({...task,...fields},day));
    assert.ok(!status.canMove({...task,...fields},day));
  }
});
test('При конфликте перечитывает данные, сохраняет чужое закрытие и не дублирует перенос', async () => {
  let d = {tasks:[task,{...task,id:2,optional:true},{...task,id:3,optional:true}],rev:11,log:[]};
  let writes=0;
  const api=async opts=>{
    if (!opts) return structuredClone(d);
    writes++;
    if (writes===1) {d.tasks[1].done=true;d.rev++;return null}
    const next=JSON.parse(opts.body);
    assert.equal(next.rev,d.rev+1);
    d=next;
    return {ok:true};
  };
  const backup=async data=>assert.deepEqual(data,d);
  assert.equal(await rollover(api,backup,day),1);
  assert.equal(await rollover(api,backup,day),0);
  assert.equal(d.tasks[1].done,true);
  assert.equal(d.tasks[2].date,day);
  assert.equal(d.tasks[0].date,yesterday);
  assert.deepEqual(d.log.map(r=>[r.k,r.id,r.from,r.to]),[['rollover',3,yesterday,day]]);
  assert.equal(writes,2);
});
