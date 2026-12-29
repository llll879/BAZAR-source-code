/* ===== Анимация подарков: поверх статичной картинки проигрывается .tgs (Lottie). Не загрузилось — остаётся картинка ===== */
(() => {
  const LIB = 'https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js';
  const SEL = 'img[data-bsrc*="/gifts/img/"]';
  let lib = null;
  const load = () => lib || (lib = new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = LIB; s.onload = () => ok(window.lottie); s.onerror = () => { lib = null; s.remove(); fail(new Error('lottie')) };
    document.head.appendChild(s);
  }));
  const MAX = 3, data_ = new Map();              // разобранные анимации не качаем повторно
  const live = new Map();                       // img -> {box, anim}
  const stop = img => { const x = live.get(img); if (!x) return; live.delete(img); x.anim && x.anim.destroy(); x.box && x.box.remove(); img.style.visibility = '' };

  async function start(img) {
    if (live.has(img)) { const x = live.get(img); x.anim && x.anim.play(); return }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (live.size >= MAX) return;              // крупные SVG-анимации — не больше трёх
    const x = {}; live.set(img, x);
    try {
      const slug = img.dataset.bsrc.split('/gifts/img/')[1].split('?')[0];
      const [lottie, data] = await Promise.all([load(), data_.get(slug) || api('/gifts/anim/' + slug).then(j => (data_.set(slug, j), j))]);
      if (live.get(img) !== x || !img.isConnected || !img.offsetWidth) { if (live.get(img) === x) live.delete(img); return }
      const p = img.parentElement;
      if (getComputedStyle(p).position === 'static') p.style.position = 'relative';
      const box = x.box = document.createElement('div');
      box.style.cssText = `position:absolute;pointer-events:none;left:${img.offsetLeft}px;top:${img.offsetTop}px;width:${img.offsetWidth}px;height:${img.offsetHeight}px`;
      img.after(box);
      x.anim = lottie.loadAnimation({ container: box, renderer: 'svg', loop: true, autoplay: true, animationData: JSON.parse(JSON.stringify(data)) });
      x.anim.addEventListener('DOMLoaded', () => { img.style.visibility = 'hidden' });
    } catch (e) { stop(img) }
  }

  /* ── меню и обложка: живой SVG (canvas-рендер lottie белил полупрозрачные градиенты, например колпак розы).
     Все плитки ведёт один цикл по часам: не успели — пропускаем кадры, а не замедляем. На слабом телефоне
     одновременно оживает меньше подарков, остальные остаются картинкой ── */
  const FPS = 30, GRID_MAX = 10, GRID_MIN = 2;
  const tiles = new Map();                      // img -> {box, anim, ready, t0}
  let raf = 0, last = 0, hold = 0, limit = 6, avg = 1000 / FPS, calm = 0;
  addEventListener('scroll', () => { hold = performance.now() + 150 }, { capture: true, passive: true });   // при прокрутке кадры не трогаем

  function off(img, x) {
    x.anim && x.anim.destroy(); x.box && x.box.remove();
    x.anim = x.box = null; x.ready = x.loading = false; x.gen++; img.style.visibility = '';
  }
  async function on(img, x) {
    const gen = ++x.gen; x.loading = true;
    try {
      const slug = img.dataset.bsrc.split('/gifts/img/')[1].split('?')[0];
      const [lottie, data] = await Promise.all([load(), data_.get(slug) || api('/gifts/anim/' + slug).then(j => (data_.set(slug, j), j))]);
      if (x.gen !== gen || !img.isConnected || !img.offsetWidth) { if (x.gen === gen) x.loading = false; return }
      const box = x.box = document.createElement('div');
      box.style.cssText = `position:absolute;pointer-events:none;border-radius:12px;${img.closest('.ggrid') && !img.closest('.bd') && !img.closest('.reg') ? 'background:rgba(0,0,0,.25);' : ''}left:${img.offsetLeft}px;top:${img.offsetTop}px;width:${img.offsetWidth}px;height:${img.offsetHeight}px`;
      img.after(box);
      x.anim = lottie.loadAnimation({ container: box, renderer: 'svg', loop: true, autoplay: false, animationData: JSON.parse(JSON.stringify(data)) });
      const ready = () => { if (x.gen !== gen) return; x.ready = true; x.t0 = performance.now(); img.style.visibility = 'hidden' };
      if (x.anim.isLoaded) ready(); else x.anim.addEventListener('DOMLoaded', ready);
    } catch (e) { off(img, x); x.failed = true }
  }
  function tick(t) {
    raf = tiles.size ? requestAnimationFrame(tick) : 0;
    const dt = t - last;
    if (dt < 1000 / FPS - 4) return;
    last = t;
    if (t < hold) return;
    if (dt < 500) avg = avg * .9 + dt * .1;     // долгие паузы (свернули приложение) не считаем
    if (avg > 50 && limit > GRID_MIN) { limit--; avg = 1000 / FPS; calm = 0 }
    else if (avg < 37 && ++calm > 60 && limit < GRID_MAX) { limit++; calm = 0 }
    const all = [...tiles], menu = all.filter(([i]) => i.closest('.gsheet')), act = menu.length ? menu : all;
    const run = new Set(act.filter(([, x]) => !x.failed).slice(0, limit).map(([i]) => i));
    let started = false;                        // не больше одной новой анимации за кадр
    for (const [img, x] of all) {
      if (!run.has(img)) { if (x.anim || x.loading) off(img, x); continue }
      if (x.ready) x.anim.goToAndStop(Math.floor((t - x.t0) / 1000 * x.anim.frameRate) % Math.max(1, Math.floor(x.anim.totalFrames)), true);
      else if (!x.anim && !x.loading && !started) { started = true; on(img, x) }
    }
  }
  function gridStart(img) {
    if (tiles.has(img) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    tiles.set(img, { gen: 0 });
    if (tiles.size === 1) { hold = performance.now() + 300; live.forEach((x, i) => { if (!i.closest('.gsheet')) x.anim && x.anim.pause() }) }   // даём меню выехать
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function gridStop(img) {
    const x = tiles.get(img); if (!x) return;
    off(img, x); tiles.delete(img);
    if (!tiles.size) live.forEach(v => v.anim && v.anim.play());
  }

  /* играют только те, что видны на экране */
  const io = new IntersectionObserver(list => list.forEach(e => {
    const i = e.target;
    if (!e.isIntersecting) { stop(i); gridStop(i) }   // ушёл с экрана — освобождаем место
    else if (i.closest('.ggrid,.sc-pins')) gridStart(i);
    else if (!i.closest('.sc-nft')) start(i);   // мини-значки в профиле — картинкой
  }));
  const each = (n, fn) => { if (n.nodeType !== 1) return; if (n.matches(SEL)) fn(n); else n.querySelectorAll(SEL).forEach(fn) };
  new MutationObserver(list => {
    for (const m of list) {
      for (const n of m.removedNodes) each(n, i => { if (!i.isConnected) { io.unobserve(i); stop(i); gridStop(i) } });
      for (const n of m.addedNodes) each(n, i => io.observe(i));
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
