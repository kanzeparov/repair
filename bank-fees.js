// Обе страницы читают одну сводку из плана. Денежные суммы берём из строк,
// чтобы карточки не становились вторым источником расходов.
(() => {
  const fmt = n => Number(n).toLocaleString('ru-RU', {maximumFractionDigits:2});
  const symbols = {gel:'₾', kzt:'₸', usd:'$', gbp:'£'};
  function node(parent, tag, label, cls) {
    const el = document.createElement(tag);
    if (label != null) el.textContent = label;
    if (cls) el.className = cls;
    parent.append(el);
    return el;
  }
  function charge(d, key) {
    if (!key) return null;
    const r = d.labels.findIndex(s => s.startsWith(key));
    const c = d.rows[r]?.findIndex((v,i) => i >= d.bankFees.fromCol && v > 0);
    if (!(c >= 0)) return null;
    const q = d.units?.[r+'_'+c], rub = d.rows[r][c];
    return {rub, q, amount:q ? fmt(q.v)+' '+(symbols[q.u] || q.u) : fmt(rub)+' ₽'};
  }
  // Сверка с приложениями только поясняет план. Остатки и тарифы не участвуют в расчёте.
  const services = document.getElementById('service-costs');
  let snapshot, plan;
  // Календарные даты без часового пояса устройства, включая смену месяца и года.
  const shortDate = iso => iso.split('-').reverse().join('.');
  function datesForServices() {
    return (snapshot.schedule || []).flatMap(item => item.dates.map(due => {
      const date = new Date(due + 'T00:00:00Z');
      date.setUTCDate(date.getUTCDate() - 1);
      const check = date.toISOString().slice(0, 10);
      const amount = item.key ? charge(plan, item.key)?.amount : item.detail;
      return {...item, due, check, amount};
    })).filter(e => e.amount).sort((a,b) => a.due.localeCompare(b.due));
  }
  function dayNotes(events) {
    const row = document.querySelector('#dayTable .sc-days');
    if (!row) return;
    row.hidden = true;
    row.querySelectorAll('[data-service-day]').forEach(cell => {
      const date = cell.dataset.serviceDay;
      cell.replaceChildren();
      for (const event of events) {
        if (event.check === date) node(cell,'div','Проверить · ' + event.service,'sc-check');
        if (event.due === date) {
          const note = node(cell,'div',event.service + ' · ' + event.kind + ' · ' + event.amount);
          note.title = 'Контрольная дата. Дополнительного расхода нет.';
        }
      }
      if (cell.childElementCount) row.hidden = false;
    });
  }
  window.renderServiceDays = () => {
    if (snapshot && plan) dayNotes(datesForServices());
  };
  function renderServices() {
    if (!services || !plan || !snapshot) return;
    const rows = snapshot.items.map(item => {
      const cost = item.key && charge(plan, item.key);
      let reserve = item.reserve || 'Требует проверки';
      if (item.key) {
        reserve = cost ? cost.amount : 'Нет суммы в плане';
        if (cost?.q && item.annual) {
          reserve += ' в год · ' + fmt(cost.q.v / 12) + ' ' + symbols[cost.q.u] + ' в месяц для резерва';
        }
      }
      return {...item, reserve};
    });
    const events = datesForServices();
    const state = JSON.stringify([snapshot.asOf, rows, events]);
    if (services._rendered === state) return;
    services._rendered = state;
    services.hidden = false;
    services.replaceChildren();
    const summary = node(services,'summary','Связь, интернет и подписки · ' + snapshot.asOf);
    node(summary,'span','Проверка баланса за день до списания','sc-badge');
    node(services,'p',snapshot.rule,'sc-rule');
    const dates = node(services,'ol',null,'sc-dates');
    for (const e of events) {
      const line = node(dates,'li');
      node(line,'time','Проверить ' + shortDate(e.check),'sc-check').dateTime = e.check;
      node(line,'time',(e.dateLabel || 'Списание') + ' ' + shortDate(e.due)).dateTime = e.due;
      const label = node(line,'div',e.service);
      node(label,'small',e.kind);
      node(line,'b',e.amount);
    }
    dayNotes(events);
    node(services,'p',snapshot.note);
    const list = node(services,'div',null,'sc-list');
    for (const item of rows) {
      const card = node(list,'article');
      node(card,'h3',item.name);
      node(card,'strong',item.fee);
      node(card,'p',item.note);
      node(card,'small','План · ' + item.reserve);
    }
  }
  if (services) {
    const expand = () => { if (location.hash === '#service-costs') services.open = true; };
    expand();
    window.addEventListener('hashchange', expand);
    fetch('service-costs.local.json',{cache:'no-store'}).then(r => {
      if (!r.ok) throw Error('Нет локальной сверки');
      return r.json();
    }).then(data => { snapshot = data; renderServices(); }).catch(() => {
      services.hidden = false;
      node(services,'summary','Связь и интернет · локальная сверка недоступна');
    });
  }
  window.renderBankFees = d => {
    if (d?.bankFees && d?.labels && d?.rows) {
      plan = d;
      renderServices();
    }
    const el = document.getElementById('bank-fees');
    if (!el) return;
    const info = d?.bankFees;
    el.hidden = !info?.items?.length;
    if (el.hidden) return;
    // При вводе в таблице не теряем фокус и состояние раскрытого списка.
    const items = info.items.map(i => ({...i, cost:charge(d,i.key)}));
    const payments = info.payments.map(i => ({...i,cost:charge(d,i.key)})).filter(i=>i.cost);
    const state = JSON.stringify([items,payments,info.asOf]);
    if (el._rendered === state) return;
    el._rendered = state;
    const open = el.querySelector('details')?.open || false;
    el.replaceChildren();
    const header = node(el,'header');
    node(header,'h2','Банковские комиссии');
    node(header,'small','План на '+info.asOf+' · суммы учтены в таблице один раз');
    const deck = node(el,'div',null,'bf-items');
    for (const item of items) {
      const card = node(deck,'article'), main = node(card,'div',null,'bf-main');
      node(main,'b',item.name);
      const cost = item.cost;
      const monthly = item.period === 'month';
      const value = cost ? cost.amount+(monthly ? ' / месяц' : ' / год') : item.key ? 'Нет суммы в плане' : item.status;
      node(main,'strong',value,item.pending || (item.key && !cost) ? 'bf-pending' : '');
      if (monthly && cost?.q?.u === 'gel') {
        node(card,'p','≈ '+fmt(cost.rub)+' ₽ в месяц · '+fmt(cost.q.v*12)+' ₾ за 12 месяцев');
      } else if (cost?.q?.u === 'gel' && item.monthly > 0) {
        const saved = item.monthly*12-cost.q.v;
        const benefit = saved > 0 ? ' · экономия '+fmt(saved)+' ₾ в год' : '';
        node(card,'p','≈ '+fmt(cost.rub)+' ₽ в год · '+fmt(cost.q.v/12)+' ₾ в месяц'+benefit);
      }
      node(card,'p',item.note);
    }
    if (!payments.length) return;
    const detail = node(el,'details');
    detail.open = open;
    node(detail,'summary','Регулярные платежи по карте и подписки в тенге · '+payments.length+' в плане');
    const list = node(detail,'div',null,'bf-list');
    for (const p of payments) {
      const line = node(list,'div',null,'bf-line');
      const label = node(line,'div',p.name);
      node(label,'small',p.key.startsWith('Связь:') ? 'Резерв на связь. Тариф см. в сверке ниже.' : p.note);
      node(line,'b',p.cost.amount);
    }
  };
  if (document.currentScript.hasAttribute('data-load-plan')) {
    fetch('/api/plan',{cache:'no-store'}).then(r=>r.json()).then(window.renderBankFees)
      .catch(()=>{ const el=document.getElementById('bank-fees'); el.hidden=false;
        node(el,'article','Не удалось загрузить комиссии из финансового плана.'); });
  }
})();
