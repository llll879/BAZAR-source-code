const BZBridge = (() => {
  // только белый список: кварки, подарки, Premium, NFT, вход и админка сюда не входят
  const ALLOW = {
    feed: { GET: '/me /user /feed /post /search /notifs /stories /music/search /music/get /gifs/mine /gifs/search', POST: '/post /post/edit /post/delete /like /bookmark /comment /comment/edit /comment/delete /follow /me/update /notifs/read' },
    chats: { GET: '/chats /messages /groups/info /groups/messages /groups/members /groups/find', POST: '/messages /messages/react /groups/send /groups/msg/react /groups/join /groups/leave /typing /chats/pref' }
  };
  const perms = code => ((code.match(/@permissions[ \t]+(.+)/) || [])[1] || '').split(/[,\s]+/).filter(x => Object.hasOwn(ALLOW, x));
  const warn = p => { const s = perms(p.code); return s.length ? `<b>Плагин получит доступ: ${s.map(x => x === 'chats' ? 'читать ваши переписки и писать от вашего имени' : 'читать ленту и действовать в профиле').join('; ')}. Он может передать прочитанное посторонним.</b>` : ''; };
  let hits = [];
  async function call(p, m, frame) {
    let value;
    try {
      const { m: method, p: path, b } = m.data || {};
      const match = /^(\/[a-z_\/]+)(\?[\w=&%.\-]*)?$/.exec(String(path));
      if (!match || !['GET', 'POST'].includes(method) || !perms(p.code).filter(s => !(p.deny || []).includes(s)).some(s => ALLOW[s][method].split(' ').includes(match[1]))) throw new Error('Плагину это запрещено');
      hits = hits.filter(t => Date.now() - t < 10000);
      if (hits.push(Date.now()) > 30) throw new Error('Слишком много запросов');
      if (method === 'POST' && /delete|leave|me\/update/.test(match[1]) && !await confirmBox(`Плагин «${p.name}» хочет выполнить ${match[1]}. Разрешить?`)) throw new Error('Отклонено');
      value = { ok: true, data: await api(path, method === 'POST' ? { method, body: b || {} } : {}) };
    } catch (e) { value = { ok: false, error: e.message }; }
    if (frame.isConnected) frame.contentWindow.postMessage({ id: m.id, value }, '*');
  }
  const load = async url => (await api('/plugins/fetch', { method: 'POST', body: { url } })).code;
  const icon = p => {
    const m = p.code.match(/@icon[ \t]+(data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+\/=]+)/);
    return m ? `<img src="${m[1]}" alt="" width="48" height="48" style="border-radius:12px;object-fit:cover;align-self:flex-start">` : '';
  };
  const shrink = async file => {
    const img = await createImageBitmap(file), c = document.createElement('canvas'), side = Math.min(img.width, img.height);
    c.width = c.height = 96;
    c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 96, 96);
    return c.toDataURL('image/webp', 0.8);
  };
  // то же, что сборка из репозитория, но из файлов с устройства: шапка не обязательна
  const fromFiles = async list => {
    if (list.length === 1 && /\.zip$/i.test(list[0].name)) { const form = new FormData(); form.append('file', list[0]); return api('/plugins/repo', { method: 'POST', form }); }
    if (list.length > 20 || list.reduce((n, f) => n + f.size, 0) > 150000) throw new Error('Не больше 20 файлов и 150 КБ');
    const js = [], css = [];
    for (const f of [...list].sort((a, b) => a.name.localeCompare(b.name))) {
      if (!/\.(js|css|txt)$/i.test(f.name)) throw new Error('Нужны файлы .js или .css: ' + f.name);
      (/\.css$/i.test(f.name) ? css : js).push(await f.text());
    }
    if (css.length) js.unshift(`bazar.theme(${JSON.stringify(css.join('\n'))});`);
    const code = js.join('\n;\n'), meta = {};
    for (const [, k, v] of code.matchAll(/\/\/\s*@(id|name|version|author|description|permissions)[ \t]+(.+)/g)) meta[k] ??= v.trim();
    return { code, meta: { name: list[0].name.replace(/\.\w+$/, ''), version: '1.0', author: 'я', ...meta }, icon: (code.match(/@icon[ \t]+(data:\S+)/) || [])[1] };
  };
  const idOf = name => 'file-' + [...name].reduce((h, c) => (h * 33 ^ c.codePointAt(0)) >>> 0, 5381).toString(36);
  function repoForm(box, offer) {
    box.style.cssText = 'display:flex;flex-direction:column;gap:10px';
    box.innerHTML = `<div class="sec">Собрать плагин</div>
      <input class="inp" type="url" placeholder="https://github.com/имя/репозиторий">
      <input class="inp" maxlength="60" placeholder="Название (необязательно)">
      <label class="btn ghost"><span>Или выбрать файлы с кодом</span><input type="file" accept=".js,.css,.txt,.zip" multiple hidden></label>
      <label class="btn ghost">Выбрать картинку<input type="file" accept="image/*" hidden></label>
      <button class="btn" type="button">Собрать плагин</button>`;
    const [url, name, src, file] = box.querySelectorAll('input'), button = box.querySelector('button');
    file.onchange = () => { file.parentNode.firstChild.textContent = file.files[0] ? 'Картинка выбрана' : 'Выбрать картинку'; };
    src.onchange = () => { src.parentNode.firstChild.textContent = src.files.length ? 'Выбрано файлов: ' + src.files.length : 'Или выбрать файлы с кодом'; };
    button.onclick = async () => {
      button.disabled = true;
      try {
        const d = src.files.length ? await fromFiles([...src.files]) : await api('/plugins/repo', { method: 'POST', body: { url: url.value.trim() } });
        const meta = { ...d.meta, name: name.value.replace(/\s+/g, ' ').trim() || d.meta.name };
        meta.id ??= idOf(meta.name);
        meta.icon = file.files[0] ? await shrink(file.files[0]) : d.icon;
        const head = Object.entries(meta).filter(([, v]) => v).map(([k, v]) => `// @${k} ${v}`).join('\n');
        offer(`// ==BazarPlugin==\n${head}\n// ==/BazarPlugin==\n${d.code}`);
      } catch (e) { toast(e.message, 1); }
      button.disabled = false;
    };
  }
  return { call, warn, load, icon, repoForm };
})();
