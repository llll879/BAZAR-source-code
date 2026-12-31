/* ===== Кварки и приглашения ===== */
const COIN_KIND = { transfer_in:'Перевод вам', transfer_out:'Ваш перевод', welcome:'Подарок за знакомство', daily:'Ежедневный бонус', ref:'Друг присоединился', invited:'Бонус по приглашению', milestone:'Пять друзей', premium:'BAZAR Premium', gift:'Подарок', dev:'От разработчика' };
const PLAN_NAME = { m1:'1 месяц', m3:'3 месяца', y1:'1 год' };
/* 1 кварк, 2 кварка, 5 кварков */
const bz = n => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? 'кварков' : b === 1 ? 'кварк' : b > 1 && b < 5 ? 'кварка' : 'кварков' };
const QUARK = '{{img:quark}}';
/* банкнота: картинка без цифр, баланс и слово «кварк» пишем поверх */
const banknote = d => { const n = d.endless ? 1 : String(d.balance).length, big = n <= 3 ? 300 : n <= 5 ? 240 : n <= 7 ? 180 : 130;
  return `<div class="wl-note" id="wNote"><svg viewBox="0 0 1774 887" role="img" aria-label="Банкнота BAZAR: ${d.endless ? '∞' : d.balance} ${bz(d.balance)}"><image href="${QUARK}" width="1774" height="887"/>
    <text class="bz-num" x="105" y="575" font-size="${big}">0</text><text x="320" y="705" font-size="128">${bz(d.balance).toUpperCase()}</text>
    <text class="bz-num" x="1697" y="267" text-anchor="end" font-size="${n === 1 ? 260 : n <= 5 ? 140 : 110}">0</text></svg></div>`; };
