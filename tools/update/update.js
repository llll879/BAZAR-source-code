(function () {
  var N = window.ExgNative;                       // только в Android-приложении
  function get(k) { try { return localStorage.getItem('kf_' + k) || ''; } catch (e) { return ''; } }
  var server = "__BASE__";
  function api(path, body) {
    var base = (get('base') || (server.indexOf('__BASE') === 0 ? '' : server)).replace(/\/+$/, '');
    var h = {}, t = get('token');
    if (t) h.Authorization = 'Bearer ' + t;
    if (body) h['Content-Type'] = 'application/json';
    return fetch(base + '/forum/api/update' + path, { method: body ? 'POST' : 'GET', headers: h, body: body && JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.message || 'Ошибка'); return d; }); });
  }
  function el(tag, css, text) { var e = document.createElement(tag); e.style.cssText = css || ''; if (text) e.textContent = text; return e; }
  var BTN = 'display:block;width:100%;box-sizing:border-box;margin-top:8px;padding:12px;border:0;border-radius:12px;font:600 15px system-ui;';
  function button(box, text, main, fn) {
    var b = el('button', BTN + (main ? 'background:#2a8cff;color:#fff' : 'background:#8883;color:inherit'), text);
    b.onclick = fn; box.appendChild(b); return b;
  }
  function sheet(title) {
    var bg = el('div', 'position:fixed;inset:0;z-index:2147483000;background:#0008;display:flex;align-items:flex-end');
    var dark = matchMedia('(prefers-color-scheme: dark)').matches;
    var box = el('div', 'width:100%;max-height:80%;overflow:auto;box-sizing:border-box;padding:20px 16px calc(16px + env(safe-area-inset-bottom));border-radius:20px 20px 0 0;font:15px/1.4 system-ui;' + (dark ? 'background:#1c1c1e;color:#fff' : 'background:#fff;color:#111'));
    box.appendChild(el('div', 'font-size:20px;font-weight:700;margin-bottom:8px', title));
    bg.appendChild(box); document.body.appendChild(bg);
    return { box: box, close: function () { bg.remove(); } };
  }
  function notes(box, r) {
    box.appendChild(el('div', 'opacity:.6;margin-top:8px', 'Сборка ' + r.version + ' · ' + r.date));
    box.appendChild(el('div', 'white-space:pre-wrap;overflow-wrap:anywhere', r.notes));
  }

  var current = N && N.appVersion ? N.appVersion() : 0, shown = 0;
  function check() {
    if (!N) return;
    api('').then(function (d) {
      var fresh = d.releases.filter(function (r) { return r.version > current; });
      if (!fresh.length || shown === fresh[0].version) return;
      shown = fresh[0].version;
      var s = sheet('Обновить BAZAR');
      (current ? fresh : fresh.slice(0, 1)).forEach(function (r) { notes(s.box, r); });
      button(s.box, 'Обновить', true, function () {
        if (N.saveStart) N.openApk(fresh[0].url, 'BAZAR v1.0.' + fresh[0].version + '.apk'); else location.href = fresh[0].url;
      });
      button(s.box, 'Позже', false, s.close);
    }).catch(function () {});
  }

  // панель: публикация (разработчик), остальным — история изменений
  function panel() {
    api('/candidate').then(function (c) {
      var s = sheet('Выпустить обновление');
      function field(label, value, tag) {
        s.box.appendChild(el('div', 'margin-top:8px;opacity:.6', label));
        var i = el(tag || 'input', 'width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid #8886;background:transparent;color:inherit;font:15px system-ui');
        if (tag) i.rows = 7;
        i.value = value || ''; s.box.appendChild(i); return i;
      }
      var v = field('Номер сборки', c.version), u = field('Ссылка на APK', c.url), t = field('Что добавлено / исправлено', c.notes, 'textarea');
      var msg = el('div', 'margin-top:8px', c.problem);
      var armed = false;
      var b = button(s.box, 'Подтвердить обновление', true, function () {
        if (!armed) { armed = true; b.textContent = 'Нажмите ещё раз: увидят все'; return; }
        api('/publish', { version: v.value, url: u.value, notes: t.value, covered: c.notes })
          .then(function () { msg.textContent = 'Опубликовано ✓'; b.disabled = true; })
          .catch(function (e) { msg.textContent = e.message; armed = false; });
      });
      s.box.appendChild(msg);
      button(s.box, 'Закрыть', false, s.close);
    }).catch(history_);
  }
  function history_() {                           // не разработчику — только история
    api('').then(function (d) {
      var s = sheet('Что нового');
      d.releases.forEach(function (r) { notes(s.box, r); });
      if (!d.releases.length) s.box.appendChild(el('div', '', 'Пока пусто'));
      button(s.box, 'Закрыть', false, s.close);
    });
  }
  window.bazarUpdates = panel;

  // 5 быстрых касаний по левому верхнему углу открывают панель
  var taps = [];
  document.addEventListener('click', function (e) {
    if (e.clientX > 70 || e.clientY > 70) return;
    var now = Date.now();
    taps = taps.filter(function (x) { return now - x < 2000; }); taps.push(now);
    if (taps.length >= 5) { taps = []; panel(); }
  }, true);
  setTimeout(check, 2500);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
})();
