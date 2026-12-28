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
  const live = new Map();                       // img -> {box, anim}
  const stop = img => { const x = live.get(img); if (!x) return; live.delete(img); x.anim && x.anim.destroy(); x.box && x.box.remove(); img.style.visibility = '' };

  async function start(img) {
    if (live.has(img)) { const x = live.get(img); x.anim && x.anim.play(); return }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const x = {}; live.set(img, x);
    try {
      const slug = img.dataset.bsrc.split('/gifts/img/')[1].split('?')[0];
      const [lottie, data] = await Promise.all([load(), api('/gifts/anim/' + slug)]);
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

  /* играют только те, что видны на экране */
  const io = new IntersectionObserver(list => list.forEach(e => {
    if (e.isIntersecting) start(e.target);
    else { const x = live.get(e.target); x && x.anim && x.anim.pause() }
  }));
  const each = (n, fn) => { if (n.nodeType !== 1) return; if (n.matches(SEL)) fn(n); else n.querySelectorAll(SEL).forEach(fn) };
  new MutationObserver(list => {
    for (const m of list) {
      for (const n of m.removedNodes) each(n, i => { if (!i.isConnected) { io.unobserve(i); stop(i) } });
      for (const n of m.addedNodes) each(n, i => io.observe(i));
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
