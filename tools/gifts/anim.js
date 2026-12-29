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

  /* ── меню и профиль: кадр рисуется один раз и ложится в кэш, дальше это просто копирование картинки ── */
  const S = 144, FPS = 20, CACHE = 15;
  const cache = new Map(), tiles = new Map();   // slug -> кадры, img -> холст на плитке
  let raf = 0, last = 0, hold = 0, turn = 0;
  addEventListener('scroll', () => { hold = performance.now() + 200 }, { capture: true, passive: true });   // при прокрутке новые кадры не считаем

  const drop = s => { s.anim && s.anim.destroy(); s.host && s.host.remove(); s.anim = s.host = null };
  function source(slug) {
    let s = cache.get(slug);
    if (s) { cache.delete(slug); cache.set(slug, s); return }
    cache.set(slug, s = { frames: [], n: 0, done: 0 });
    Promise.all([load(), data_.get(slug) || api('/gifts/anim/' + slug).then(j => (data_.set(slug, j), j))]).then(([lottie, data]) => {
      if (cache.get(slug) !== s) return;
      const host = s.host = document.createElement('div');
      host.style.cssText = `position:fixed;left:-999px;top:0;width:${S}px;height:${S}px;visibility:hidden`;
      document.body.appendChild(host);
      s.anim = lottie.loadAnimation({ container: host, renderer: 'canvas', loop: false, autoplay: false,
        animationData: JSON.parse(JSON.stringify(data)), rendererSettings: { dpr: 1, clearCanvas: true } });
    }).catch(() => { drop(s); cache.delete(slug) });
    const used = new Set([...tiles.values()].map(x => x.slug));
    for (const [k, v] of cache) { if (cache.size <= CACHE) break; if (k !== slug && !used.has(k)) { drop(v); cache.delete(k) } }
  }
  function render(s, i) {
    s.anim.goToAndStop(Math.floor(i * s.step), true);
    const c = document.createElement('canvas'); c.width = c.height = S;
    c.getContext('2d').drawImage(s.host.querySelector('canvas'), 0, 0, S, S);
    s.frames[i] = c;
    if (++s.done === s.n) drop(s);              // все кадры готовы — lottie больше не нужен
    return c;
  }
  function tick(t) {
    raf = tiles.size ? requestAnimationFrame(tick) : 0;
    if (t - last < 1000 / FPS - 4) return;
    last = t;
    const t0 = performance.now(), list = [...tiles];
    for (let k = 0; k < list.length; k++) {
      const [img, x] = list[(k + turn) % list.length], s = cache.get(x.slug);
      if (!s) continue;
      if (!s.n) {                               // lottie разбирает файл не мгновенно — ждём, иначе закэшируем пустые кадры
        if (!s.anim || !s.anim.isLoaded) continue;
        s.step = s.anim.frameRate / FPS;
        s.n = Math.max(1, Math.floor(s.anim.totalFrames / s.step));
      }
      const i = x.i % s.n;
      let fr = s.frames[i];
      if (!fr) {
        const now = performance.now();
        if (now < hold || now - t0 > 8 || !s.anim) continue;   // не больше ~8 мс расчётов за тик
        try { fr = render(s, i) } catch (e) { drop(s); cache.delete(x.slug); continue }
      }
      x.ctx.clearRect(0, 0, S, S); x.ctx.drawImage(fr, 0, 0); x.i = i + 1;
      if (!x.shown) { x.shown = true; x.cv.style.visibility = ''; img.style.visibility = 'hidden' }
    }
    turn++;
  }
  function gridStart(img) {
    if (tiles.has(img) || !img.offsetWidth || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const slug = img.dataset.bsrc.split('/gifts/img/')[1].split('?')[0];
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    cv.style.cssText = `position:absolute;pointer-events:none;visibility:hidden;border-radius:12px;${img.closest('.ggrid') && !img.closest('.bd') ? 'background:rgba(0,0,0,.25);' : ''}left:${img.offsetLeft}px;top:${img.offsetTop}px;width:${img.offsetWidth}px;height:${img.offsetHeight}px`;
    img.after(cv);
    if (!tiles.size) { hold = performance.now() + 400; live.forEach((x, i) => { if (!i.closest('.gsheet')) x.anim && x.anim.pause() }) }   // даём меню выехать
    tiles.set(img, { slug, cv, ctx: cv.getContext('2d'), i: 0 });
    source(slug);
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function gridStop(img) {
    const x = tiles.get(img); if (!x) return;
    tiles.delete(img); x.cv.remove(); img.style.visibility = '';
    if (!tiles.size) live.forEach(v => v.anim && v.anim.play());
  }

  /* играют только те, что видны на экране */
  const io = new IntersectionObserver(list => list.forEach(e => {
    const i = e.target;
    if (!e.isIntersecting) { stop(i); gridStop(i) }   // ушёл с экрана — освобождаем место
    else if (i.closest('.ggrid,.sc-pins')) gridStart(i);
    else start(i);
  }));
  const each = (n, fn) => { if (n.nodeType !== 1) return; if (n.matches(SEL)) fn(n); else n.querySelectorAll(SEL).forEach(fn) };
  new MutationObserver(list => {
    for (const m of list) {
      for (const n of m.removedNodes) each(n, i => { if (!i.isConnected) { io.unobserve(i); stop(i); gridStop(i) } });
      for (const n of m.addedNodes) each(n, i => io.observe(i));
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
