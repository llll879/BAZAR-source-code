/* ===== Поведение ленты чата: держится за низ при клавиатуре, кнопка «вниз», плавный приход сообщений ===== */
(() => {
  const EASE = 'cubic-bezier(.2,.8,.2,1)';
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dist = log => log.scrollHeight - log.scrollTop - log.clientHeight;
  const state = new WeakMap();

  window.bzChat = log => {
    if (!log || state.has(log)) return;
    const box = document.createElement('div');
    box.className = 'chat-down-box';
    box.innerHTML = '<button type="button" class="chat-down" aria-label="Вниз"><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg><b hidden></b></button>';
    log.after(box);
    const btn = box.firstChild, badge = btn.lastChild;
    let h = 0, top = 0, slide = null;
    const s = { unread: 0 };
    s.update = () => {
      const show = log.clientHeight > 0 && dist(log) > 220;
      btn.classList.toggle('on', show);
      if (!show) s.unread = 0;
      badge.hidden = !s.unread;
      badge.textContent = s.unread > 99 ? '99+' : s.unread;
    };
    state.set(log, s);
    log.addEventListener('scroll', () => {
      if (log.clientHeight === h) top = log.scrollTop;   // во время смены высоты позицию не запоминаем
      s.update();
    }, { passive: true });
    btn.addEventListener('pointerdown', e => e.preventDefault());     // не прячем клавиатуру
    btn.addEventListener('click', () => {
      const far = log.scrollHeight - log.clientHeight * 3;
      if (log.scrollTop < far) log.scrollTop = far;                  // издалека не мотаем весь чат
      log.scrollTo({ top: log.scrollHeight, behavior: calm() ? 'auto' : 'smooth' });
    });

    /* высота ленты изменилась (клавиатура, панель эмодзи, многострочный ввод) — нижнее сообщение остаётся на месте у поля ввода */
    new ResizeObserver(() => {
      const nh = log.clientHeight;
      if (!nh || nh === h) return;
      if (!h) { h = nh; top = log.scrollTop; return; }
      const d = h - nh;
      h = nh;
      log.scrollTop = top + d;
      top = log.scrollTop;
      s.update();
      /* большой скачок — это клавиатура: поле ввода и сообщения едут вместе с ней, а не прыгают */
      if (Math.abs(d) > 120 && !slide && !calm() && log.animate) {
        const view = log.closest('#view');
        slide = log.animate([{ marginBottom: -d + 'px' }, { marginBottom: '0px' }], { duration: 250, easing: EASE });
        slide.onfinish = slide.oncancel = () => { slide = null; if (view) view.scrollTop = 0; };
      }
    }).observe(log);
  };

  /* вызывается после отрисовки: topBefore — позиция прокрутки до появления новых строк */
  window.bzArrive = (log, topBefore) => {
    const fresh = [...log.querySelectorAll('.mrow.in')];
    const s = state.get(log);
    if (!fresh.length) { if (s) s.update(); return; }
    fresh.forEach(n => n.classList.remove('in'));
    const lift = Math.max(0, Math.min(log.scrollTop - topBefore, 240));
    if (s) {
      if (dist(log) > 220) s.unread += fresh.filter(n => !n.classList.contains('me')).length;
      s.update();
    }
    if (calm() || !log.animate) return;
    const opts = { duration: 280, easing: EASE };
    if (lift) {                        // вся переписка мягко сдвигается вверх одним движением
      const lr = log.getBoundingClientRect();
      for (const n of log.children) {
        const r = n.getBoundingClientRect();
        if (r.bottom > lr.top - lift && r.top < lr.bottom) n.animate([{ translate: `0 ${lift}px` }, { translate: '0 0' }], { ...opts, composite: 'add' });
      }
    }
    for (const n of fresh) {
      n.style.transformOrigin = n.classList.contains('me') ? '100% 100%' : '0 100%';
      n.animate([{ opacity: 0, scale: '.94' }, { opacity: 1, scale: '1' }], opts);
      if (!lift) n.animate([{ translate: '0 12px' }, { translate: '0 0' }], { ...opts, composite: 'add' });
    }
  };
})();
