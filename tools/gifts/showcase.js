/* ===== Витрина профиля: подарки на обложке и баланс кварков ===== */
let scReload = () => {};
/* узоры подарков: значки кольцами вокруг подарка, чем дальше — тем мельче и бледнее */
const PAT = {
  heart: '<path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 4-3 7-10 13z"/>',
  star: '<path d="M12 2l3 7 7 .5-5.500 4.500 2 7.500-6.500-4.500-6.500 4.500 2-7.500L2 9.500 9 9z"/>',
  snow: '<path d="M12 2v20M3 7l18 10M3 17L21 7M9 3l3 3 3-3M9 21l3-3 3 3" fill="none" stroke="#fff" stroke-width="1.8"/>',
  spark: '<path d="M12 1q1 10 11 11-10 1-11 11-1-10-11-11 10-1 11-11z"/>',
  flower: '<path d="M12 9C8 0 16 0 12 9c9-4 9 4 0 3 9 4 1 12 0 3-1 9-9 1 0-3-9 1-9-7 0-3z"/><circle cx="12" cy="12" r="3"/>',
  paw: '<circle cx="5" cy="10" r="2.500"/><circle cx="9.500" cy="5" r="2.500"/><circle cx="14.500" cy="5" r="2.500"/><circle cx="19" cy="10" r="2.500"/><path d="M12 11c5 0 8 10 3 10-2 0-2-1-3-1s-1 1-3 1c-5 0-2-10 3-10z"/>',
  moon: '<path d="M15 2a10 10 0 1 0 7 15A9 9 0 0 1 15 2z"/>',
  cross: '<path d="M10 2h4l-1 6 7-1v4l-7-1 1 12h-4l1-12-7 1V7l7 1z"/>',
  bolt: '<path d="M14 1L4 14h6l-1 9 11-14h-7z"/>',
  gem: '<path d="M6 3h12l4 6-10 13L2 9z"/>',
  crown: '<path d="M3 19L2 6l6 5 4-8 4 8 6-5-1 13z"/>',
  quark: '<g fill="none" stroke="#fff" stroke-width="1.500"><ellipse cx="12" cy="12" rx="11" ry="4"/><ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(120 12 12)"/></g><circle cx="12" cy="12" r="2"/>'
};
const patCache = {};
function patUrl(k) {
  if (patCache[k]) return patCache[k];
  let out = '';
  [[48, 8, 15, .3], [72, 12, 12, .22], [96, 16, 10, .13]].forEach(([r, n, s, o], i) => {
    for (let j = 0; j < n; j++) { const a = j / n * Math.PI * 2 + i * .35;
      out += `<g transform="translate(${(100 + r * Math.cos(a) - s / 2).toFixed(1)} ${(100 + r * Math.sin(a) - s / 2).toFixed(1)}) scale(${s / 24})" opacity="${o}">${PAT[k] || PAT.spark}</g>` }
  });
  return patCache[k] = `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 200 200" fill="#fff">${out}</svg>`)}')`;
}
const bdStyle = b => `--g1:${b.c1};--g2:${b.c2};--pat:${patUrl(b.sym)}`;
async function showcase(el, uid, own) {
  const root = el.querySelector('.pwrap');
  let d; try { d = await api('/gifts/showcase?id=' + uid) } catch (e) { return }
  if (!root || !el.contains(root)) return;   // страница может ещё не быть вставлена: ждёт ленту
  document.querySelectorAll('.sc-bar').forEach(x => x.remove());
  el.querySelectorAll('.sc-pins,.sc-coins,.sc-nft,.sc-move').forEach(x => x.remove());
  scReload = () => showcase(el, uid, own);
  if (d.pins.length) {
    const box = document.createElement('div'); box.className = 'sc-pins';
    box.innerHTML = d.pins.map(g => `<button type="button" class="sc-pin s${g.pin}${g.regular?' reg':''}" data-id="${g.id}" style="--c:${g.backdrop?g.backdrop.c1:'transparent'}" aria-label="${esc(g.title)}"><img data-bsrc="/forum/api/gifts/img/${esc(g.slug)}" alt=""></button>`).join('');
    el.appendChild(box);
    box.onclick = e => { const b = e.target.closest('.sc-pin'); if (b && !box.classList.contains('edit')) GIFT.show(+b.dataset.id, scReload) };
    scLayout(el, box, d.pins);
    if (own) scEditor(el, box, d.pins);
    scShelf(el, d.pins);
  }
  const bio = el.querySelector('.pbio');
  if (d.coins === null || !bio) return;
  if (d.endless) d.coins = Infinity;
  const card = document.createElement(own ? 'button' : 'div');
  card.className = 'sc-coins';
  if (own) { card.type = 'button'; card.dataset.href = '#/wallet' }
  card.style.setProperty('--note', `url("${QUARK}")`);
  card.innerHTML = `<b>${d.coins.toLocaleString('ru-RU')}</b><span>${bz(d.coins)}</span>${own ? `<small>${d.public ? 'Видно всем' : 'Видите только вы'}</small>` : ''}`;
  bio.before(card);
}
/* Место подарка хранится долями обложки: x — по ширине, y — по высоте, так оно переносится между телефоном и ПК */
function scSize(el) {
  const c = el.querySelector('.pcover');
  return { w: el.clientWidth, h: (c && c.offsetHeight) || 300 };   // в части тем без своей обложки .pcover скрыт
}
/* центр подарка не выходит за край и не накрывает кнопки «назад» и «⋯» */
function scClamp(el, box, x, y) {
  const { w, h } = scSize(el), R = 21;
  let px = Math.min(Math.max(x * w, R), w - R), py = Math.min(Math.max(y * h, R), h - R);
  const o = box.getBoundingClientRect();
  el.querySelectorAll('.ptop .ib').forEach(b => {
    const r = b.getBoundingClientRect();
    if (r.width && px > r.left - o.left - R && px < r.right - o.left + R && py < r.bottom - o.top + R)
      py = r.bottom - o.top + R;
  });
  return { x: px / w, y: py / h };
}
function scPlace(el, box, b, x, y) {
  const p = scClamp(el, box, x, y), { h } = scSize(el);
  b.style.left = (p.x * 100) + '%'; b.style.top = (p.y * h) + 'px';
  b.dataset.x = p.x.toFixed(4); b.dataset.y = p.y.toFixed(4);
}
/* первые пять мест заданы в стилях; шестой и дальше, пока их не переставили, ложатся сеткой */
function scDefault(el, box, b, pin) {
  const k = pin - 5;
  if (k >= 0) scPlace(el, box, b, .1 + (k % 6) * .16, .12 + (Math.floor(k / 6) % 6) * .15);
}
function scLayout(el, box, pins) {
  const apply = () => el.clientWidth && pins.forEach(g => {
    const b = box.querySelector(`[data-id="${g.id}"]`);
    if (!b) return;
    if (g.x != null && g.y != null) scPlace(el, box, b, g.x, g.y); else scDefault(el, box, b, g.pin);
  });
  apply();
  const ro = new ResizeObserver(() => { if (!el.clientWidth) return; if (!box.isConnected) ro.disconnect(); else if (!box.classList.contains('edit')) apply() });
  ro.observe(el);
}
/* режим расстановки (только свой профиль) */
function scEditor(el, box, pins) {
  const host = el.querySelector('#pbt'); if (!host) return;
  const open = document.createElement('button');
  open.type = 'button'; open.className = 'btn ghost sm sc-move'; open.textContent = '✦ Расставить';
  host.prepend(open);
  open.onclick = () => {
    scrollTo(0, 0); el.scrollTop = 0;
    open.disabled = true; box.classList.add('edit');
    const moved = new Map();   // id → место или null (сброс)
    const bar = document.createElement('div'); bar.className = 'sc-bar';
    bar.innerHTML = '<span>Перетащите подарки</span><button type="button" class="btn ghost sm" data-a="reset">Сбросить</button><button type="button" class="btn ghost sm" data-a="cancel">Отмена</button><button type="button" class="btn sm" data-a="save">Сохранить</button>';
    document.body.appendChild(bar);   // не внутри страницы: иначе нижнее меню перекрывает кнопки
    addEventListener('hashchange', () => bar.remove(), { once: true });
    let drag = null;
    box.onpointerdown = e => {
      const b = e.target.closest('.sc-pin'); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      const r = b.getBoundingClientRect();
      drag = { b, dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - (r.top + r.height / 2) };
      b.setPointerCapture(e.pointerId);
    };
    box.onpointermove = e => {
      if (!drag) return;
      e.stopPropagation();
      const o = box.getBoundingClientRect(), { w, h } = scSize(el);
      scPlace(el, box, drag.b, (e.clientX - drag.dx - o.left) / w, (e.clientY - drag.dy - o.top) / h);
      moved.set(+drag.b.dataset.id, { x: +drag.b.dataset.x, y: +drag.b.dataset.y });
    };
    box.onpointerup = box.onpointercancel = () => { drag = null };
    bar.onclick = async e => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'reset') {
        pins.forEach(g => moved.set(g.id, null));
        box.querySelectorAll('.sc-pin').forEach(b => { b.style.left = b.style.top = '' });
        pins.forEach(g => scDefault(el, box, box.querySelector(`[data-id="${g.id}"]`), g.pin));
        return;
      }
      if (a === 'save' && moved.size) {
        e.target.disabled = true;
        try { await post_('/gifts/layout', { items: [...moved].map(([id, p]) => ({ id, x: p ? p.x : null, y: p ? p.y : null })) }) }
        catch (err) { toast(err.message, 1); e.target.disabled = false; return }
        toast('Сохранено');
      }
      scReload();
    };
  };
}
/* отдельные блоки: обычные подарки и NFT */
function scShelf(el, pins) {
  const bio = el.querySelector('.pbio'); if (!bio) return;
  [['Подарки', pins.filter(g => g.regular)], ['NFT-подарки', pins.filter(g => !g.regular)]].forEach(([title, list]) => {
    if (!list.length) return;
    const s = document.createElement('section'); s.className = 'sc-nft';
    s.innerHTML = `<h3 class="sc-h">${title}</h3><div>${list.map(g => `<button type="button" data-id="${g.id}" aria-label="${esc(g.title)}"${g.regular ? ' class="reg"' : ` style="--c:${g.backdrop.c1};--c2:${g.backdrop.c2}"`}><img data-bsrc="/forum/api/gifts/img/${esc(g.slug)}" alt=""><small>${g.regular ? '' : '№ ' + g.serial.toLocaleString('ru-RU')}</small></button>`).join('')}</div>`;
    s.onclick = e => { const b = e.target.closest('button'); if (b) GIFT.show(+b.dataset.id, scReload) };
    bio.before(s);
  });
}
/* «Подарить себе» во вкладке своих подарков */
function selfGift(box, id, refresh) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn'; b.textContent = '🎁 Подарить себе'; b.style.cssText = 'width:100%;margin-bottom:10px';
  box.prepend(b);
  b.onclick = () => GIFT.pick({ id, name: 'себя', after: () => { toast('Подарок ваш'); refresh() } });
}
/* кнопка в карточке своего подарка */
function pinButton(box, it, changed) {
  const row = box.querySelector('.grow-btns'); if (!row) return;
  if (it.hidden) it.pin = null;
  const on = it.pin != null, b = document.createElement('button');
  b.type = 'button'; b.className = 'btn ghost sc-pinbtn'; b.textContent = on ? 'Убрать из шапки профиля' : '✦ Выставить в шапке профиля';
  row.before(b);
  b.onclick = async () => {
    b.disabled = true;
    try {
      it.pin = (await post_('/gifts/pin', { item_id: it.id, on: !on })).pin;
      if (!on) it.hidden = false;
      toast(on ? 'Убрано из шапки' : 'Подарок в шапке профиля'); b.remove(); pinButton(box, it, changed); scReload(); changed && changed();
    } catch (e) { toast(e.message, 1); b.disabled = false }
  };
}
