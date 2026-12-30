const BZPay = (() => {
  const wrap = 'padding:16px;display:flex;flex-direction:column;gap:10px';
  async function pay(el, body) {
    try {
      const d = await api('/pay', body ? { method: 'POST', body } : {});
      el.innerHTML = `<div style="${wrap}"><div class="sec">Баланс: ${d.balance} кварков</div>
        <input class="inp" name="to" placeholder="@юзернейм"><input class="inp" name="amount" type="number" min="1" placeholder="Сумма">
        <input class="inp" name="note" maxlength="200" placeholder="За что (для счёта)">
        <button class="btn" data-a="send">Перевести</button><button class="btn ghost" data-a="bill">Выставить счёт</button>
        <div class="sec">Открытые счета</div>${d.bills.map(b => `<div>${b.mine ? 'Вы ждёте от' : 'Счёт от'} ${esc(b.name)}: <b>${b.amount}</b> ${esc(b.note)}</div>
        ${b.mine ? '' : `<button class="btn sm" data-a="pay" data-id="${b.id}">Оплатить ${b.amount}</button>`}<button class="btn sm ghost" data-a="cancel" data-id="${b.id}">${b.mine ? 'Отменить' : 'Отклонить'}</button>`).join('') || '<small>Нет</small>'}</div>`;
      el.querySelectorAll('[data-a]').forEach(x => x.onclick = async () => {
        const v = n => el.querySelector(`[name=${n}]`).value.trim(), act = x.dataset.a;
        if (act === 'send' && !await confirmBox(`Перевести ${v('amount')} кварков пользователю ${v('to')}?`)) return;
        if (act === 'pay' && !await confirmBox(x.textContent + ' кварков?')) return;
        x.disabled = true;
        pay(el, { act, to: v('to'), amount: v('amount'), note: v('note'), id: x.dataset.id });
      });
    } catch (e) { toast(e.message, 1); if (body) pay(el); }
  }
  async function catalog(el, body) {
    try {
      const d = await api('/catalog', body ? { method: 'POST', body } : {});
      el.innerHTML = `<div style="${wrap}"><div class="sec">Каталог ботов</div>${d.bots.map(b => `<div><b>${esc(b.title)}</b> @${esc(b.username)}<br><small>${esc(b.about)}</small></div>
        <button class="btn sm" data-href="#/c/${b.id}">Открыть</button>${b.mine ? `<button class="btn sm ghost" data-id="${b.id}" data-on="${b.on ? '' : 1}">${b.on ? 'Убрать из каталога' : 'Добавить в каталог'}</button>` : ''}`).join('') || '<small>Пока пусто</small>'}</div>`;
      el.querySelectorAll('[data-on]').forEach(x => x.onclick = () => catalog(el, { id: x.dataset.id, on: !!x.dataset.on }));
    } catch (e) { toast(e.message, 1); }
  }
  return { pay, catalog };
})();
