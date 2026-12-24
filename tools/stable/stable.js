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

/* пока идёт прокрутка, украшения замирают: телефон тратит силы только на отрисовку ленты и чата */
(() => {
  const root = document.documentElement;
  let stop = 0;
  document.addEventListener('scroll', e => {
    const v = e.target;
    if (!v || (v.id !== 'view' && v.id !== 'log')) return;
    root.classList.add('bz-scrolling');
    clearTimeout(stop);
    stop = setTimeout(() => root.classList.remove('bz-scrolling'), 160);
  }, {capture: true, passive: true});
})();

/* картинки декодируются в фоне и не тормозят кадр */
new MutationObserver(list => {
  for (const m of list) for (const n of m.addedNodes) {
    if (n.nodeType !== 1) continue;
    if (n.tagName === 'IMG') n.decoding = 'async';
    else n.querySelectorAll('img').forEach(i => { i.decoding = 'async'; });
  }
}).observe(document.documentElement, {childList: true, subtree: true});
