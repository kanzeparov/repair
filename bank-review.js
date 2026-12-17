(() => {
  'use strict';
  const root = document.getElementById('bank-review');
  if (!root || location.protocol === 'file:') return;
  const num = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2});
  const two = new Intl.NumberFormat('ru-RU', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const signs = {RUB:'₽', KZT:'₸', EUR:'€', USD:'$', AED:'AED'};
  function money(n, unit='RUB') {
    if (!Number.isFinite(n)) return 'нет данных';
    return (Number.isInteger(n) ? num : two).format(n) + ' ' + (signs[unit] || unit);
  }
  function element(tag, parent, cls, str) {
    const node = document.createElement(tag);
    if (cls) node.className = 'br-' + cls;
    if (str != null) node.textContent = str;
    parent.appendChild(node);
    return node;
  }
  function show(p, ledger) {
    const a = p.bankReview;
    if (!a) throw new Error('missing data');
    const {black, freedom, tbc, transferPairs:pairs} = a;
    const when = a.date.split('-').reverse().join('.');
    const sum = key => pairs.reduce((s,t)=>s+t[key],0);
    const charges = ledger?.tx?.filter(t=>t.id===a.feeId) || [];
    const feeOK = charges.length===1 && charges[0].amount===sum('fee') && charges[0].date===a.date;
    const showFull = root.dataset.view==='full';
    const container = document.createDocumentFragment();
    const head = element('div', container, 'head');
    const title = element('div',head,'title');
    element('strong',title,null,'Банки');
    // Use the saved review event for older snapshots. Reloads, rate changes and other edits are not reviews.
    const event = (p.log||[]).slice().reverse().find(e=>e.field==='bankReview' ||
      (e.k==='label' && e.lbl==='Сверка банков' && e.to===a.date));
    const stamp = a.checkedAt || event?.t;
    const fmt = new Intl.DateTimeFormat('ru-RU', {
      timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',hourCycle:'h23'
    });
    const checked = stamp ? new Date(stamp) : null;
    const withTime = checked && Number.isFinite(checked.getTime());
    const moscow = withTime ? fmt.format(checked)+' МСК' : when;
    const time=element('time',title,'stamp','Последняя проверка · '+moscow);
    time.dateTime=withTime ? checked.toISOString() : a.date;
    time.title='Время сверки в «Финансах». У каждого остатка своя дата подтверждения.';
    element('span',title,'status',a.complete?'Проверено':'Частичная сверка');
    const go = element('a',head,'go',showFull?'Открыть план →':'Подробная сводка →');
    go.href = (showFull?'plan':'dashboard')+'.html#bank-review';
    const cards = element('div', container,'cards');
    const card = (name,amount,detail,cls) => {
      const item = element('div',cards,'account');
      element('span',item,null,name);
      element('b',item,cls,amount);
      element('small',item,null,detail);
    };
    card('Райффайзен','Ждём остатки','Текущий счёт — '+a.raif[0].asOf.slice(0,5)+', накопительный — '+a.raif[1].asOf.slice(0,5),'attention');
    card('Т-Банк · Black · '+(black.asOf||when.slice(0,5))+' '+black.at,money(black.RUB)+'  /  '+money(black.KZT,'KZT'),money(black.AED,'AED')+' · после двух переводов');
    card('Freedom KZ · '+(freedom.asOf||when.slice(0,5))+' '+freedom.at,money(freedom.KZT,'KZT'),money(freedom.USD,'USD')+'  /  '+money(freedom.EUR,'EUR')+' · карта');
    card('TBC Georgia · '+(tbc.asOf||when.slice(0,5)),'Нужна сверка','Главная и карта расходятся на '+money(Math.abs(tbc.cardUSD-tbc.homeUSD),'USD'),'attention');
    const details = element('details',container,'detail');
    details.open = showFull || location.hash==='#bank-review';
    element('summary',details,null,'План и факт по банкам · операции · что ещё проверить');
    const body = element('div', details,'inside');
    const row = (parent,first,second,third) => {
      const r=element('div',parent,'line');
      element('b',r,null,first);
      const v=element('div',r,'number',second);
      element('div',r,'desc',third);
      return v;
    };
    element('div',body,'source',a.basis+' · ревизия '+p.rev+'. Дата прогноза определяется по Москве. У каждого счёта своя дата подтверждения. Общий фактический остаток пока неизвестен.');
    const facts = element('div',body,'group');
    element('h3',facts,null,'Райффайзен · последняя сверка по каждому счёту');
    const raifPlan=element('p',facts,'note');
    const access=a.raifAccess;
    if(access?.at && Number.isFinite(Date.parse(access.at))){
      const line=element('p',facts,'access');
      const t=element('time',line,null,'Проверка доступа · '+fmt.format(new Date(access.at))+' МСК');
      t.dateTime=access.at;
      element('span',line,null,access.status);
    }
    a.raif.forEach(item=>row(facts,item.name,item.asOf,item.gap));
    const reconcile=element('div',body,'group');
    element('h3',reconcile,null,'Что вошло в старт плана');
    const atPlan = element('p',reconcile,'note');
    row(reconcile,'Т-Банк · Black',money(black.RUB)+' и '+money(black.KZT,'KZT'),'Тенге оценены отдельно от валюты на Freedom. Другие продукты Т-Банка ещё не сверены.');
    row(reconcile,'Freedom · карта',money(freedom.USD,'USD')+' и '+money(freedom.KZT,'KZT'),'Валюты карты учтены один раз. '+money(freedom.EUR,'EUR')+' вне расчёта. RUB, TRY, CNY и AED по нулям. Вклады сверяются отдельно.');
    row(reconcile,'TBC · сумма не включена',money(tbc.homeUSD,'USD')+' / '+money(tbc.cardUSD,'USD'),'Главная и карта на '+when+'. Число блокировок — '+tbc.holds+'. Ждём доступную сумму после проведения. Эквивалент в лари отдельно не прибавлен.');
    const rate = element('p',reconcile,'source');
    const operations=element('div',body,'group');
    element('h3',operations,null,'Т-Банк → Freedom · '+when);
    element('p',operations,'note','Списано '+money(sum('rub')+sum('fee'))+', из них '+money(sum('rub'))+' между своими счетами. Зачислено '+money(sum('kzt'),'KZT')+'. Расход — '+money(sum('fee'))+'.');
    pairs.forEach(t=>row(operations,t.debit+' → '+t.credit,money(t.rub)+' → '+money(t.kzt,'KZT'),'Зачислено · комиссия '+money(t.fee)));
    element('p',operations,feeOK?'source':'attention',feeOK?'Комиссия учтена в трекере один раз. Обе суммы уже в остатках на картах.':'Запись комиссии в трекере требует сверки.');
    const other=element('div',body,'group');
    element('h3',other,null,'Что ещё сверено и что остаётся в плане');
    row(other,'Аванс на подписки',money(a.confirmedAdvance),'Начисление подтвердил Руслан '+when+'. Перенесённый прогноз снят. Повторного дохода в плане нет.');
    row(other,'МТС · '+a.mtsTopUp.date,money(a.mtsTopUp.rub),'Пополнение по приложению. Платёжная карта пока не установлена. Плату по дням повторно не прибавляем.');
    const gpt=element('p',other,'note');
    element('p',other,'source','Продление Paper VPN требует сверки с июльскими операциями Freedom. В плане оставлен резерв.');
    const gaps=element('div',body,'group');
    element('h3',gaps,null,'Остальные банки и кошельки · нет подтверждённых остатков на '+when);
    const list=element('div',gaps,'gaps');
    for(const [bank,gap] of a.gaps){
      const item=element('div',list,'gap');
      element('b',item,null,bank);
      element('div',item,'desc',gap);
    }
    const foot=element('div',body,'foot');
    for(const [target,label] of [['index.html','Трекер расходов'],['cards.html','План по дням'],['monthly-expenses.html#service-costs','Связь и подписки']]){
      const link=element('a',foot,null,label); link.href=target;
    }
    window.updateBankPlan = plan => {
      const s=plan.startParts||{};
      raifPlan.textContent='В прогнозе '+money(s.raif)+'. Это стартовая оценка. Нет полного подтверждения на '+when+'. Старые остатки разных дат не складываются.';
      const same=s.tkf===black.RUB && s.tkfKzt===black.KZT && s.freedom===freedom.USD && s.freedomKzt===freedom.KZT;
      atPlan.textContent=same?'Остатки Black и карты Freedom совпадают с планом.':'План отличается от последнего подтверждения. Проверьте стартовые суммы.';
      rate.textContent='Оценка при сверке по курсу ЦБ на '+a.dateRates+' за вычетом 5% — '+two.format(a.usdRub*.95)+' ₽ за доллар и '+two.format(a.kztRub*95)+' ₽ за 100 ₸. Для валютных расходов сначала используются средства на карте. На недостающее заложено '+money(plan.fxFunding?.rubPerUsd)+' за доллар.';
      const i=(plan.labels||[]).findIndex(l=>l.startsWith('Подписка: Codex'));
      const u=plan.units?.[i+'_'+a.subscription.col];
      gpt.textContent='ChatGPT Pro · '+a.subscription.date+' · '+(u?.u==='kzt'?'план '+money(u.v,'KZT'):'план требует сверки')+'. Списание за этот период ещё не подтверждено.';
    };
    window.updateBankPlan(p);
    root.replaceChildren(container);
    root.hidden=false;
    if(root.dataset.view==='small') cards.hidden=true;
    if(root.dataset.view==='small') details.addEventListener('toggle',()=>{cards.hidden=!details.open;});
    if(details.open) cards.hidden=false;
    window.addEventListener('hashchange',()=>{if(location.hash==='#bank-review') details.open=true;});
  }
  const read=async url=>{
    const r=await fetch(url,{cache:'no-store'});
    if(!r.ok) throw new Error('bank review');
    return r.json();
  };
  Promise.all([read('/api/plan'),read('/api/data').catch(()=>null)]).then(([p,d])=>show(p,d)).catch(()=>{
    root.hidden=false;
    root.textContent='Сверка банков недоступна. Суммы прогноза не подтверждают остатки в приложениях.';
  });
})();
