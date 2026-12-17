// Единые правила для календаря, карточек и фонового переноса.
const TaskStatus = (() => {
  const msk = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Moscow'});
  const today = () => msk.format(new Date());
  const visible = (t, day) => !t.arch && !t.archived && (!t.hideUntil || t.hideUntil <= day);
  const flexibleLabel = /^(?:несрочн(?:о|ая)|не срочн(?:о|ая)|опциональн(?:о|ая)|необязательн(?:о|ая)|по желанию|optional|non-urgent)$/iu;

  function flexible(t) {
    if (t.urgent === true || t.optional === false) return false;
    if (t.optional === true || t.nonUrgent === true) return true;
    if ([t.priority,t.status].some(value => flexibleLabel.test(String(value || '').trim()))) return true;
    // Поддерживаем старые явные пометки без поиска по произвольному тексту задачи.
    const text = (t.txt || '').replace(/^(?:⏭[^\n]*?\)\.\s*)+/u,'').trim();
    const tag = text.match(/^(?:[\p{Extended_Pictographic}\uFE0F]\s*)*[\[(]?([а-яё ]{1,18})[\]):·—-]/iu);
    const suffix = text.match(/[\[(]([^\]()]+)[\])]\s*$/u);
    return [tag,suffix].some(match => match && flexibleLabel.test(match[1].trim()));
  }

  function pending(t, day) {
    return visible(t,day) && !t.done && !!t.date && t.date <= day;
  }
  const missed = (t, day) => pending(t,day) && !flexible(t);
  const canMove = (t, day) => pending(t,day) && t.date < day && flexible(t);

  function mark(cell, t, day, host = cell) {
    const red = missed(t,day);
    cell.classList.toggle('task-missed',red);
    host.querySelector(':scope > .task-state')?.remove();
    if (!red && (t.done || !visible(t,day) || !flexible(t))) return;
    const badge = document.createElement('span');
    badge.className = 'task-state';
    badge.textContent = red ? 'Не сделано' : 'Несрочно';
    host.prepend(badge);
  }
  // Обновляем оставленную открытой страницу после фонового переноса.
  function onNewDay(ready, refresh) {
    let previous = today();
    const check = () => {
      const current = today();
      if (document.hidden || current === previous || !ready()) return;
      if (msk.format(Date.now()-120000) !== current) return;
      previous = current;
      refresh(current);
    };
    setInterval(check, 60000);
    document.addEventListener('visibilitychange', check);
  }
  return {today,visible,flexible,missed,canMove,mark,onNewDay};
})();
if (typeof module !== 'undefined') module.exports = TaskStatus;
