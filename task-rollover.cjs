// Фоновый запуск через local.btt.optional-tasks. Работает и при закрытых вкладках.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const status = require('./task-status.js');
const api = 'http://127.0.0.1:8765/api/tasks';

async function request(options = {}) {
  const response = await fetch(api, {...options, signal:AbortSignal.timeout(15000), redirect:'error'});
  if (response.status === 409 && options.method === 'POST') return null;
  if (!response.ok) throw Error('HTTP ' + response.status);
  return response.json();
}

async function backup(data) {
  const dir = path.join(os.homedir(), 'Library', 'Application Support', 'BTT', 'optional-tasks');
  await fs.mkdir(dir, {recursive:true, mode:0o700});
  const file = path.join(dir, 'before-rollover.json');
  await fs.writeFile(file + '.tmp', JSON.stringify(data), {mode:0o600});
  await fs.rename(file + '.tmp', file);
}

async function rollover(readWrite = request, saveBackup = backup, day = status.today()) {
  for (let attempt=0; attempt<4; attempt++) {
    const data = await readWrite();
    if (!Array.isArray(data.tasks) || !Array.isArray(data.log) || !Number.isSafeInteger(data.rev))
      throw Error('Некорректная ревизия задач');
    const moving = data.tasks.filter(t => status.canMove(t,day));
    if (!moving.length) return 0;
    await saveBackup(data);
    const ts = new Date().toISOString();
    for (const t of moving) {
      data.log.push({ts, k:'rollover', id:t.id, from:t.date, to:day,
        txt:String(t.txt || '').slice(0,70), src:'codex'});
      t.date = day;
    }
    data.rev++;
    const result = await readWrite({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    if (result === null) continue;
    if (!result.ok) throw Error('Нет подтверждения записи');
    const saved = await readWrite();
    const byId = new Map(saved.tasks.map(t => [t.id,t]));
    if (saved.rev < data.rev || moving.some(t => byId.get(t.id)?.date !== day))
      throw Error('Не удалось подтвердить перенос');
    return moving.length;
  }
  throw Error('Конфликт ревизий');
}

module.exports = rollover;
if (require.main === module) {
  rollover().then(n => console.log(status.today(), 'Перенесено', n))
    .catch(e => {console.error(status.today(), e.cause?.code || e.message);process.exitCode=1;});
}
