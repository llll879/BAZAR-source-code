/* Стабильность экрана: без лишних перерисовок и морганий */
window.BZSTABLE = {
  /* спиннер только если экран грузится дольше 220 мс */
  spin(v, alive) {
    v._raw = null;
    v.innerHTML = '';
    setTimeout(() => { if (alive() && !v.firstChild) v.innerHTML = '<div class="spin"></div>'; }, 220);
  },
  /* фоновое обновление ничего не изменило — экран не трогаем */
  same(v, t) { return v._raw === location.hash + t.innerHTML; },
  /* запоминаем разметку; уже загруженные картинки переносим в новый экран */
  keep(v, t, soft) {
    v._raw = location.hash + t.innerHTML;
    if (!soft) return;
    const ready = new Map();
    v.querySelectorAll('img[data-bsrc]').forEach(i => {
      if (!i.complete || !i.naturalWidth) return;
      const k = i.dataset.bsrc + '|' + i.className;
      if (!ready.has(k)) ready.set(k, []);
      ready.get(k).push(i);
    });
    t.querySelectorAll('img[data-bsrc]').forEach(i => {
      const old = (ready.get(i.dataset.bsrc + '|' + i.className) || []).shift();
      if (old) i.replaceWith(old);
    });
  }
};
