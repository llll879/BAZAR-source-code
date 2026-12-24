/* В Android-приложении все скачивания идут в «Загрузки/BAZAR», без браузера. */
(function () {
  var N = window.ExgNative;
  if (!N || !N.saveStart) return;
  function say(t) { try { N.say(t); } catch (e) {} }
  function b64(u8) {
    var s = '';
    for (var i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
    return btoa(s);
  }
  function save(url, name) {
    var h = {}, t = '';
    try { t = localStorage.getItem('kf_token') || ''; } catch (e) {}
    if (t && url.indexOf('/forum/api/') > -1) h.Authorization = 'Bearer ' + t;
    say('Скачиваю…');
    var id = '';
    fetch(url, { headers: h }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      var type = (r.headers.get('content-type') || 'application/octet-stream').split(';')[0];
      var file = name || 'file';
      if (file.indexOf('.') < 0 && type !== 'application/octet-stream') file += '.' + type.split('/')[1].replace('jpeg', 'jpg').replace('mpeg', 'mp3');
      id = N.saveStart(file, type);
      if (!id) throw new Error('create');
      var reader = r.body.getReader();
      return (function next() {
        return reader.read().then(function (x) {
          if (x.done) return;
          for (var i = 0; i < x.value.length; i += 262144)
            if (!N.saveChunk(id, b64(x.value.subarray(i, i + 262144)))) throw new Error('write');
          return next();
        });
      })().then(function () { N.saveEnd(id, true); say('Сохранено в Загрузки/BAZAR'); });
    }).catch(function () { if (id) N.saveEnd(id, false); say('Не удалось скачать файл'); });
  }
  function take(a) { save(a.href, a.getAttribute('download')); }
  // ссылки с download: и по касанию, и созданные кодом
  window.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[download]');
    if (!a || a.dataset.dl) return;   // карточки с data-dl обрабатывает само приложение
    e.preventDefault(); e.stopPropagation(); take(a);
  }, true);
  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download')) take(this); else click.call(this);
  };
})();
