const BZStore = (() => {
  const META = 'bazar_plugins_sync', pending = {}, buttons = {};
  const access = code => ((code.match(/@permissions[ \t]+(.+)/) || [])[1] || '').split(/[,\s]+/).filter(x => x === 'feed' || x === 'chats');
  const meta = () => { try { return JSON.parse(localStorage.getItem(META)) || {}; } catch (e) { return {}; } };
  const remember = m => { try { localStorage.setItem(META, JSON.stringify(m)); } catch (e) {} };

  // выполняется у плагина: в рамке (браузер) или в Worker (приложение)
  function sdk() {
    const worker = typeof document === 'undefined';
    const up = (bzp, data, id) => worker ? postMessage({ bzp, data, id }) : parent.postMessage({ bzp, data, id }, '*');
    let n = 0; const wait = {}, clicks = [];
    addEventListener('message', e => {
      if (!worker && e.source !== parent) return;
      const d = e.data || {};
      if (d.click !== undefined) { if (clicks[d.click]) clicks[d.click](d.chat); }
      else if (wait[d.id]) { wait[d.id](d.value); delete wait[d.id]; }
    });
    const ask = (type, data) => new Promise(ok => { wait[++n] = ok; up(type, data, n); });
    globalThis.bazar = {
      toast: t => up('toast', String(t)), theme: css => up('theme', String(css)), api: (m, p, b) => ask('api', { m, p, b }),
      chatButton: (label, fn) => up('button', { i: clicks.push(fn) - 1, label: String(label) }),
      storage: { get: k => ask('get', { k: String(k) }), set: (k, v) => ask('set', { k: String(k), v }) }
    };
  }
  // В APK мост Java виден в любой рамке, но не в Worker: поэтому код плагина идёт только в Worker
  function workerDoc(code) {
    const src = JSON.stringify('(' + sdk + ')();\n' + code).replace(/</g, '\\u003c');
    return `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:">
<script>const w=new Worker(URL.createObjectURL(new Blob([${src}],{type:'text/javascript'})));w.onmessage=e=>parent.postMessage(e.data,'*');onmessage=e=>{if(e.source===parent)w.postMessage(e.data)}<\/script>`;
  }

  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;right:10px;bottom:84px;z-index:40;display:none;flex-direction:column;gap:6px;align-items:flex-end';
  const show = () => { if (!bar.isConnected) document.body.append(bar); bar.style.display = location.hash.startsWith('#/c/') ? 'flex' : 'none'; };
  addEventListener('hashchange', show);
  function button(p, d, frame) {
    const list = buttons[p.id] ||= [];
    if (list.length >= 3) return;
    const b = document.createElement('button');
    b.className = 'btn sm';
    b.textContent = String(d.label).slice(0, 30) + ' · ' + p.name.slice(0, 20);
    b.onclick = () => {
      const chats = access(p.code).includes('chats') && !(p.deny || []).includes('chats');
      frame.contentWindow.postMessage({ click: d.i, chat: chats ? location.hash.slice(4) : null }, '*');
    };
    list.push(b); bar.append(b); show();
  }
  const unbutton = id => { (buttons[id] || []).forEach(b => b.remove()); delete buttons[id]; };

  const permButtons = (p, i) => access(p.code).map(x => `<button class="btn sm ghost" data-a="perm:${x}" data-i="${i}">${x === 'chats' ? 'Переписки' : 'Лента'}: ${(p.deny || []).includes(x) ? 'запрещено' : 'разрешено'}</button>`).join('');
  const flip = (p, x) => { const d = p.deny || []; p.deny = d.includes(x) ? d.filter(y => y !== x) : [...d, x]; };
  const stamp = (found, list) => {
    const old = list.find(p => p.id === found.id);
    if (old && old.deny) found.deny = old.deny;
    if (pending[found.id]) found.store = pending[found.id];
    delete pending[found.id];
  };

  let timer;
  function changed(list) {
    clearTimeout(timer);
    remember({ ...meta(), dirty: true });
    timer = setTimeout(async () => {
      try { const r = await api('/plugins/sync', { method: 'POST', body: { list } }); remember({ uid: r.uid, ts: r.ts }); } catch (e) {}
    }, 800);
  }
  async function boot({ get, put }) {
    try {
      const r = await api('/plugins/sync'), m = meta();
      if (r.ts && (m.uid !== r.uid || (r.ts > m.ts && !m.dirty))) { put(r.list); remember({ uid: r.uid, ts: r.ts }); }
      else if (get().length && (!m.uid || (m.uid === r.uid && m.dirty))) changed(get());
      // автообновление: само только без доступа к данным, остальное подтверждает человек
      const { items } = await api('/plugins/store'), list = get(), manual = [];
      let updated = 0;
      for (const p of list) {
        const s = items.find(x => x.id === p.id);
        if (!p.store || !s || s.rev <= p.store) continue;
        const { code, rev } = await api('/plugins/store?id=' + encodeURIComponent(p.id));
        if (access(code).length) { manual.push(p.name); continue; }
        Object.assign(p, { code, store: rev, version: (code.match(/@version[ \t]+(.+)/) || [])[1] || p.version });
        updated++;
      }
      if (updated) { put(list); changed(list); }
      if (manual.length) toast('Есть обновления в магазине: ' + manual.join(', '));
    } catch (e) {}
  }

  async function view(el, offer, installed, body) {
    try {
      const d = await api('/plugins/store', body ? { method: 'POST', body } : {});
      el.innerHTML = `<div class="sec">Магазин плагинов</div>${d.items.map((x, i) => `<div><b>${esc(x.name)}</b><br><small>${esc(x.about)}</small></div>
        <button class="btn sm" data-get="${i}">Установить</button>${x.mine ? ` <button class="btn sm ghost" data-del="${i}">Убрать из магазина</button>` : ''}`).join('') || '<small>Пока пусто</small>'}
        ${installed.map((p, i) => `<button class="btn ghost" data-pub="${i}">Опубликовать «${esc(p.name)}»</button>`).join('')}`;
      el.querySelectorAll('[data-get]').forEach(b => b.onclick = async () => {
        const x = d.items[b.dataset.get];
        try { const r = await api('/plugins/store?id=' + encodeURIComponent(x.id)); pending[x.id] = r.rev; offer(r.code); } catch (e) { toast(e.message, 1); }
      });
      el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => view(el, offer, installed, { delete: d.items[b.dataset.del].id }));
      el.querySelectorAll('[data-pub]').forEach(b => b.onclick = async () => {
        if (await confirmBox('Опубликовать? Код увидят все.')) view(el, offer, installed, { code: installed[b.dataset.pub].code });
      });
    } catch (e) { toast(e.message, 1); }
  }
  return { sdk, workerDoc, button, unbutton, permButtons, flip, stamp, changed, boot, view };
})();
