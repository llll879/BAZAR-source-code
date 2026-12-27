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
    bzKeepMedia(v, t);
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

const bzSeen = new Set();
/* картинки проявляются плавно, а не выскакивают (загруженные повторно не мигают: событие load не срабатывает) */
document.addEventListener('load', e => {
  const i = e.target;
  if (i.tagName !== 'IMG' || i.dataset.faded || !i.animate || i.src.startsWith('data:image/gif')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  i.dataset.faded = '1';
  const k = i.dataset.bsrc || i.getAttribute('src');
  if (bzSeen.has(k)) return;          // эту картинку уже показывали — без повторного «проявления»
  bzSeen.add(k);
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

/* чаты без морганий: уже загруженные картинки и видео переносим в новую разметку */
window.bzKeepMedia = (from, to) => {
  const key = e => e.tagName + '|' + e.className + '|' + (e.dataset.bsrc || e.getAttribute('src') || '');
  const old = new Map();
  from.querySelectorAll('img,video').forEach(e => { if (!e.dataset.bsrc && !e.getAttribute('src')) return; const k = key(e); if (!old.has(k)) old.set(k, []); old.get(k).push(e); });
  to.querySelectorAll('img,video').forEach(e => { const o = (old.get(key(e)) || []).shift(); if (o) e.replaceWith(o); });
};
window.bzPut = (box, html) => {
  if (box._bz === html && box.firstChild) return;   // ничего не изменилось — не перерисовываем
  const t = document.createElement('template');
  t.innerHTML = html;
  bzKeepMedia(box, t.content);
  box.replaceChildren(t.content);
  box._bz = html;
};

/* после тихого обновления экрана анимации появления не проигрываются заново */
window.bzSettle = box => {
  if (!box.getAnimations) return;
  box.getAnimations({subtree: true}).forEach(a => {
    if (a.effect && a.effect.getComputedTiming().iterations !== Infinity) { try { a.finish(); } catch (e) {} }
  });
};
