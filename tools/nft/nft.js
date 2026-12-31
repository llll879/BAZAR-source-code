const NFTM = (() => {
  const lite = localStorage.getItem('bazar_lite') ?? ((navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4 ? '1' : '0');
  document.documentElement.classList.toggle('lite', lite === '1');
  const st = document.createElement('style');
  st.textContent = `html.lite *,html.lite *::before,html.lite *::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition:none!important;box-shadow:none!important}html.lite #nyFx{display:none}
  .crow{content-visibility:auto;contain-intrinsic-size:auto 64px}.nftg{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px}.nftc{content-visibility:auto;contain-intrinsic-size:auto 230px;display:flex;flex-direction:column;gap:6px}.nftc img{width:100%;aspect-ratio:1;object-fit:contain;border-radius:14px}`;
  document.head.appendChild(st);
  st.textContent += `
  .nx{background:transparent!important;box-shadow:none!important;border:0!important}
  .nx .nx-tabs{display:flex;gap:4px;padding:4px;border-radius:16px;background:rgba(127,127,127,.16);overflow-x:auto;scrollbar-width:none;flex:none}
  .nx .nx-t{flex:1 0 auto;border:0;border-radius:12px;padding:10px 12px;font:600 14px/1.2 inherit;font-family:inherit;background:transparent;color:inherit;transition:background .25s,color .25s,transform .15s}
  .nx .nx-t{position:relative;z-index:1;padding-left:8px;padding-right:8px}
  .nx .nx-tabs{position:relative}
  .nx .nx-tabs,.nx .nftc,.nx .nx-b,.nx .nx-pill{border:1px solid rgba(160,160,160,.28)!important;box-shadow:inset 0 1px 1px rgba(255,255,255,.35),inset 0 -8px 14px rgba(255,255,255,.05),inset 0 0 0 1px rgba(255,255,255,.04)}
  .nx .nx-b,.nx .nx-pill{background:linear-gradient(165deg,rgba(190,190,190,.42),rgba(127,127,127,.14) 45%,rgba(160,160,160,.28))!important;color:inherit!important}
  .nx .nx-b.gh{background:rgba(127,127,127,.12)!important}
  .nx .nx-pill{position:absolute;top:4px;bottom:4px;left:0;border-radius:12px;pointer-events:none}
  .nx .nx-b{border-radius:14px;padding:11px 8px;font-weight:700;font-size:14px;font-family:inherit;width:100%;transition:transform .15s,opacity .2s}
  .nx .nx-t{border:0;border-radius:12px;background:transparent;color:inherit;font-weight:600;font-size:14px;font-family:inherit;padding-top:10px;padding-bottom:10px;flex:1 0 auto}
  .nx .nx-tabs{position:sticky;top:calc(var(--safe-t,0px) + 6px);z-index:20;background:linear-gradient(rgba(127,127,127,.16),rgba(127,127,127,.16)),var(--bg,#111)}
  .nx .nx-make{display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:24px;border:1px solid rgba(160,160,160,.25);background:linear-gradient(160deg,rgba(160,160,160,.16),rgba(127,127,127,.05))}
  .nx .nx-make>small{opacity:.6;text-align:center}.nx h3{margin:6px 4px 0;font-size:17px}
  .nx .nx-drop{display:grid;place-items:center;height:170px;border-radius:18px;border:1.5px dashed rgba(160,160,160,.5);cursor:pointer;overflow:hidden;text-align:center;transition:transform .15s}
  .nx .nx-drop:active{transform:scale(.98)}
  .nx .nx-drop span{display:flex;flex-direction:column;align-items:center;gap:4px;padding:0 12px;word-break:break-all}.nx .nx-drop span[hidden]{display:none}
  .nx .nx-drop i{font:300 34px/44px sans-serif;width:46px;height:46px;border-radius:50%;background:rgba(127,127,127,.25)}.nx .nx-drop small{opacity:.55}
  .nx .nx-drop img{width:100%;height:170px;object-fit:contain}
  .nx .nx-t:active,.nx .nx-b:active{transform:scale(.94)}.nx .nx-b:disabled{opacity:.5}
  .nx .nftg{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
  .nx .nftc{content-visibility:visible;padding:10px;border-radius:22px;background:linear-gradient(160deg,rgba(160,160,160,.2),rgba(127,127,127,.07) 40%,rgba(127,127,127,.13));min-width:0}
  .nx .nftc img{background:radial-gradient(circle,rgba(127,127,127,.28),transparent 70%);padding:8px;box-sizing:border-box;transition:transform .3s cubic-bezier(.3,1.6,.5,1)}
  .nx .nftc img:active{transform:scale(1.1) rotate(-3deg)}
  .nx .nftc b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nx .nftc small{opacity:.65;flex:1}
  .nx .nftg:not(:has(*)){display:block;text-align:center;opacity:.6;padding:40px 10px}
  .nx .nx-sk{display:block;height:220px;border-radius:20px;background:rgba(127,127,127,.15);animation:nxp 1s ease infinite alternate}@keyframes nxp{to{opacity:.35}}
  .nx .nx-lite{border:0;background:none;color:inherit;opacity:.5;font-size:12px;padding:8px}
  html[data-theme=tg]:not([BW]) .nx .nx-pill,html[data-theme=tg]:not([BW]) .nx .nx-b:not(.gh){background:linear-gradient(165deg,#5cc0ff,#1b86d6 55%,#2a9df0)!important;color:#fff!important}`;
  let lastPill = null, perm = { mod: false, dev: false };   // права помним, чтобы меню не мигало
  async function view(el, tab = 'market') {
    el.innerHTML = `${head('Рынок NFT')}<div class="nx" style="padding:0 16px 90px;display:flex;flex-direction:column;gap:12px">
      <div class="nx-tabs" id="nTabs"></div>
      ${tab === 'mine' ? `<div class="nx-make">
        <label class="nx-drop"><input type="file" id="nFile" accept="image/gif" hidden><span id="nHint"><i>+</i><b>Выбрать GIF</b><small>он и станет вашим NFT</small></span><img id="nPrev" alt="" hidden></label>
        <input class="inp" id="nTitle" maxlength="40" placeholder="Название"><button class="nx-b" id="nMake">Создать за 1000 кварков</button>
        <small>Сначала проверит модератор. Если отклонит, кварки вернутся.</small></div><h3>Моя коллекция</h3>` : ''}
      <div class="nftg" id="nGrid">${'<i class="nx-sk"></i>'.repeat(4)}</div><button class="nx-b gh" id="nMore" hidden>Показать ещё</button>
      <button class="nx-lite" id="nLite">Режим для слабых телефонов: ${document.documentElement.classList.contains('lite') ? 'вкл' : 'выкл'}</button></div>`;
    const q = s => el.querySelector(s), grid = q('#nGrid');
    let off = 0, playing = null;
    new MutationObserver(m => m.flatMap(r => [...r.addedNodes]).forEach((c, i) => c.animate?.(
      [{ opacity: 0, transform: 'translateY(24px) scale(.92)' }, { opacity: 1, transform: 'none' }],
      { duration: 420, delay: Math.min(i, 8) * 60, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' }))).observe(grid, { childList: true });
    const run = async fn => { try { await fn(); } catch (e) { toast(e.message, 1); } };
    const post = (path, body) => api('/nft/' + path, { method: 'POST', body });
    const tabs = (mod, dev) => {
      perm = { mod, dev };
      if (q('#nTabs').dataset.sig === `${mod}${dev}`) return;
      q('#nTabs').dataset.sig = `${mod}${dev}`;
      q('#nTabs').innerHTML = [['market', 'Рынок'], ['mine', 'Мои'], ...(mod ? [['mod', 'Модерация']] : []), ...(dev ? [['dev', 'Разработчик']] : [])]
        .map(([k, t]) => `<button class="nx-t ${k === tab ? 'on' : ''}" data-t="${k}">${t}</button>`).join('');
      q('#nTabs').querySelectorAll('[data-t]').forEach(b => b.onclick = () => view(el, b.dataset.t));
      const on = q('#nTabs .on'), pill = document.createElement('i');   // стеклянная «капля» переезжает между вкладками
      if (on) {
        pill.className = 'nx-pill'; q('#nTabs').prepend(pill);
        const place = (tries = 60) => {     // ждём, пока экран реально отрисуется
          if (!on.offsetWidth) { if (tries) requestAnimationFrame(() => place(tries - 1)); return; }
          const now = { transform: `translateX(${on.offsetLeft}px)`, width: on.offsetWidth + 'px' };
          Object.assign(pill.style, now);
          if (lastPill) pill.animate([lastPill, now], { duration: 380, easing: 'cubic-bezier(.3,1.4,.4,1)' });
          lastPill = now;
        };
        place();
      }
    };
    tabs(perm.mod, perm.dev);     // меню рисуем сразу, не дожидаясь сервера
    const still = () => { if (playing) { playing.src = playing.dataset.s; playing = null; } };
    const card = n => {
      const c = document.createElement('div'); c.className = 'nftc';
      const status = { wait: 'На модерации', ok: n.price ? n.price + ' кварков' : 'Не продаётся', no: 'Отклонён' }[n.status];
      c.innerHTML = `<img loading="lazy" decoding="async" alt="" src="${BASE + n.q}" data-s="${BASE + n.q}"><b>${esc(n.title)}</b><small>${status}</small>`;
      const img = c.querySelector('img');
      img.onclick = () => { const same = playing === img; still(); if (!same) { img.src = BASE + n.q + '&gif=1'; playing = img; } };
      const btn = (text, fn) => { const b = document.createElement('button'); b.className = 'nx-b'; b.textContent = text; b.onclick = () => run(async () => { b.disabled = true; try { if (await fn() !== false) view(el, tab); } finally { b.disabled = false; } }); c.appendChild(b); };
      if (tab === 'mod') { btn('Одобрить', () => post('moderate', { id: n.id, ok: true })); btn('Отклонить', () => post('moderate', { id: n.id, ok: false })); }
      else if (!n.mine) btn('Купить', async () => { if (!await confirmBox(`Купить «${n.title}» за ${n.price} кварков?`)) return false; await post('buy', { id: n.id, price: n.price }); });
      else if (n.status === 'ok') {
        if (n.price) btn('Снять с продажи', () => post('price', { id: n.id, price: 0 }));
        else { const i = document.createElement('input'); i.className = 'inp'; i.type = 'number'; i.min = 1; i.placeholder = 'Цена'; c.appendChild(i); btn('Продать', async () => { if (!(+i.value > 0)) return false; await post('price', { id: n.id, price: +i.value }); }); }
      }
      grid.appendChild(c);
    };
    const load = () => run(async () => {
      const d = await api(`/nft/list?tab=${tab}&offset=${off}`, { bg: true });
      tabs(d.mod, d.dev); if (!off) grid.textContent = ''; d.items.forEach(card); off += d.items.length;
      q('#nMore').hidden = d.items.length < 20;
      if (!off) grid.textContent = { market: 'Пока никто ничего не продаёт.', mine: 'У вас пока нет NFT. Выберите GIF выше.', mod: 'Очередь пуста.' }[tab];
    });
    q('#nMore').onclick = load;
    q('#nLite').onclick = () => { localStorage.setItem('bazar_lite', document.documentElement.classList.toggle('lite') ? '1' : '0'); view(el, tab); };
    if (tab === 'mine') q('#nFile').onchange = () => {
      const file = q('#nFile').files[0], pv = q('#nPrev');
      if (!file) return;
      q('#nHint b').textContent = file.name;
      pv.onload = () => { pv.hidden = false; q('#nHint').hidden = true; pv.animate([{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], 300); };
      pv.src = URL.createObjectURL(file);
    };
    if (tab === 'mine') q('#nMake').onclick = () => run(async () => {
      const file = q('#nFile').files[0], title = q('#nTitle').value.trim();
      if (!file || !title) return toast('Выберите GIF и впишите название', 1);
      if (!await confirmBox('Списать 1000 кварков и отправить на модерацию?')) return;
      const form = new FormData(); form.append('title', title); form.append('file', file);
      q('#nMake').disabled = true;
      try { await api('/nft/create', { method: 'POST', form }); toast('Отправлено на модерацию'); view(el, tab); } finally { q('#nMake').disabled = false; }
    });
    if (tab === 'dev') return devPanel(el, q, run, tabs);
    await load();
  }
  async function devPanel(el, q, run, tabs) {
    tabs(perm.mod, true);
    q('#nGrid').insertAdjacentHTML('beforebegin', `<select class="inp" id="dKind"><option value="gift">Подарки с номерами</option><option value="gif">GIF-NFT</option></select>
      <input class="inp" id="dQ" placeholder="Поиск: название, номер или ID владельца">
      <input class="inp" id="dTo" placeholder="Кому: @ник (для передачи и выдачи)" autocapitalize="off">
      <select class="inp" id="dSlug"></select><input class="inp" id="dNum" type="number" min="1" placeholder="Номер"><button class="nx-b" id="dIssue">Выдать номер</button>`);
    const grid = q('#nGrid'), more = q('#nMore');
    let off = 0, seq = 0;
    const who = async () => {
      const v = q('#dTo').value.trim();
      if (!v) throw new Error('Впишите, кому');
      const r = await api('/resolve?name=' + encodeURIComponent(v));
      if (r.kind !== 'user') throw new Error('Это не пользователь');
      return r.id;
    };
    const load = reset => run(async () => {
      if (reset) { off = 0; seq++; }
      const my = seq, kind = q('#dKind').value;
      const d = await api(`/devnft/list?kind=${kind}&q=${encodeURIComponent(q('#dQ').value)}&offset=${off}`, { bg: true });
      if (my !== seq) return;
      if (!off) grid.textContent = d.items.length ? '' : 'Ничего не найдено.';
      if (!q('#dSlug').options.length) q('#dSlug').innerHTML = d.slugs.map(s => `<option value="${esc(s.slug)}">${esc(s.title)}</option>`).join('');
      d.items.forEach(n => {
        const c = document.createElement('div'); c.className = 'nftc';
        c.innerHTML = `<img loading="lazy" alt="" src="${BASE + n.img}"><b>${esc(n.title)}</b><small>${esc(n.info)}<br>${esc(n.owner)}</small>`;
        const btn = (text, fn) => { const b = document.createElement('button'); b.className = 'nx-b gh'; b.textContent = text; b.onclick = () => run(async () => { b.disabled = true; try { if (await fn() !== false) { toast('Готово'); load(true); } } finally { b.disabled = false; } }); c.appendChild(b); };
        const act = body => api('/devnft/act', { method: 'POST', body: { kind, id: n.id, ...body } });
        btn('Передать', async () => { const to = await who(); if (!await confirmBox(`Передать «${n.title}» пользователю ${q('#dTo').value}?`)) return false; await act({ act: 'give', to }); });
        if (kind === 'gif') {
          const i = document.createElement('input'); i.className = 'inp'; i.type = 'number'; i.min = 1; i.placeholder = 'Цена'; c.appendChild(i);
          btn('На рынок', async () => { if (!(+i.value > 0)) { toast('Впишите цену', 1); return false; } if (!await confirmBox(`Забрать у владельца и выставить за ${+i.value}?`)) return false; await act({ act: 'market', price: +i.value }); });
        }
        btn(kind === 'gift' ? 'Удалить и вернуть номер' : 'Удалить навсегда', async () => { if (!await confirmBox(`Удалить «${n.title}» (${n.info}) у ${n.owner}? Отменить нельзя.`)) return false; await act({ act: 'delete' }); });
        grid.appendChild(c);
      });
      off += d.items.length; more.hidden = d.items.length < 20;
    });
    const gift = () => ['#dSlug', '#dNum', '#dIssue'].forEach(s => q(s).hidden = q('#dKind').value !== 'gift');
    q('#dKind').onchange = () => { gift(); load(true); };
    q('#dQ').onchange = () => load(true);
    more.onclick = () => load();
    q('#dIssue').onclick = () => run(async () => {
      await api('/devnft/issue', { method: 'POST', body: { slug: q('#dSlug').value, serial: +q('#dNum').value, to: await who() } });
      toast('Выдано'); load(true);
    });
    await load(true);
  }
  return { view };
})();

/* новогодняя рулетка */
(() => {
  let box = null, timer = 0;
  const img = s => `${BASE}/forum/api/gifts/img/${s}`;
  async function check(test) {
    if (box || !S.token) return;
    let d;
    try { d = await api('/ny/state' + (test ? '?test=1' : ''), { bg: true }); } catch { return; }
    if (box) return;
    if (!d.claimed && (d.open || d.prize)) return show(d, test);
    clearTimeout(timer);
    // небольшой разброс, чтобы все не пришли на сервер в одну секунду
    if (d.wait > 0 && d.wait < 3600) timer = setTimeout(check, d.wait * 1000 + 500 + Math.random() * 3000);
  }
  function show(d, test) {
    const q = test ? '?test=1' : '', n = d.items.length, step = 360 / n, R = '#c8102e', G = '#0f7a3d';
    const garland = Array.from({ length: 11 }, (_, i) => {
      const x = 12 + i * 37.6, y = 14 + Math.sin((i % 5 + .5) / 5 * Math.PI) * 20;
      return `<path d="M${x - 3} ${y - 2}h6v6h-6z" fill="#888"/><ellipse class="bl" style="animation-delay:-${i % 3 * .5}s" cx="${x}" cy="${y + 12}" rx="6" ry="9" fill="${i % 2 ? G : R}"/>`;
    }).join('');
    const holly = `<svg viewBox="0 0 80 60"><g fill="${G}"><path d="M38 32C30 12 14 14 2 6c2 14-2 18 8 24 0 8 12 12 28 2z"/><path d="M42 32C50 12 66 14 78 6c-2 14 2 18-8 24 0 8-12 12-28 2z"/></g><g fill="${R}"><circle cx="34" cy="36" r="7"/><circle cx="47" cy="37" r="7"/><circle cx="41" cy="47" r="7"/></g></svg>`;
    box = document.createElement('div'); box.id = 'nyr';
    box.innerHTML = `<style>
      #nyr{position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:64px 20px calc(14px + env(safe-area-inset-bottom,0px));overflow:hidden;background:#0b0b0b;color:#fff;text-align:center}
      #nyr .gl{position:absolute;top:env(safe-area-inset-top,0px);left:0;width:100%;max-width:520px}
      #nyr .bl{animation:nyb 1.5s steps(1) infinite}@keyframes nyb{50%{opacity:.4}}
      #nyr h2{margin:0;font:italic 400 34px Georgia,serif}
      #nyr #nyt{position:relative;z-index:1;color:#aaa;font-size:15px;min-height:22px}#nyt b{color:#fff}
      #nyr .st{position:relative;width:min(72vw,300px,35vh);aspect-ratio:1;perspective:900px}
      #nyr .tl{position:absolute;inset:0;transform:rotateX(22deg);transform-style:preserve-3d}
      #nyr .rim{position:absolute;inset:0;border-radius:50%;padding:12px;background:linear-gradient(#fff,#bbb);box-shadow:0 4px 0 #999,0 9px 0 #777,0 14px 0 #555,0 19px 0 #333,0 40px 40px #000}
      #nyr .wh{position:relative;width:100%;height:100%;border-radius:50%;background:repeating-conic-gradient(from -${step / 2}deg,#fafafa 0 ${step}deg,#161616 0 ${step * 2}deg)}
      #nyr .sg{position:absolute;inset:0}#nyr .sg img{position:absolute;top:7%;left:39%;width:22%}
      #nyr .dm{position:absolute;inset:12px;border-radius:50%;pointer-events:none;background:radial-gradient(circle at 38% 28%,#fff6,#fff0 45%,#0007);box-shadow:inset 0 0 14px #000a}
      #nyr .hub{position:absolute;inset:37%;border-radius:50%;display:grid;place-items:center;transform:translateZ(22px);font:700 17px Georgia,serif;color:#111;background:radial-gradient(circle at 35% 30%,#fff,#bdbdbd);box-shadow:0 8px 14px #000b,0 0 0 3px ${R}}
      #nyr .pt{position:absolute;top:-6px;left:50%;margin-left:-16px;width:32px;filter:drop-shadow(0 4px 3px #000a)}
      #nyr .ho{position:absolute;bottom:-30px;width:84px}
      #nyr .pz{position:absolute;left:20%;top:12%;width:60%;opacity:0;pointer-events:none;filter:drop-shadow(0 16px 14px #000c)}
      #nyr .nym{position:absolute;top:calc(64px + env(safe-area-inset-top,0px));left:14px;width:40px;padding:9px 0;background:#222;color:#fff;box-shadow:none}#nyr .nym svg{display:block;margin:auto}#nyr .nym .no,#nyr .nym.off .on{display:none}#nyr .nym.off .no{display:inline}
      #nyr .ry{position:absolute;inset:-12%;border-radius:50%;opacity:0;pointer-events:none;background:repeating-conic-gradient(#fff5 0 9deg,#fff0 0 24deg);-webkit-mask-image:radial-gradient(#000 25%,#0000 70%);mask-image:radial-gradient(#000 25%,#0000 70%)}
      #nyr .cf{position:absolute;pointer-events:none;z-index:3}
      #nyr button{border:0;border-radius:14px;padding:15px 0;width:min(78vw,300px);font-size:17px;font-weight:700;background:#fff;color:#000;box-shadow:0 5px 0 ${G}}
      #nyr button:active{transform:translateY(4px);box-shadow:0 1px 0 ${G}}#nyr button:disabled{opacity:.4}
      #nyr .nyx{position:absolute;top:calc(64px + env(safe-area-inset-top,0px));right:14px;width:40px;padding:9px 0;background:#222;color:#fff;box-shadow:none}
      #nyr .clip{flex:1;min-height:0;max-height:300px;width:min(88vw,340px);padding:3px;border-radius:22px;background:linear-gradient(135deg,${R},#fff 50%,${G});box-shadow:0 0 28px #c8102e66,0 0 46px #0f7a3d55}
      #nyr .clip video{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 25%;border-radius:19px;background:#000}
    </style>
    <svg class="gl" viewBox="0 0 400 60"><path d="M0 8Q94 56 188 12T400 10" fill="none" stroke="#777" stroke-width="2"/>${garland}</svg>
    <button class="nyx">✕</button><button class="nym" aria-label="Звук"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path class="on" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/><path class="no" d="m16 9 6 6m0-6-6 6"/></svg></button><h2>С Новым годом</h2>
    <div class="st"><div class="tl">
      <div class="rim"><div class="wh">${d.items.map((it, i) => `<div class="sg" style="transform:rotate(${i * step}deg)"><img src="${img(it.slug)}" alt=""></div>`).join('')}</div></div>
      <div class="dm"></div><div class="hub">2027</div></div>
      <svg class="pt" viewBox="0 0 32 40"><path d="M16 40L2 12a15 15 0 1 1 28 0z" fill="${R}"/><circle cx="16" cy="13" r="5" fill="#fff"/></svg>
      <div class="ho" style="left:-22px;transform:rotate(30deg)">${holly}</div><div class="ho" style="right:-22px;transform:rotate(-30deg)">${holly}</div>
      <div class="ry"></div><img class="pz" alt="">
    </div><div id="nyt">Один подарок на каждого</div><button id="nyb">Крутить</button>
    <div class="clip"><video src="${BASE}/forum/api/ny/video" playsinline loop preload="auto"></video></div>`;
    document.body.appendChild(box);
    const $$ = s => box.querySelector(s), btn = $$('#nyb'), text = $$('#nyt');
    /* музыка — из ролика внизу; щелчки колеса генерируются на месте */
    let ac, out, muted = false;
    try { muted = localStorage.getItem('ny_mute') === '1'; } catch {}
    const tone = (f, at, dur, vol, type = 'sine') => {
      if (!ac) return;
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + dur);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dur);
    };
    const bell = (m, at, vol) => {      // тембр челесты: основной тон и тихий короткий обертон
      const f = 440 * 2 ** ((m - 69) / 12);
      tone(f, at, 1.3, vol); tone(f * 3, at, .25, vol * .18);
    };
    const clip = $$('.clip video');
    // сразу со звуком; если браузер не разрешил — без звука до первого касания
    const play = () => { clip.muted = muted; clip.play().catch(() => { clip.muted = true; clip.play().catch(() => {}); }); };
    play();
    const unlock = () => {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!ac && A) { ac = new A(); out = ac.createGain(); out.gain.value = muted ? 0 : 1; out.connect(ac.destination);
        const echo = ac.createDelay(), back = ac.createGain();   // лёгкое эхо «зала»
        echo.delayTime.value = .23; back.gain.value = .28; out.connect(echo); echo.connect(back); back.connect(echo); back.connect(ac.destination); ac.wet = back; }
      if (ac) ac.resume();
      play();
    };
    box.addEventListener('pointerdown', unlock);
    $$('.nym').classList.toggle('off', muted);
    $$('.nym').onclick = () => {
      muted = !muted; $$('.nym').classList.toggle('off', muted); clip.muted = muted;
      if (ac) { out.gain.value = muted ? 0 : 1; ac.wet.gain.value = muted ? 0 : .28; }
      try { localStorage.setItem('ny_mute', muted ? '1' : '0'); } catch {}
    };
    const close = () => { clip.pause(); if (ac) ac.close(); box.remove(); box = null; };
    const wheel = $$('.wh'), idle = wheel.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 40000, iterations: Infinity });
    box.animate([{ opacity: 0 }, { opacity: 1 }], 500);
    $$('.st').animate([{ transform: 'translateY(-90px) scale(.5)', opacity: 0 }, { transform: 'translateY(8px) scale(1.04)', opacity: 1, offset: .75 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: 'ease-out' });
    const confetti = () => {
      const W = box.clientWidth, H = box.clientHeight, w = $$('.st').getBoundingClientRect();
      for (let k = 0; k < 130; k++) {
        const c = document.createElement('i'), dx = (Math.random() - .5) * W * 1.1, up = 60 + Math.random() * 260, turn = Math.random() * 1400 - 700;
        c.className = 'cf';
        c.style.cssText = `left:${w.left + w.width / 2}px;top:${w.top + w.height / 2}px;width:${5 + Math.random() * 6}px;height:${8 + Math.random() * 8}px;background:${['#fff', '#c8102e', '#0f7a3d'][k % 3]}`;
        box.appendChild(c);
        c.animate([{ transform: 'none', easing: 'cubic-bezier(.1,.8,.3,1)' },
          { transform: `translate(${dx * .8}px,${-up}px) rotate(${turn}deg)`, offset: .3, easing: 'cubic-bezier(.5,0,.9,.6)' },
          { transform: `translate(${dx}px,${H}px) rotate(${turn * 2}deg) rotateX(${turn}deg)` }],
          { duration: 2200 + Math.random() * 1800, fill: 'forwards' }).onfinish = () => c.remove();
      }
    };
    $$('.nyx').onclick = close;
    const post = p => api(p + q, { method: 'POST', body: {} });
    let won = false;
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        if (won) {
          if (!test) await post('/ny/claim');
          close(); if (test) return check(true);
          return toast('Подарок ваш! Он в профиле');
        }
        const { slug } = await post('/ny/spin');
        const i = d.items.findIndex(x => x.slug === slug);
        const end = 360 * 6 - i * step + (Math.random() - .5) * step * .6;
        text.textContent = 'Крутим…';
        // Web Animations: работает и в лёгком режиме, где CSS-анимации выключены
        const from = (idle.currentTime % 40000) / 40000 * 360, turn = v => ({ transform: `rotate(${v}deg)` });
        idle.cancel();
        const spin = wheel.animate([{ ...turn(from), easing: 'ease-out' }, { ...turn(from - 28), offset: .08, easing: 'cubic-bezier(.15,.6,.2,1)' },
          { ...turn(end + 6), offset: .94, easing: 'ease-in-out' }, turn(end)], { duration: 6500, fill: 'forwards' });
        let last = -1;
        const tick = () => {   // щелчок и отскок указателя на каждой границе сектора
          if (!box || spin.playState === 'finished') return;
          const m = new DOMMatrix(getComputedStyle(wheel).transform);
          const k = Math.floor((Math.atan2(m.b, m.a) * 180 / Math.PI + 360 + step / 2) % 360 / step);
          if (k !== last) { last = k; tone(820, 0, .045, .07, 'triangle'); $$('.pt').animate([{ transform: 'rotate(-22deg)' }, { transform: 'none' }], 160); }
          requestAnimationFrame(tick);
        };
        tick();
        await spin.finished;
        if (!box) return;
        [76, 79, 83, 88].forEach((m, k) => bell(m, k * .09, .14));
        confetti();
        box.animate([{ background: '#555' }, { background: '#0b0b0b' }], 600);
        $$('.ry').animate([{ opacity: 0, transform: 'rotate(0deg)' }, { opacity: 1, offset: .05 }, { opacity: 1, transform: 'rotate(360deg)' }], { duration: 14000, fill: 'forwards' });
        const pz = $$('.pz'); pz.src = img(slug);
        pz.animate([{ opacity: 0, transform: 'scale(.2) rotate(-25deg)' }, { opacity: 1, transform: 'scale(1.25) rotate(8deg)', offset: .65 }, { opacity: 1, transform: 'none' }], { duration: 800, fill: 'forwards' })
          .finished.then(() => pz.animate([{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'translateY(-10px)' }], { duration: 900, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
        text.innerHTML = `Вам выпал: <b>${esc((d.items[i] || {}).title || slug)}</b>`;
        won = true; btn.disabled = false; btn.textContent = test ? 'Крутить ещё' : 'Забрать подарок';
      } catch (e) { toast(e.message || 'Ошибка, попробуйте ещё раз', 1); btn.disabled = false; }
    };
  }
  const near = () => { const m = new Date(Date.now() + 3 * 3600e3), k = m.getUTCMonth() * 100 + m.getUTCDate(); return k === 1131 || k === 1; };
  const tick = () => { if (location.hash === '#/ny-test') check(true); else if (near()) check(); };
  // предпросмотр для разработчика: права проверяет сервер (?test=1), подарок не выдаётся
  document.addEventListener('click', e => { if (e.target.closest('[data-ny-preview]')) check(true); });
  setTimeout(tick, 3000); setInterval(tick, 60000);
  addEventListener('hashchange', tick);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
})();

/* светлые темы: то же самое подсказываем браузеру через meta (Яндекс, Samsung и др.) */
(() => {
  const h = document.documentElement;
  let meta = document.querySelector('meta[name="color-scheme"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'color-scheme'; document.head.appendChild(meta); }
  const sync = () => {
    const t = h.dataset.theme, light = t === 'light' || t === 'xp' || (t === 'ios' && h.dataset.ios === 'light');
    meta.content = light ? 'only light' : 'dark';
  };
  new MutationObserver(sync).observe(h, { attributes: true, attributeFilter: ['data-theme', 'data-ios'] });
  sync();
})();
