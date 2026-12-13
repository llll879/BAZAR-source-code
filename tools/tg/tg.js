/* ===== BAZAR · тема «Telegram»: перестановка элементов под Telegram =====
   Работает только при data-theme="tg". Шапка списка чатов (аватар · заголовок · поиск), вкладки-«папки»
   (Все / Личные / Группы / Непрочитанные) с настоящей фильтрацией, поиск раскрывается по значку,
   в настройках сверху блок профиля. Остальное — в tg.css. */
(()=>{
  const GR=['#ff885e,#ff516a','#ffcd6a,#ffa85c','#82b1ff,#665fff','#a0de7e,#54cb68','#53edd6,#28c9b7','#72d5fd,#2a9ef1','#e0a2f3,#d669ed'];
  const grad=s=>{const c=(String(s||'?').codePointAt(0)||0)%GR.length;return 'linear-gradient(180deg,'+GR[c]+')'};
  const isTg=()=>document.documentElement.getAttribute('data-theme')==='tg';
  const meName=()=>{try{return(S.me&&S.me.name)||''}catch(e){return''}};
  const meUser=()=>{try{return(S.me&&S.me.username)||''}catch(e){return''}};
  const ini=s=>{const t=String(s||'').trim();return t?String.fromCodePoint(t.codePointAt(0)).toUpperCase():'?'};
  const ICO_SEARCH='<svg class="i" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><path d="m21 21-4.3-4.3"></path></svg>';
  const myPic=box=>{if(!S.me||!S.me.av)return;const i=document.createElement('img');i.alt='';i.onerror=()=>i.remove();i.dataset.bsrc='/forum/api/avatar/'+S.me.id+(S.avv?'?v='+S.avv:'');box.appendChild(i)};
  let filter='all',queued=false;
  const kind=r=>{const h=r.getAttribute('data-href')||'';return h.indexOf('#/g/')===0?'g':'c'};
  const unread=r=>{const d=r.querySelector('.dot');return !!d&&!d.classList.contains('mute')};
  function applyFilter(){
    const cl=document.getElementById('cl');if(!cl)return;
    let n=0;
    cl.querySelectorAll('.crow').forEach(r=>{
      const show=filter==='all'||(filter==='c'&&kind(r)==='c')||(filter==='g'&&kind(r)==='g')||(filter==='u'&&unread(r));
      r.style.display=show?'':'none';if(unread(r))n++;
    });
    const b=document.querySelector('.tg-tabs [data-f=all] i');if(b){b.textContent=n||'';b.style.display=n?'':'none'}
  }
  function chats(){
    const head=document.querySelector('#ch .chead');if(!head||head.dataset.tg)return;
    head.dataset.tg='1';
    const h2=head.querySelector('h2');if(h2)h2.textContent='Чаты';
    const av=document.createElement('button');av.type='button';av.className='tg-ava';av.setAttribute('aria-label','Профиль');
    av.textContent=ini(meName());av.style.background=grad(meName());myPic(av);av.onclick=()=>{location.hash='#/me'};
    head.insertBefore(av,head.firstChild);
    const sb=document.createElement('button');sb.type='button';sb.className='ib tg-sb';sb.setAttribute('aria-label','Поиск');sb.innerHTML=ICO_SEARCH;
    sb.onclick=()=>{const v=document.getElementById('view');const on=v.classList.toggle('tg-search');if(on){const q=document.getElementById('cq');if(q)setTimeout(()=>q.focus(),30)}};
    const nc=head.querySelector('#newC');head.insertBefore(sb,nc||null);
    const tabs=document.createElement('div');tabs.className='tg-tabs';
    tabs.innerHTML='<button type="button" data-f="all" class="on">Все<i></i></button><button type="button" data-f="c">Личные</button><button type="button" data-f="g">Группы</button><button type="button" data-f="u">Непрочитанные</button>';
    tabs.onclick=e=>{const b=e.target.closest('button');if(!b)return;filter=b.dataset.f;tabs.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));applyFilter()};
    const host=document.getElementById('ch');host.parentNode.insertBefore(tabs,host.nextSibling);
    filter='all';
  }
  function settings(){
    const ph=document.querySelector('.ph2');if(!ph||!/Настройки/.test(ph.textContent)||ph.dataset.tg)return;
    ph.dataset.tg='1';
    const nm=meName(),us=meUser();
    const p=document.createElement('div');p.className='tg-prof';
    p.innerHTML='<span class="tg-pav"></span><b></b><small></small>';
    const a=p.firstChild;a.textContent=ini(nm);a.style.background=grad(nm);myPic(a);
    p.querySelector('b').textContent=nm||'Профиль';p.querySelector('small').textContent=us?'@'+us:'';
    ph.parentNode.insertBefore(p,ph.nextSibling);
  }

  /* ----- профиль: как в Telegram (аватар по центру, плитки действий, карточка с данными) ----- */
  const IC_PH='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7.5 6.5H4a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8.5a2 2 0 0 0-2-2h-3.5z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  const IC_SET='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  function profile(){
    const pm=document.querySelector('.pmain');if(!pm)return;
    if(!pm.dataset.tg){
      pm.dataset.tg='1';
      const ps=pm.querySelector('.pstat'),pu=pm.querySelector('.puser'),pb=pm.querySelector('.pbio');
      let since='';
      if(ps){const m=ps.textContent.match(/\s*·\s*В сообществе с\s+(.+)$/);if(m){since=m[1];ps.lastChild&&ps.lastChild.nodeType===3&&(ps.lastChild.textContent=ps.lastChild.textContent.replace(/\s*·\s*В сообществе с.*$/,''))}}
      if(ps&&/^\s*В сети/.test(ps.textContent))ps.classList.add('tg-on');
      const card=document.createElement('div');card.className='tg-info';
      const row=(node,label)=>{const r=document.createElement('div');r.className='tg-ir';if(node)r.appendChild(node);const l=document.createElement('small');l.textContent=label;r.appendChild(l);card.appendChild(r)};
      if(pb)row(pb,'О себе');
      if(pu)row(pu,'Имя пользователя');
      if(since){const v=document.createElement('div');v.className='tg-v';v.textContent=since;row(v,'В BAZAR с')}
      const st=pm.querySelector('.stats3');
      (st||pm.lastElementChild).insertAdjacentElement('afterend',card);
    }
    /* для своего профиля добавляем плитки «Выбрать фото» и «Настройки» вокруг «Изменить» */
    const bt=pm.querySelector('#pbt');
    if(bt&&!bt.dataset.tx){
      const ed=[...bt.querySelectorAll('button')].find(b=>/Изменить/.test(b.textContent));
      if(ed){
        bt.dataset.tx='1';
        const mk=(ic,t,fn)=>{const b=document.createElement('button');b.type='button';b.className='tg-tile';b.innerHTML=ic+'<span>'+t+'</span>';b.onclick=fn;return b};
        bt.insertBefore(mk(IC_PH,'Выбрать фото',()=>ed.click()),bt.firstChild);
        bt.appendChild(mk(IC_SET,'Настройки',()=>{location.hash='#/settings'}));
      }
    }
  }

  /* ===== анимации как в Telegram (по видео): переходы экранов, волна нажатия, плавающие кнопки, пузыри, профиль ===== */
  const ROOT=['','#','#/','#/chats','#/boards','#/me','#/feed'];
  let stack=[location.hash||'#/'],tgdir='tab';
  const isRoot=h=>ROOT.includes(h);
  function setDir(){
    const h=location.hash||'#/',prev=stack[stack.length-1];if(h===prev)return;
    if(stack.length>1&&stack[stack.length-2]===h){stack.pop();tgdir='back'}
    else{stack.push(h);tgdir=isRoot(prev)&&isRoot(h)?'tab':'fwd';if(stack.length>40)stack.shift()}
    document.documentElement.setAttribute('data-tgdir',tgdir);
  }
  window.addEventListener('hashchange',setDir);
  document.documentElement.setAttribute('data-tgdir','tab');
  /* волна при нажатии */
  const RIP='.crow,.grow,.btn,.tab,.chip,.tg-tabs button,.tg-tile,.ib,.row,.pm,.cpl,.tcard';
  document.addEventListener('pointerdown',e=>{
    if(!isTg()||e.button>0)return;
    const t=e.target.closest&&e.target.closest(RIP);if(!t||t.closest('nav.bar'))return;
    const r=t.getBoundingClientRect(),d=Math.max(r.width,r.height)*2.2,sp=document.createElement('span');
    sp.className='tg-rip';sp.style.cssText='width:'+d+'px;height:'+d+'px;left:'+(e.clientX-r.left-d/2)+'px;top:'+(e.clientY-r.top-d/2)+'px';
    t.classList.add('tg-rp');t.appendChild(sp);setTimeout(()=>sp.remove(),600);
  },true);
  /* плавающие кнопки прячутся при прокрутке вниз и возвращаются при прокрутке вверх */
  const lastY=new WeakMap();let winY=0;
  document.addEventListener('scroll',e=>{
    if(!isTg())return;
    const el=e.target===document?null:e.target;
    const y=el?el.scrollTop:(window.scrollY||0),prev=el?(lastY.get(el)||0):winY;
    if(el)lastY.set(el,y);else winY=y;
    const dy=y-prev;
    if(dy>8)document.documentElement.classList.add('tg-fabhide');else if(dy<-8||y<5)document.documentElement.classList.remove('tg-fabhide');
    profScroll(el,y);
  },true);
  /* профиль: аватарка сворачивается при прокрутке, имя появляется в верхней панели; потянуть вниз — аватарка раскрывается */
  function profScroll(el,y){
    const w=document.querySelector('.pwrap');if(!w)return;
    const p=Math.max(0,Math.min(1,y/150));w.style.setProperty('--tgp',p.toFixed(3));
    const pm=document.querySelector('.pmain');if(pm&&y>12&&pm.classList.contains('tg-exp')){pm.classList.remove('tg-exp');pm.style.removeProperty('--tgx')}
  }
  function profileExtras(){
    const pw=document.querySelector('.pwrap');if(!pw||pw.dataset.tgx)return;pw.dataset.tgx='1';
    const top=pw.querySelector('.ptop'),nm=pw.querySelector('.pname');
    if(top&&nm){const t=document.createElement('b');t.className='tg-pt';t.textContent=nm.textContent.trim();top.appendChild(t)}
    const pm=pw.querySelector('.pmain');if(!pm)return;
    let y0=null,dy=0;
    const scroller=()=>document.scrollingElement||document.documentElement;
    const atTop=()=>{const v=document.getElementById('view');return (window.scrollY||0)<=0&&(!v||v.scrollTop<=0)};
    pm.addEventListener('touchstart',e=>{y0=atTop()?e.touches[0].clientY:null;dy=0},{passive:true});
    pm.addEventListener('touchmove',e=>{
      if(y0==null)return;dy=e.touches[0].clientY-y0;
      if(dy>0){pm.classList.add('tg-drag');pm.style.setProperty('--tgx',Math.min(1,dy/200).toFixed(3))}
    },{passive:true});
    pm.addEventListener('touchend',()=>{
      if(y0==null)return;y0=null;pm.classList.remove('tg-drag');
      const x=parseFloat(pm.style.getPropertyValue('--tgx')||0);
      if(x>.55){pm.classList.add('tg-exp');pm.style.setProperty('--tgx','1')}else{pm.style.setProperty('--tgx','0')}
    });
    pm.addEventListener('click',e=>{if(pm.classList.contains('tg-exp')&&e.target.closest('.avw')){pm.classList.remove('tg-exp');pm.style.setProperty('--tgx','0')}});
  }
  /* появление новых сообщений в чате */
  const seen=new WeakMap();
  function pops(){
    const log=document.getElementById('log');if(!log)return;
    const rows=log.querySelectorAll('.mrow[data-mid]');
    let set=seen.get(log);
    if(!set){set=new Set();rows.forEach(r=>set.add(r.getAttribute('data-mid')));seen.set(log,set);return}
    let fresh=[];rows.forEach(r=>{const id=r.getAttribute('data-mid');if(!set.has(id)){set.add(id);fresh.push(r)}});
    if(set.size>rows.length+50)set.clear();
    if(fresh.length&&fresh.length<=3)fresh.forEach(r=>{r.classList.add('tg-pop');setTimeout(()=>r.classList.remove('tg-pop'),400)});
  }
  /* скользящая подсветка вкладок-«папок» */
  function indicator(){
    const t=document.querySelector('.tg-tabs');if(!t)return;
    let ind=t.querySelector('.tg-ind');if(!ind){ind=document.createElement('span');ind.className='tg-ind';t.insertBefore(ind,t.firstChild)}
    const on=t.querySelector('button.on');if(!on)return;
    ind.style.width=on.offsetWidth+'px';ind.style.transform='translateX('+on.offsetLeft+'px)';
  }
  function tick(){
    queued=false;if(!isTg())return;
    chats();applyFilter();settings();profile();profileExtras();pops();indicator();
  }
  const kick=()=>{if(queued)return;queued=true;requestAnimationFrame(tick)};
  new MutationObserver(kick).observe(document.body,{childList:true,subtree:true});
  window.addEventListener('hashchange',kick);kick();
})();