/* касса разработчика: начислить или списать (права проверяет сервер) */
const devBox = d => d.dev ? `<div class="wl-dev"><h4>Касса разработчика</h4><button class="btn ghost" data-ny-preview style="margin-bottom:10px">🎄 Посмотреть новогоднюю рулетку</button><input class="inp" id="dvWho" placeholder="@ник (пусто — себе)" autocapitalize="off" autocomplete="off"><input class="inp" id="dvSum" type="number" inputmode="numeric" min="1" max="1000000000" placeholder="Сколько кварков"><div><button class="btn" type="button" data-dev="1">Начислить</button><button class="btn ghost" type="button" data-dev="-1">Списать</button></div><button class="btn ghost" type="button" id="dvInf">${d.endless ? 'Выключить бесконечные кварки' : '∞ Бесконечные кварки себе'}</button></div>` : '';
async function viewWallet(el) {
  const d = await api('/coins');
  if (d.endless) d.balance = Infinity;
  const lit = d.streak % 7 || (d.streak ? 7 : 0), filled = d.daily && lit === 7 ? 0 : lit;
  const next = d.plans.find(p => p.price > d.balance) || d.plans[d.plans.length - 1];
  el.innerHTML = `${head('Кошелёк')}<div class="wl">
    ${banknote(d)}${devBox(d)}
    <div class="wl-next"><u style="width:${Math.min(100, d.balance / next.price * 100)}%"></u></div>
    <p class="wl-dim">${d.balance >= next.price ? 'Хватает на Premium' : `Ещё ${next.price - d.balance} до Premium на ${PLAN_NAME[next.id]}`}</p>
    <div class="wl-week">${[0,1,2,3,4,5,6].map(n => `<i class="${n < filled ? 'on' : ''}">${n < filled ? '◈' : '+' + (5 + n)}</i>`).join('')}</div>
    <button class="btn" id="cDaily" type="button" ${d.daily ? '' : 'disabled'}>${d.daily ? 'Поставить штамп дня' : 'Штамп стоит. Приходите завтра'}</button>
    <div class="wl-ticket"><div><small>ПРИГЛАСИТЕЛЬНЫЙ НА ДВОИХ</small><h3>+100 вам, +50 другу</h3><p>За каждых пятерых ещё +250. Засчитаем, когда друг пробудет сутки и напишет 5 сообщений.</p></div>
      <div class="wl-stub"><button type="button" id="cCode">${esc(d.code)}</button><button class="btn" id="cCopy" type="button">Копировать ссылку</button><small>Позвано ${d.invited} · засчитано ${d.rewarded}</small></div></div>
    ${d.can_code ? '<div class="wl-enter"><input class="inp" id="cIn" placeholder="Код друга" autocapitalize="off" maxlength="16"><button class="btn" id="cUse" type="button">Ввести</button></div>' : ''}
    <h4>Premium за монеты</h4>
    ${d.plans.map(p => `<button class="wl-plan" type="button" data-plan="${p.id}" ${d.balance < p.price ? 'data-poor' : ''}><span>✦ ${PLAN_NAME[p.id]}</span><em></em><b>◈ ${p.price}</b></button>`).join('')}
    <div class="wl-receipt"><h4>ЧЕК</h4>${d.log.length ? d.log.map(x => `<div><span>${COIN_KIND[x.kind] || x.kind}</span><em></em><b>${x.delta > 0 ? '+' : ''}${x.delta}</b></div>`).join('') : '<div>Пока пусто</div>'}<div class="wl-total"><span>ИТОГО</span><em></em><b>${d.endless ? '∞' : d.balance}</b></div></div></div>`;
  const sums = el.querySelectorAll('.bz-num'), t0 = performance.now();
  const tick = t => { const p = Math.max(0, Math.min(1, (t - t0) / 700)); sums.forEach(x => x.textContent = d.endless ? '∞' : Math.round(d.balance * (1 - (1 - p) ** 3))); if (p < 1 && sums[0].isConnected) requestAnimationFrame(tick) };
  requestAnimationFrame(tick);
  const note = $('#wNote', el);                  // банкнота наклоняется за пальцем, по ней идёт блик
  note.onpointermove = e => { const r = note.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    note.style.transform = `perspective(700px) rotateY(${x * 14}deg) rotateX(${-y * 14}deg)`; note.style.setProperty('--gx', x * 40 + 'px') };
  note.onpointerleave = note.onpointercancel = () => { note.style.transform = ''; note.style.removeProperty('--gx') };
  const act = (b, fn) => { if (b) b.onclick = async () => { b.disabled = true; try { await fn() } catch (e) { toast(e.message, 1); b.disabled = false } } };
  act($('#cDaily', el), async () => { const r = await post_('/coins/daily'); toast(`+${r.got} · дней подряд: ${r.streak}`); await viewWallet(el) });
  act($('#cUse', el), async () => { await post_('/coins/code', { code: $('#cIn', el).value }); toast('Код принят'); await viewWallet(el) });
  act($('#dvInf', el), async () => { await post_('/coins/dev', { endless: !d.endless }); toast(d.endless ? 'Счёт снова обычный' : 'Теперь у вас ∞ кварков'); await viewWallet(el) });
  el.querySelectorAll('[data-dev]').forEach(b => act(b, async () => {
    const who = $('#dvWho', el).value.trim(), sum = Math.floor(+$('#dvSum', el).value);
    if (!(sum > 0)) throw new Error('Введите число кварков');
    let id = null;
    if (who) { const r = await api('/resolve?name=' + encodeURIComponent(who)); if (r.kind !== 'user') throw new Error('Это не пользователь'); id = r.id }
    const delta = sum * +b.dataset.dev;
    if (!await confirmBox(`${delta > 0 ? 'Начислить' : 'Списать'} ${sum} ${bz(sum)}: ${who || 'себе'}?`)) { b.disabled = false; return }
    const r = await post_('/coins/dev', { user_id: id, delta });
    toast(`Готово. Теперь на счёте ${r.balance} ${bz(r.balance)}`); await viewWallet(el);
  }));
  $('#cCopy', el).onclick = () => navigator.clipboard.writeText(d.link).then(() => toast('Ссылка скопирована'), () => toast(d.link));
  $('#cCode', el).onclick = () => navigator.clipboard.writeText(d.code).then(() => toast('Код скопирован'), () => {});
  el.querySelectorAll('[data-plan]').forEach(b => act(b, async () => {
    const p = d.plans.find(x => x.id === b.dataset.plan);
    if (d.balance < p.price) throw new Error(`Не хватает ${p.price - d.balance} ${bz(p.price - d.balance)}`);
    if (await confirmBox(`Купить Premium на ${PLAN_NAME[p.id]} за ${p.price} ${bz(p.price)}?`)) { await post_('/coins/premium', { plan: p.id }); toast('Premium подключён'); await viewWallet(el) }
    else b.disabled = false;
  }));
}
/* пришли по ссылке приглашения: запоминаем код и применяем после регистрации */
(() => {
  try {
    const ref = new URLSearchParams(location.search).get('ref');
    if (ref) localStorage.setItem('kf_ref', ref);
    let busy = false;
    const apply = async () => {
      const code = localStorage.getItem('kf_ref');
      if (!code || busy || !localStorage.getItem('kf_token')) return;
      busy = true;
      try { await post_('/coins/code', { code }); localStorage.removeItem('kf_ref') }
      catch (e) { if (/не подходит|первые 3 дня/.test(e.message)) localStorage.removeItem('kf_ref') }
      busy = false;
    };
    addEventListener('hashchange', apply); addEventListener('load', () => setTimeout(apply, 1500));
  } catch (e) {}
})();
