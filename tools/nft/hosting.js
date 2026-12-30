const HOSTM = (() => {
  const PICK = '<input type="file" accept=".py,.js,.zip"><input class="inp" data-repo placeholder="или ссылка https://github.com/имя/репозиторий">';
  const source = box => ({ file: box.querySelector('[type=file]').files[0], repo: box.querySelector('[data-repo]').value.trim() });
  async function deploy(id, src) {
    const form = new FormData(); form.append('bot_id', id);
    if (src.repo) form.append('repo', src.repo); else form.append('file', src.file);
    await api('/hosting/upload', { method: 'POST', form });
  }
  // команды для своего сервера; ссылку подставляем, только если в ней нет опасных для терминала символов
  function commands(base, b, repo) {
    const safe = /^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$/.test(repo);
    const get = safe ? `git clone ${repo} bot-${b.id}` : `unzip bot.zip -d bot-${b.id}`;
    const run = b.main.endsWith('.js') ? `[ -f package.json ] && npm install\nnohup node ${b.main} > bot.log 2>&1 &`
      : `python3 -m venv .venv && . .venv/bin/activate\n[ -f requirements.txt ] && pip install -r requirements.txt\nnohup python ${b.main} > bot.log 2>&1 &`;
    return `${get}\ncd bot-${b.id}\nexport BOT_TOKEN='${b.token}'\nexport BOT_API='${base}/forum/botapi/${b.token}'\n${run}\ntail -f bot.log`;
  }
  async function view(el) {
    el.innerHTML = `${head('Хостинг ботов')}<div style="padding:0 16px 90px;display:flex;flex-direction:column;gap:10px"><small>Хостинг BAZAR: 1000 кварков за 30 дней. Загрузите файл, .zip или дайте ссылку на открытый репозиторий GitHub (в корне main.py, bot.py, main.js, bot.js или index.js). Либо запустите бота на своём сервере бесплатно. Токен в переменной BOT_TOKEN, адрес API в BOT_API.</small><div id="hList"></div></div>`;
    const list = el.querySelector('#hList');
    try {
      const d = await api('/hosting', { bg: true });
      list.textContent = d.on ? '' : 'Хостинг BAZAR пока не включён, но бота можно запустить на своём сервере.';
      const add = document.createElement('div');
      add.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-bottom:24px';
      add.innerHTML = `<div class="sec">Новый бот</div><input class="inp" data-title placeholder="Название"><input class="inp" data-user placeholder="Юзернейм, в конце bot">${d.on ? PICK : ''}<button class="btn">Создать бота</button>`;
      const go = add.querySelector('button');
      go.onclick = async () => {
        const title = add.querySelector('[data-title]').value.trim(), user = add.querySelector('[data-user]').value.trim().replace(/^@/, '');
        const src = d.on ? source(add) : {};
        if (!title || !user) return toast('Заполните название и юзернейм', 1);
        go.disabled = true;
        try {
          const code = src.file || src.repo;
          if (code && !await confirmBox('Создать бота и списать 1000 кварков за 30 дней хостинга?')) { go.disabled = false; return; }
          const r = await api('/bots', { method: 'POST', body: { title, username: user } });
          const bot = r.bots.find(x => x.username.toLowerCase() === user.toLowerCase());
          try { if (code) await deploy(bot.id, src); }
          catch (e) { toast('Бот создан, но код не запущен: ' + e.message, 1); return view(el); }
          view(el);
        } catch (e) { toast(e.message, 1); go.disabled = false; }
      };
      list.appendChild(add);
      for (const b of d.bots) {
        const box = document.createElement('div');
        box.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-bottom:20px';
        box.innerHTML = `<div class="sec">${esc(b.name)}</div><small>${b.paid ? (b.running ? 'Запущен' : 'Остановлен') + ', оплачен до ' + new Date(b.until * 1000).toLocaleDateString('ru') : 'Не оплачен'}</small>${d.on ? PICK : '<input class="inp" data-repo placeholder="Ссылка на репозиторий GitHub (необязательно)">'}`;
        const log = document.createElement('pre');
        log.style.cssText = 'white-space:pre-wrap;overflow:auto;max-height:200px';
        const btn = (text, fn) => {
          const x = document.createElement('button'); x.className = 'btn sm'; x.textContent = text; box.appendChild(x);
          x.onclick = async () => { x.disabled = true; try { await fn(); } catch (e) { toast(e.message, 1); } x.disabled = false; };
        };
        const act = name => api('/hosting/act', { method: 'POST', body: { bot_id: b.id, act: name } });
        btn('Команды для своего сервера', async () => {
          const text = commands(d.base, b, box.querySelector('[data-repo]').value.trim());
          log.textContent = text;
          try { await navigator.clipboard.writeText(text); toast('Скопировано. Внутри токен, никому не показывайте'); } catch (e) {}
        });
        if (d.on) btn(b.paid ? 'Обновить код' : 'Запустить за 1000 кварков', async () => {
          const src = source(box);
          if (!src.file && !src.repo) return toast('Выберите файл или вставьте ссылку', 1);
          if (!b.paid && !await confirmBox('Списать 1000 кварков за 30 дней хостинга?')) return;
          await deploy(b.id, src); view(el);
        });
        if (b.until && d.on) {
          if (b.paid) btn(b.running ? 'Остановить' : 'Запустить', async () => { await act(b.running ? 'stop' : 'start'); view(el); });
          btn('Продлить на 30 дней', async () => { if (await confirmBox('Списать 1000 кварков?')) { await act('renew'); view(el); } });
          btn('Логи', async () => { log.textContent = (await act('logs')).logs || 'Пусто'; });
        }
        if (b.until && d.on) {
          const add = (tag, props) => box.appendChild(Object.assign(document.createElement(tag), props));
          add('small', { textContent: 'Переменные окружения, по одной KEY=значение. Файлы сохраняйте в /data (до 20 МБ).' });
          const env = add('textarea', { className: 'inp', value: b.env, placeholder: 'API_KEY=...' });
          const label = add('label', { textContent: ' Автообновление из GitHub' });
          const auto = Object.assign(document.createElement('input'), { type: 'checkbox', checked: b.auto, disabled: !b.repo });
          label.prepend(auto);
          btn('Сохранить и перезапустить', async () => { await api('/hosting/act', { method: 'POST', body: { bot_id: b.id, act: 'settings', env: env.value, auto: auto.checked } }); toast('Сохранено'); view(el); });
          const cmd = add('input', { className: 'inp', placeholder: 'Терминал: например, ls /data', autocapitalize: 'off' });
          btn('Выполнить', async () => { log.textContent = (await api('/hosting/act', { method: 'POST', body: { bot_id: b.id, act: 'term', cmd: cmd.value } })).out || 'Пусто'; });
        }
        box.appendChild(log); list.appendChild(box);
      }
    } catch (e) { toast(e.message, 1); }
  }
  return { view };
})();
