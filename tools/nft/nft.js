const NFTM = (() => {
  const lite = localStorage.getItem('bazar_lite') ?? ((navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4 ? '1' : '0');
  document.documentElement.classList.toggle('lite', lite === '1');
  const st = document.createElement('style');
  st.textContent = `html.lite *,html.lite *::before,html.lite *::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition:none!important;box-shadow:none!important}html.lite #nyFx{display:none}
  .crow{content-visibility:auto;contain-intrinsic-size:auto 64px}.nftg{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px}.nftc{content-visibility:auto;contain-intrinsic-size:auto 230px;display:flex;flex-direction:column;gap:6px}.nftc img{width:100%;aspect-ratio:1;object-fit:contain;border-radius:14px}`;
  document.head.appendChild(st);
  async function view(el, tab = 'market') {
    el.innerHTML = `${head('Рынок NFT')}<div style="padding:0 16px 90px;display:flex;flex-direction:column;gap:12px">
      <div class="pr-pick" style="padding:0" id="nTabs"></div>
      ${tab === 'mine' ? `<input class="inp" id="nTitle" maxlength="40" placeholder="Название"><input type="file" id="nFile" accept="image/gif"><button class="btn" id="nMake">Создать за 1000 кварков</button><small>Сначала проверит модератор. Если отклонит, кварки вернутся.</small>` : ''}
      <div class="nftg" id="nGrid"></div><button class="btn ghost" id="nMore" hidden>Показать ещё</button>
      <button class="btn sm ghost" id="nLite">Режим для слабых телефонов: ${document.documentElement.classList.contains('lite') ? 'вкл' : 'выкл'}</button></div>`;
    const q = s => el.querySelector(s), grid = q('#nGrid');
    let off = 0, playing = null;
    const run = async fn => { try { await fn(); } catch (e) { toast(e.message, 1); } };
    const post = (path, body) => api('/nft/' + path, { method: 'POST', body });
    const tabs = (mod, dev) => {
      q('#nTabs').innerHTML = [['market', 'Рынок'], ['mine', 'Мои'], ...(mod ? [['mod', 'Модерация']] : []), ...(dev ? [['dev', 'Разработчик']] : [])]
        .map(([k, t]) => `<button class="btn sm ${k === tab ? '' : 'ghost'}" data-t="${k}">${t}</button>`).join('');
      q('#nTabs').querySelectorAll('[data-t]').forEach(b => b.onclick = () => view(el, b.dataset.t));
    };
    const still = () => { if (playing) { playing.src = playing.dataset.s; playing = null; } };
    const card = n => {
      const c = document.createElement('div'); c.className = 'nftc';
      const status = { wait: 'На модерации', ok: n.price ? n.price + ' кварков' : 'Не продаётся', no: 'Отклонён' }[n.status];
      c.innerHTML = `<img loading="lazy" decoding="async" alt="" src="${BASE + n.q}" data-s="${BASE + n.q}"><b>${esc(n.title)}</b><small>${status}</small>`;
      const img = c.querySelector('img');
      img.onclick = () => { const same = playing === img; still(); if (!same) { img.src = BASE + n.q + '&gif=1'; playing = img; } };
      const btn = (text, fn) => { const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = text; b.onclick = () => run(async () => { b.disabled = true; try { if (await fn() !== false) view(el, tab); } finally { b.disabled = false; } }); c.appendChild(b); };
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
      tabs(d.mod, d.dev); d.items.forEach(card); off += d.items.length;
      q('#nMore').hidden = d.items.length < 20;
      if (!off) grid.textContent = { market: 'Пока никто ничего не продаёт.', mine: 'У вас пока нет NFT. Выберите GIF выше.', mod: 'Очередь пуста.' }[tab];
    });
    q('#nMore').onclick = load;
    q('#nLite').onclick = () => { localStorage.setItem('bazar_lite', document.documentElement.classList.toggle('lite') ? '1' : '0'); view(el, tab); };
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
    tabs(false, true);
    q('#nGrid').insertAdjacentHTML('beforebegin', `<select class="inp" id="dKind"><option value="gift">Подарки с номерами</option><option value="gif">GIF-NFT</option></select>
      <input class="inp" id="dQ" placeholder="Поиск: название, номер или ID владельца">
      <input class="inp" id="dTo" placeholder="Кому: @ник (для передачи и выдачи)" autocapitalize="off">
      <select class="inp" id="dSlug"></select><input class="inp" id="dNum" type="number" min="1" placeholder="Номер"><button class="btn" id="dIssue">Выдать номер</button>`);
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
        const btn = (text, fn) => { const b = document.createElement('button'); b.className = 'btn sm ghost'; b.textContent = text; b.onclick = () => run(async () => { b.disabled = true; try { if (await fn() !== false) { toast('Готово'); load(true); } } finally { b.disabled = false; } }); c.appendChild(b); };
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
