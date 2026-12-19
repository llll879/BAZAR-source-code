
/* ===== FX: ползунок «Жидкое стекло» (Настройки → Эффекты). «Желейные анимации» убраны; движение как в iOS — в теме «iOS» (tools/ios/motion.*) ===== */
(()=>{
  const root=document.documentElement,K={lg:'kf_fxlg'};
  try{localStorage.removeItem('kf_fxjelly')}catch(e){}
  const get=k=>{if(!K[k])return false;try{return localStorage.getItem(K[k])==='1'}catch(e){return false}};
  const set=(k,v)=>{try{localStorage.setItem(K[k],v?'1':'0')}catch(e){}};
  const reduce=()=>!!(matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches);
  const sync=()=>{try{syncNav()}catch(e){}root.removeAttribute('data-jelly');for(const k of ['lg']){if(get(k)){if(!root.hasAttribute('data-'+k))root.setAttribute('data-'+k,'')}else root.removeAttribute('data-'+k)}lensTick()};

  /* ---- «линза» под активной вкладкой нижней панели ---- */
  let lp=null,lq=0;
  function lens(){
    lq=0;
    const nav=document.querySelector('nav.bar');if(!nav)return;
    let L=nav.querySelector('.fx-lens');
    if(!get('lg')){if(L)L.remove();nav.classList.remove('has-lens');lp=null;return}
    if(!L){L=document.createElement('i');L.className='fx-lens';L.setAttribute('aria-hidden','true');nav.insertBefore(L,nav.firstChild);nav.classList.add('has-lens');lp=null}
    const b=nav.querySelector('button.on:not(.plus)'),nr=nav.getBoundingClientRect();
    if(!b||!nr.width){L.style.opacity='0';return}
    const r=b.getBoundingClientRect();if(!r.width)return;
    const x=r.left-nr.left,y=r.top-nr.top,w=r.width,h=r.height;
    L.style.opacity='1';L.style.top=y+'px';L.style.height=h+'px';L.style.width=w+'px';L.style.transform='translateX('+x+'px)';
    if(lp&&Math.abs(lp.x-x)>2&&!reduce()&&L.animate){
      /* только transform (без width) — анимация идёт на композиторе и не дёргается от работы страницы */
      const jl=get('jelly'),x0=Math.min(lp.x,x),x1=Math.max(lp.x+lp.w,x+w);
      try{L.animate(jl?[
        {transform:'translateX('+lp.x+'px) scaleX('+(lp.w/w)+')'},
        {transform:'translateX('+x0+'px) scale('+((x1-x0)/w)+',.9)',offset:.35},
        {transform:'translateX('+x+'px) scale(1,1.04)',offset:.75},
        {transform:'translateX('+x+'px)'}]:[
        {transform:'translateX('+lp.x+'px) scaleX('+(lp.w/w)+')'},
        {transform:'translateX('+x+'px)'}],{duration:jl?520:380,easing:'cubic-bezier(.3,.9,.4,1)'})}catch(e){}
    }
    lp={x,w};
  }
  function lensTick(){if(!lq)lq=requestAnimationFrame(lens)}
  /* следим только за нижней панелью (а не за всем документом) — раньше каждое изменение класса где угодно запускало пересчёт линзы */
  const mo=new MutationObserver(lensTick),moApp=new MutationObserver(()=>hook());let navEl=null;
  function hook(){
    const n=document.querySelector('nav.bar');
    if(n!==navEl){navEl=n;mo.disconnect();if(n)mo.observe(n,{subtree:true,attributes:true,attributeFilter:['class','hidden']})}
    lensTick()}
  const watch=()=>{const a=document.getElementById('app');if(a){moApp.observe(a,{childList:true});hook()}else addEventListener('DOMContentLoaded',watch,{once:true})};
  watch();addEventListener('resize',lensTick);addEventListener('hashchange',lensTick);

  /* ---- желе: лёгкое сжатие при нажатии и пружина при отпускании (свойство scale не мешает transform) ---- */
  const SEL='button,.btn,.tab,.pill,.chip,.pal i,.crow,.grow,.post,.tcard,.sheet .row,.stI,.av[data-href]';
  let held=null;
  const down=e=>{
    if(!get('jelly')||reduce())return;const t=e.target.closest&&e.target.closest(SEL);if(!t||!t.animate||t.matches('.cz-grab'))return;
    release();const w=t.offsetWidth,k=w>240?.975:w>90?.955:.9;
    try{held={t,k,a:t.animate([{scale:1},{scale:k}],{duration:160,delay:w>240?60:0,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'})}}catch(x){held=null}
  };
  function release(){
    if(!held)return;const {t,k,a}=held;held=null;
    try{const now=getComputedStyle(t).scale;a.cancel();if(t.isConnected)t.animate([{scale:now==='none'?1:now},{scale:1}],{duration:500,easing:getComputedStyle(root).getPropertyValue('--jb').trim()||'ease-out'})}catch(x){}
  }
  addEventListener('pointerdown',down,true);
  for(const ev of ['pointerup','pointercancel','dragstart'])addEventListener(ev,release,{capture:true,passive:true});

  /* ---- желе: новое сообщение «выпрыгивает» (только пришедшие после открытия чата, не весь список) ---- */
  let settle=0;const bump=()=>{settle=performance.now()+1200};bump();addEventListener('hashchange',bump);
  new MutationObserver(ms=>{
    /* «выпрыгивает» только по-настоящему НОВОЕ сообщение: строка, которую перерисовали (статус, реакция) или просто переставили в списке,
       и пачка из нескольких строк сразу (перерисовка списка) не анимируются — иначе при отправке мигал весь чат */
    const rows=[];
    for(const m of ms)for(const n of m.addedNodes){
      if(n.nodeType!==1||!n.classList||!n.classList.contains('mrow'))continue;
      if(n._jl)continue;n._jl=1;if(!n._rp)rows.push(n)}
    if(!get('jelly')||reduce()||performance.now()<settle||rows.length>3)return;
    for(const n of rows){
      if(!n.animate||n.classList.contains('in'))continue;
      const me=n.classList.contains('me');
      try{n.animate([{opacity:0,scale:'.82',translate:'0 14px'},{opacity:1,scale:'1.03',translate:'0 -2px',offset:.6},{opacity:1,scale:'1',translate:'0 0'}],{duration:480,easing:'cubic-bezier(.3,.9,.4,1)'});n.style.transformOrigin=me?'100% 100%':'0 100%'}catch(x){}
    }
  }).observe(document.documentElement,{childList:true,subtree:true});


  /* ---- в шторках и меню текст не выделяется (после долгого нажатия палец оказывался на пункте меню и выделял его) ---- */
  const elOf=t=>t&&(t.nodeType===1?t:t.parentElement);
  const inSheet=t=>{const e=elOf(t);return !!(e&&e.closest&&e.closest('.sheet-bg')&&!e.closest('input,textarea,[contenteditable=""],[contenteditable="true"]'))};
  const editable=t=>{const e=elOf(t);return !!(e&&e.closest&&e.closest('input,textarea,[contenteditable=""],[contenteditable="true"],.cform .mtx'))};
  const inMsg=t=>{const e=elOf(t);return !!(e&&e.closest&&e.closest('.mrow .msg'))};
  addEventListener('selectstart',e=>{if(!editable(e.target)&&!inMsg(e.target))e.preventDefault()},true);
  addEventListener('copy',e=>{let a=null;try{const g=getSelection();a=g&&g.anchorNode}catch(x){}
    if(!editable(e.target)&&!editable(document.activeElement)&&!inMsg(a))e.preventDefault()},true);
  /* палец лежит прямо на буквах сообщения? тогда долгое нажатие — это выделение текста, а не меню */
  const SKIP='small,button,.mf,.vw,.mi,.mt,.rq,.pq,.lkc,.kn';
  window.onMsgGlyph=(t,x,y)=>{
    const m=elOf(t)&&elOf(t).closest&&elOf(t).closest('.mrow .msg');if(!m)return false;
    const w=document.createTreeWalker(m,NodeFilter.SHOW_TEXT,{acceptNode:n=>{if(!/\S/.test(n.nodeValue))return 3;const p=n.parentElement;return p&&p.closest(SKIP)?3:1}});
    const r=document.createRange();let n;
    while(n=w.nextNode()){r.selectNodeContents(n);for(const q of r.getClientRects())if(x>=q.left-3&&x<=q.right+3&&y>=q.top-3&&y<=q.bottom+3)return true}
    return false};
  addEventListener('contextmenu',e=>{if(inSheet(e.target))e.preventDefault()},true);

  /* ---- меню сообщения: как на видео ---- */
  let lastRow=null,lastT=0,C=null;
  const ctxOn=()=>true;
  const mem=e=>{const r=rowAt(e.target,e.touches?e.touches[0].clientY:e.clientY);if(r){lastRow=r;lastT=performance.now()}};
  for(const ev of ['touchstart','pointerdown','contextmenu'])addEventListener(ev,mem,true);
  const SPR=(CSS.supports('transition-timing-function','linear(0,1)'))?'linear(0.000,0.018,0.065,0.131,0.208,0.291,0.374,0.456,0.534,0.605,0.671,0.729,0.780,0.824,0.862,0.894,0.921,0.943,0.960,0.974,0.985,0.994,1.000,1.005,1.008,1.010,1.011,1.011,1.011,1.011,1.010,1.009,1.008,1.007,1.006,1.005,1.005,1.004,1.003,1.003,1.000)':'cubic-bezier(.3,.9,.35,1)';
  const endCtx=()=>{if(C){if(C.row)C.row.style.visibility='';C=null}};
  const BACK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  function ctxBuild(bg,sh,rx,row,second){
    const vw=innerWidth,vh=innerHeight,jel=root.dataset.theme==='ios'&&!reduce();
    const prev=second?C:null;if(second&&!prev)return;
    if(second)row=prev.row;
    let R;
    if(second)R=prev.R;else{const tr=row.style.transition;row.style.transition='none';row.classList.remove('lp');R=row.getBoundingClientRect();row.style.transition=tr}
    if(!second&&R.width<10)return;
    /* высокое сообщение (видео, большое фото, звонок): не копируем его и не поднимаем — меню висит по центру экрана, сообщение остаётся размытым под ним */
    const over=second?!!prev.over:R.height>vh*.42,Rh=over?0:R.height;
    bg.classList.add('fx-ctx');
    if(!second){rx.classList.add('fx-rx');bg.appendChild(rx)}
    sh.classList.add('fx-menu');if(second)sh.classList.add('fx-sub');
    const W=Math.min(250,vw-24);sh.style.cssText='width:'+W+'px;left:0;top:0';
    const rxH=rx?rx.offsetHeight:0,mH=sh.offsetHeight,GAP=8,mine=row.classList.contains('me');
    let top;
    if(!second&&rxH+mH+GAP*2+24>vh){bg.classList.remove('fx-ctx');sh.classList.remove('fx-menu');sh.style.cssText='';rx.classList.remove('fx-rx');const t0=sh.querySelector('.sh-m');sh.insertBefore(rx,t0?t0.nextSibling:sh.firstChild);return}
    if(second)top=prev.top;
    else{
      const min=over?12+rxH+GAP:64+rxH+GAP,max=vh-12-mH-GAP-Rh;
      if(max<min){ /* не помещается — обычная шторка */
        bg.classList.remove('fx-ctx');sh.classList.remove('fx-menu');sh.style.cssText='';rx.classList.remove('fx-rx');
        const t=sh.querySelector('.sh-m');sh.insertBefore(rx,t?t.nextSibling:sh.firstChild);return}
      top=over?Math.min(Math.max(Math.round((vh-(rxH+GAP*2+mH))/2)+rxH+GAP,min),max):Math.min(Math.max(R.top,min),max)}
    const place=w=>Math.max(10,Math.min(mine?R.right-w:R.left,vw-10-w));
    const mL=place(W),mT=top+Rh+GAP;sh.style.left=mL+'px';sh.style.top=mT+'px';sh.style.transformOrigin=(mine?'100% 0':'0 0');
    let rL=0,rT=0;
    if(rx){rL=place(rx.offsetWidth);rT=top-GAP-rxH;rx.style.left=rL+'px';rx.style.top=rT+'px';rx.style.transformOrigin=(mine?'100% 100%':'0 100%')}
    let clone=null;
    if(!over){clone=row.cloneNode(true);clone.classList.remove('lp','swp','sb');clone.removeAttribute('data-mid');
      clone.style.cssText='position:fixed;margin:0;pointer-events:none;z-index:1;visibility:visible;transform:none;max-width:none;box-sizing:border-box;left:'+R.left+'px;top:'+top+'px;width:'+R.width+'px;height:'+R.height+'px';
      bg.appendChild(clone);row.style.visibility='hidden'}
    let ghost=null;
    if(second&&prev.rxClone){ghost=prev.rxClone;ghost.classList.add('fx-ghost');bg.appendChild(ghost)}
    if(second){
      prev.chained=true;clearTimeout(prev.t);try{prev.real()}catch(e){}
      const back=document.createElement('div');back.className='row fx-back';back.setAttribute('data-i','-1');back.innerHTML=BACK+'<span class="t"><b>Назад</b></span>';
      sh.insertBefore(back,sh.firstChild);
      back.addEventListener('click',e=>{e.stopPropagation();const r=row,o=prev.openedAt;bg.onclick({target:bg});
        setTimeout(()=>{if(r.isConnected)r.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))},Math.max(300,950-(performance.now()-o)))},true)}
    const st=second?prev:{row,R,top,mH,over,rxClone:null,openedAt:performance.now(),chained:false};
    if(!second){C=st;if(rx){st.rxClone=rx.cloneNode(true);st.rxClone.style.cssText='position:fixed;margin:0;z-index:2;left:'+rL+'px;top:'+rT+'px;transform-origin:'+(mine?'100% 100%':'0 100%')}}
    st.mH=mH;st.bg=bg;
    /* появление */
    if(jel&&sh.animate){
      try{
        if(!second){
          const dy=R.top-top;
          if(clone)clone.animate([{transform:'translateY('+dy+'px) scale(1)'},{transform:'translateY('+(dy*-.05)+'px) scale(1.04)',offset:.55},{transform:'none'}],{duration:540,easing:SPR});
          rx.animate([{opacity:0,transform:'scale(.55) translateY(16px)'},{opacity:1,transform:'scale(1.04)',offset:.6},{opacity:1,transform:'none'}],{duration:520,delay:60,easing:SPR,fill:'backwards'});
          sh.animate([{opacity:0,transform:'scale(.45,.2)'},{opacity:1,transform:'scale(1.02,1.015)',offset:.6},{opacity:1,transform:'none'}],{duration:560,delay:30,easing:SPR,fill:'backwards'});
          [...sh.children].forEach((c,i)=>c.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:240,delay:150+i*18,easing:'ease-out',fill:'backwards'}))
        }else{
          sh.animate([{height:prev.prevH+'px'},{height:mH+'px'}],{duration:440,easing:SPR});
          [...sh.children].forEach((c,i)=>c.animate([{opacity:0,filter:'blur(4px)'},{opacity:1,filter:'blur(0)'}],{duration:260,delay:100+i*30,easing:'ease-out',fill:'backwards'}))
        }
      }catch(e){}
    }else if(sh.animate){try{sh.animate([{opacity:0},{opacity:1}],{duration:150,fill:'backwards'});if(rx)rx.animate([{opacity:0},{opacity:1}],{duration:150,fill:'backwards'})}catch(e){}}
    /* закрытие: плавно, сообщение возвращается на место */
    const real=bg.remove.bind(bg);st.real=real;
    bg.remove=()=>{
      if(bg._c)return;bg._c=1;
      if(!bg.animate){real();if(!st.chained)endCtx();return}
      try{
        bg.animate([{opacity:1},{opacity:0}],{duration:190,easing:'ease-in',fill:'forwards'});
        if(clone)clone.animate([{transform:'none'},{transform:'translateY('+(R.top-top)+'px)'}],{duration:190,easing:'ease-in-out',fill:'forwards'});
        sh.animate([{transform:'none'},{transform:'scale(.92)'}],{duration:190,fill:'forwards'});
        if(rx)rx.animate([{transform:'none'},{transform:'scale(.9)'}],{duration:190,fill:'forwards'})
      }catch(e){}
      st.t=setTimeout(()=>{real();if(!st.chained)endCtx()},200)};
    if(!second)st.prevH=mH;
  }
  function onSheet(bg){
    if(!ctxOn())return;
    const sh=bg.querySelector(':scope>.sheet');if(!sh)return;
    try{const g=getSelection();g&&g.removeAllRanges&&g.removeAllRanges()}catch(e){}
    const rx=sh.querySelector('.rxbar');
    if(rx){const row=lastRow&&lastRow.isConnected&&performance.now()-lastT<3000?lastRow:null;if(row){if(C)endCtx();ctxBuild(bg,sh,rx,row,false)}}
    else if(C&&C.bg&&C.bg._c&&!C.chained){
      const rows=[...sh.querySelectorAll('.row')];
      if(rows.length&&rows.length<=3&&rows.every(r=>r.classList.contains('bad'))){C.prevH=C.mH;ctxBuild(bg,sh,null,C.row,true)}}
  }
  new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1&&n.classList&&n.classList.contains('sheet-bg'))onSheet(n)}).observe(document.documentElement,{childList:true,subtree:true});


  /* ---- переходы между экранами как на видео: экран «вырастает» из нажатого элемента, при возврате схлопывается обратно; вкладки — кросс-фейд ---- */
  const wide=()=>matchMedia&&matchMedia('(min-width:1100px)').matches;
  const navOn=()=>get('jelly')&&!reduce()&&!wide();
  const syncNav=()=>root.classList.toggle('fx-nav',navOn());
  addEventListener('resize',syncNav);
  const TABS=new Set(['','feed','boards','chats','me','notif','saved','settings','music']);
  const parts=h=>h.replace(/^#\/?/,'').split('/');
  const isTab=h=>{const p=parts(h);return TABS.has(p[0])&&p.length<=1};
  let stack=[{h:location.hash||'#/'}],src=null,cur=null;
  addEventListener('pointerdown',e=>{
    const t=e.target&&e.target.closest&&e.target.closest('[data-href],a[href^="#"],.crow,.grow,.tcard,.post,.row');
    if(t&&!t.closest('.sheet,nav.bar')){const r=t.getBoundingClientRect();src={cx:r.left+r.width/2,cy:r.top+r.height/2,at:performance.now()}}
  },true);
  const EZ='cubic-bezier(.32,.72,0,1)';
  const SPRN=(typeof CSS!=='undefined'&&CSS.supports&&CSS.supports('transition-timing-function','linear(0,1)'))?'linear(0,.28 6%,.7 14%,.95 24%,1.025 34%,1.012 46%,.998 62%,1 100%)':'cubic-bezier(.2,.9,.3,1.06)';
  /* всё, что целиком за пределами экрана, заменяем пустой «распоркой» той же высоты: в ленте или чате были сотни лишних узлов */
  function prune(o,c,vr,d,fix){
    const oc=o.children,cc=c.children,n=oc.length;
    if(!n||n!==cc.length)return;
    if(o.scrollTop>0)fix.push([c,o.scrollTop]);
    const m=vr.height*.2,top=vr.top-m,bot=vr.bottom+m,rs=new Array(n);
    for(let i=0;i<n;i++)rs[i]=oc[i].getBoundingClientRect();
    for(let i=0;i<n;i++){
      const r=rs[i],k=cc[i];
      if(r.height>48&&(r.bottom<top||r.top>bot)){k.textContent='';k.style.cssText+=';height:'+r.height+'px;min-height:0;box-sizing:border-box;flex:none;overflow:hidden;visibility:hidden'}
      else if(d<6&&r.bottom>=top&&r.top<=bot&&oc[i].children.length)prune(oc[i],k,vr,d+1,fix)}
  }
  function snapshot(v,vr){
    const st=v.scrollTop,c=v.cloneNode(true),fix=[];
    try{prune(v,c,vr,0,fix)}catch(e){}
    c.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));
    c.querySelectorAll('audio,video,iframe').forEach(n=>n.remove());
    c.classList.remove('enter');
    c.style.cssText=v.style.cssText+';position:absolute;left:0;top:0;width:100%;height:100%;margin:0;animation:none;pointer-events:none';
    const o=document.createElement('div');o.className='fx-nav-ov';
    o.style.cssText='position:fixed;left:'+vr.left+'px;top:'+vr.top+'px;width:'+vr.width+'px;height:'+vr.height+'px;overflow:hidden;pointer-events:none;background:var(--bg);z-index:30;transform-origin:50% 50%;will-change:transform';
    o.appendChild(c);document.body.appendChild(o);c.scrollTop=st;fix.forEach(f=>{try{f[0].scrollTop=f[1]}catch(e){}});return o;
  }
  function endNav(){
    if(!cur)return;const c=cur;cur=null;
    c.els.forEach(n=>{try{n.remove()}catch(e){}});
    try{c.v.getAnimations().forEach(a=>a.cancel())}catch(e){}c.v.style.zIndex='';
  }
  function play(kind,rect){
    const v=document.getElementById('view');
    if(!v||!document.getElementById('nav')||!v.animate)return;
    const vr=v.getBoundingClientRect();if(!vr.width||!vr.height)return;
    endNav();
    const W=vr.width,H=vr.height,vcx=vr.left+W/2,vcy=vr.top+H/2;
    const ov=snapshot(v,vr),els=[ov],anims=[];
    cur={v,els,k:kind,t0:performance.now()};
    const dim=document.createElement('div');dim.className='fx-nav-dim';
    dim.style.cssText='position:fixed;inset:0;background:#000;pointer-events:none;z-index:25;opacity:0';
    document.body.appendChild(dim);els.push(dim);
    const cx=rect?rect.cx:vcx,cy=rect?rect.cy:vcy+H*.12,S=.3;
    const dx=cx-vcx,dy=cy-vcy,R=Math.round(30/S);
    try{
      if(kind==='push'){
        ov.style.zIndex=20;v.style.zIndex=30;
        anims.push(ov.animate([{transform:'scale(1)'},{transform:'scale(.94)'}],{duration:520,easing:EZ,fill:'forwards'}));
        anims.push(dim.animate([{opacity:0},{opacity:.5}],{duration:520,easing:EZ,fill:'forwards'}));
        anims.push(v.animate([
          {transform:'translate('+dx+'px,'+dy+'px) scale('+S+')',opacity:0},
          {opacity:1,offset:.18},
          {transform:'none',opacity:1}],{duration:620,easing:SPRN}));
      }else if(kind==='pop'){
        const ex=W*.3,ey=-H*.03;
        anims.push(dim.animate([{opacity:.5},{opacity:0}],{duration:560,easing:EZ,fill:'forwards'}));
        anims.push(v.animate([{transform:'scale(.94)'},{transform:'none'}],{duration:560,easing:EZ}));
        anims.push(ov.animate([
          {transform:'none',opacity:1},
          {transform:'translate('+ex+'px,'+ey+'px) scale(.42)',opacity:1,offset:.45},
          {transform:'translate('+dx+'px,'+dy+'px) scale('+S+')',opacity:0}],{duration:620,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'}));
      }else{
        anims.push(ov.animate([{opacity:1,transform:'none'},{opacity:0,transform:'scale(.985)'}],{duration:240,easing:'ease-out',fill:'forwards'}));
        anims.push(v.animate([{opacity:0,transform:'scale(.97)'},{opacity:1,transform:'none'}],{duration:480,easing:SPRN}));
      }
    }catch(e){endNav();return}
    const me=cur;
    Promise.all(anims.map(a=>a.finished.catch(()=>0))).then(()=>{if(cur===me)endNav()});
    setTimeout(()=>{if(cur===me)endNav()},1200);
  }
  /* render() ждёт, пока экран «въедет» (не дольше ~380 мс от старта), и только потом вставляет тяжёлый чат — иначе вёрстка сотни сообщений рвёт анимацию */
  function navSettle(){const c=cur;if(!c||c.k!=='push')return Promise.resolve();const left=Math.max(0,380-(performance.now()-c.t0));return left?new Promise(r=>setTimeout(r,left)):Promise.resolve()}
  /* заранее готовим обои чата (фото из IndexedDB, картинка канала) в момент касания строки чата */
  addEventListener('pointerdown',e=>{
    if(typeof CS==='undefined'||!CS.warm)return;
    const t=e.target&&e.target.closest&&e.target.closest('[data-href^="#/c/"],[data-href^="#/g/"]');if(!t)return;
    const m=/^#\/([cg])\/(\d+)/.exec(t.getAttribute('data-href')||'');if(m)CS.warm((m[1]==='g'?'g':'d')+(+m[2]),m[1]==='g'?+m[2]:0)},true);
  function onNav(){
    const h=location.hash||'#/',prev=stack[stack.length-1];
    if(!prev||prev.h===h)return;
    let kind,rect=null;
    const i=stack.map(x=>x.h).lastIndexOf(h);
    if(i>=0&&i<stack.length-1){kind='pop';rect=prev.rect||null;stack.length=i+1}
    else if(isTab(h)&&isTab(prev.h)){kind='tab';stack=[{h}]}
    else{kind='push';const f=src&&performance.now()-src.at<1500?src:null;rect=f;stack.push({h,rect:f});if(stack.length>30)stack.shift()}
    src=null;
    if(navOn())play(kind,rect);
  }
  addEventListener('hashchange',onNav,true);   // capture: срабатывает ДО render(), пока старый экран ещё на месте

  /* ---- панель в настройках ---- */
  function panel(){
    const row=(id,t,s,on)=>`<div class="grow glass fx-row" id="${id}" style="margin:0 0 10px" role="switch" aria-checked="${on}" tabindex="0"><span class="t"><b>${t}</b><small>${s}</small></span><i class="sw ${on?'on':''}"></i></div>`;
    return `<label class="lbl" style="margin-top:22px">Эффекты</label>`
      +row('fxLg','Жидкое стекло','Прозрачные панели и шторки с размытием, скользящая «линза» на вкладках',get('lg'));
  }
  function bind(el){
    for(const [id,k] of [['#fxLg','lg']]){
      const n=el.querySelector(id);if(!n)continue;
      const tg=()=>{const v=!get(k);set(k,v);sync();n.setAttribute('aria-checked',v);const sw=n.querySelector('.sw');if(sw)sw.classList.toggle('on',v)};
      n.onclick=tg;n.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();tg()}}
    }
  }
  /* ---- «резинка» на краю чата (как в Telegram для Android): тянем дальше конца переписки — сообщения чуть смещаются вслед за пальцем
     с затуханием, отпустили — быстро возвращаются на место. Работает во всех чатах (личные, группы, каналы, поддержка) — у всех один .chat-log ---- */
  (()=>{
    let log=null,sx=0,sy=0,py=0,vert=null,mode=0,pull=0,tm=0;
    const MAX=18,off=d=>MAX*(1-Math.exp(-d/70));
    const clear=()=>{clearTimeout(tm);if(log){log.classList.remove('ov','ov-back');log.style.removeProperty('--ovy')}};
    const done=()=>{const l=log;log=null;if(!l||!l.classList.contains('ov'))return;
      l.classList.add('ov-back');l.style.setProperty('--ovy','0px');
      tm=setTimeout(()=>{l.classList.remove('ov','ov-back');l.style.removeProperty('--ovy')},460)};
    addEventListener('touchstart',e=>{
      const t=e.target&&e.target.closest&&e.target.closest('.chat-log');
      if(log&&log!==t)clear();
      if(!t||e.touches.length!==1||reduce()){log=null;return}
      if(log===t)clear();log=t;
      sx=e.touches[0].clientX;sy=py=e.touches[0].clientY;vert=null;mode=0;pull=0},{passive:true,capture:true});
    addEventListener('touchmove',e=>{
      if(!log)return;
      if(e.touches.length!==1){done();return}
      const x=e.touches[0].clientX,y=e.touches[0].clientY,dy=y-py;py=y;
      if(vert===null&&(Math.abs(x-sx)>6||Math.abs(y-sy)>6))vert=Math.abs(y-sy)>Math.abs(x-sx);
      if(vert===false)return;                                   // горизонтальный жест (свайп «ответить») не трогаем
      const atB=log.scrollHeight-log.scrollTop-log.clientHeight<=1,atT=log.scrollTop<=0;
      if(!mode){if(atB&&dy<0)mode=1;else if(atT&&dy>0)mode=-1;else return}
      pull+=mode===1?-dy:dy;
      if(pull<=0){pull=0;mode=0}
      log.classList.add('ov');log.style.setProperty('--ovy',(-mode*off(pull)).toFixed(1)+'px')},{passive:true,capture:true});
    for(const ev of ['touchend','touchcancel'])addEventListener(ev,()=>done(),{passive:true,capture:true});
  })();

  window.FX={panel,bind,sync,get,settle:navSettle};
  sync();
})();
