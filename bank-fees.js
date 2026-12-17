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
  window.renderBankFees = d => {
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
      node(label,'small',p.note);
      node(line,'b',p.cost.amount);
    }
  };
  if (document.currentScript.hasAttribute('data-load-plan')) {
    fetch('/api/plan',{cache:'no-store'}).then(r=>r.json()).then(window.renderBankFees)
      .catch(()=>{ const el=document.getElementById('bank-fees'); el.hidden=false;
        node(el,'article','Не удалось загрузить комиссии из финансового плана.'); });
  }
})();
