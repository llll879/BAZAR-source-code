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

/* картинки проявляются плавно, а не выскакивают (загруженные повторно не мигают: событие load не срабатывает) */
document.addEventListener('load', e => {
  const i = e.target;
  if (i.tagName !== 'IMG' || i.dataset.faded || !i.animate || i.src.startsWith('data:image/gif')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  i.dataset.faded = '1';
  i.animate([{opacity: 0}, {opacity: 1}], {duration: 350, easing: 'ease-out'});
}, true);

/* размытие ленты при быстрой прокрутке: сила зависит от скорости (0–3) */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let box = null, y = 0, t = 0, level = 0, stop = 0;
  const set = n => {
    if (!box || n === level) return;
    level = n;
    if (n) box.dataset.blur = n; else delete box.dataset.blur;
  };
  document.addEventListener('scroll', e => {
    const v = e.target;
    if (!v || v.id !== 'view') return;
    const now = performance.now();
    if (v !== box || now - t > 120) { set(0); box = v; level = 0; y = v.scrollTop; t = now; return; }
    if (now - t < 16) return;
    const speed = Math.abs(v.scrollTop - y) / (now - t);   // px за мс
    y = v.scrollTop; t = now;
    set(speed > 4.5 ? 3 : speed > 2.8 ? 2 : speed > 1.6 ? 1 : 0);
    clearTimeout(stop);
    stop = setTimeout(() => set(0), 90);
  }, {capture: true, passive: true});
})();
