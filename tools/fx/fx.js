
/* ===== FX: ползунки «Жидкое стекло» и «Желейные анимации» (Настройки → Эффекты) ===== */
(()=>{
  const root=document.documentElement,K={lg:'kf_fxlg',jelly:'kf_fxjelly'};
  const get=k=>{try{return localStorage.getItem(K[k])==='1'}catch(e){return false}};
  const set=(k,v)=>{try{localStorage.setItem(K[k],v?'1':'0')}catch(e){}};
  const reduce=()=>!!(matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches);
  const sync=()=>{for(const k of ['lg','jelly']){if(get(k)){if(!root.hasAttribute('data-'+k))root.setAttribute('data-'+k,'')}else root.removeAttribute('data-'+k)}lensTick()};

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
    if(lp&&Math.abs(lp.x-x)>2&&get('jelly')&&!reduce()&&L.animate){
      const x0=Math.min(lp.x,x),x1=Math.max(lp.x+lp.w,x+w),mx=(lp.x+x)/2;
      try{L.animate([
        {transform:'translateX('+lp.x+'px)',width:lp.w+'px'},
        {transform:'translateX('+x0+'px) scale(1,.9)',width:(x1-x0)+'px',offset:.35},
        {transform:'translateX('+x+'px) scale(1,1.04)',width:w+'px',offset:.75},
        {transform:'translateX('+x+'px)',width:w+'px'}],{duration:520,easing:'cubic-bezier(.3,.9,.4,1)'})}catch(e){}
    }
    lp={x,w};
  }
  function lensTick(){if(!lq)lq=requestAnimationFrame(lens)}
  const mo=new MutationObserver(lensTick);
  const watch=()=>{if(document.body){mo.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden']});lensTick()}else addEventListener('DOMContentLoaded',watch,{once:true})};
  watch();addEventListener('resize',lensTick);addEventListener('hashchange',lensTick);

  /* ---- желе: лёгкое сжатие при нажатии и пружина при отпускании (свойство scale не мешает transform) ---- */
  const SEL='nav.bar button,.ib,.btn,.tab,.pill,.chip,.tchip,.rxbar button,.pal i,.sps button';
  let held=null;
  const down=e=>{
    if(!get('jelly')||reduce())return;const t=e.target.closest&&e.target.closest(SEL);if(!t||!t.animate)return;
    release();try{held={t,a:t.animate([{scale:'1'},{scale:'.92'}],{duration:110,easing:'ease-out',fill:'forwards'})}}catch(x){held=null}
  };
  function release(){
    if(!held)return;const {t,a}=held;held=null;
    try{a.cancel();if(t.isConnected)t.animate([{scale:'.92'},{scale:'1.06',offset:.4},{scale:'.985',offset:.7},{scale:'1'}],{duration:460,easing:'ease-out'})}catch(x){}
  }
  addEventListener('pointerdown',down,true);
  for(const ev of ['pointerup','pointercancel','dragstart'])addEventListener(ev,release,{capture:true,passive:true});

  /* ---- желе: новое сообщение «выпрыгивает» (только пришедшие после открытия чата, не весь список) ---- */
  let settle=0;const bump=()=>{settle=performance.now()+1200};bump();addEventListener('hashchange',bump);
  new MutationObserver(ms=>{
    if(!get('jelly')||reduce()||performance.now()<settle)return;
    for(const m of ms)for(const n of m.addedNodes){
      if(n.nodeType!==1||!n.classList||!n.classList.contains('mrow')||!n.animate)continue;
      const me=n.classList.contains('me');
      try{n.animate([{opacity:0,scale:'.82',translate:'0 14px'},{opacity:1,scale:'1.03',translate:'0 -2px',offset:.6},{opacity:1,scale:'1',translate:'0 0'}],{duration:480,easing:'cubic-bezier(.3,.9,.4,1)'});n.style.transformOrigin=me?'100% 100%':'0 100%'}catch(x){}
    }
  }).observe(document.documentElement,{childList:true,subtree:true});


  /* ---- меню сообщения: как на видео ---- */
  let lastRow=null,lastT=0,C=null;
  const ctxOn=()=>get('lg')||get('jelly');
  const mem=e=>{const r=e.target&&e.target.closest&&e.target.closest('.mrow[data-mid]');if(r){lastRow=r;lastT=performance.now()}};
  for(const ev of ['touchstart','pointerdown','contextmenu'])addEventListener(ev,mem,true);
  const SPR='cubic-bezier(.3,.9,.35,1)';
  const endCtx=()=>{if(C){if(C.row)C.row.style.visibility='';C=null}};
  const BACK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  function ctxBuild(bg,sh,rx,row,second){
    const vw=innerWidth,vh=innerHeight,jel=get('jelly')&&!reduce();
    const prev=second?C:null;if(second&&!prev)return;
    if(second)row=prev.row;
    let R;
    if(second)R=prev.R;else{const tr=row.style.transition;row.style.transition='none';row.classList.remove('lp');R=row.getBoundingClientRect();row.style.transition=tr}
    if(!second&&(R.height>vh*.42||R.width<10))return;
    bg.classList.add('fx-ctx');
    if(!second){rx.classList.add('fx-rx');bg.appendChild(rx)}
    sh.classList.add('fx-menu');if(second)sh.classList.add('fx-sub');
    const W=Math.min(250,vw-24);sh.style.cssText='width:'+W+'px;left:0;top:0';
    const rxH=rx?rx.offsetHeight:0,mH=sh.offsetHeight,GAP=8,mine=row.classList.contains('me');
    let top;
    if(second)top=prev.top;
    else{
      const min=64+rxH+GAP,max=vh-12-mH-GAP-R.height;
      if(max<min){ /* не помещается — обычная шторка */
        bg.classList.remove('fx-ctx');sh.classList.remove('fx-menu');sh.style.cssText='';rx.classList.remove('fx-rx');
        const t=sh.querySelector('.sh-m');sh.insertBefore(rx,t?t.nextSibling:sh.firstChild);return}
      top=Math.min(Math.max(R.top,min),max)}
    const place=w=>Math.max(10,Math.min(mine?R.right-w:R.left,vw-10-w));
    const mL=place(W),mT=top+R.height+GAP;sh.style.left=mL+'px';sh.style.top=mT+'px';sh.style.transformOrigin=(mine?'100% 0':'0 0');
    let rL=0,rT=0;
    if(rx){rL=place(rx.offsetWidth);rT=top-GAP-rxH;rx.style.left=rL+'px';rx.style.top=rT+'px';rx.style.transformOrigin=(mine?'100% 100%':'0 100%')}
    const clone=row.cloneNode(true);clone.classList.remove('lp','swp','sb');clone.removeAttribute('data-mid');
    clone.style.cssText='position:fixed;margin:0;pointer-events:none;z-index:1;visibility:visible;transform:none;max-width:none;box-sizing:border-box;left:'+R.left+'px;top:'+top+'px;width:'+R.width+'px;height:'+R.height+'px';
    bg.appendChild(clone);row.style.visibility='hidden';
    let ghost=null;
    if(second&&prev.rxClone){ghost=prev.rxClone;ghost.classList.add('fx-ghost');bg.appendChild(ghost)}
    if(second){
      prev.chained=true;clearTimeout(prev.t);try{prev.real()}catch(e){}
      const back=document.createElement('div');back.className='row fx-back';back.setAttribute('data-i','-1');back.innerHTML=BACK+'<span class="t"><b>Назад</b></span>';
      sh.insertBefore(back,sh.firstChild);
      back.addEventListener('click',e=>{e.stopPropagation();const r=row,o=prev.openedAt;bg.onclick({target:bg});
        setTimeout(()=>{if(r.isConnected)r.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))},Math.max(300,950-(performance.now()-o)))},true)}
    const st=second?prev:{row,R,top,mH,rxClone:null,openedAt:performance.now(),chained:false};
    if(!second){C=st;if(rx){st.rxClone=rx.cloneNode(true);st.rxClone.style.cssText='position:fixed;margin:0;z-index:2;left:'+rL+'px;top:'+rT+'px;transform-origin:'+(mine?'100% 100%':'0 100%')}}
    st.mH=mH;st.bg=bg;
    /* появление */
    if(jel&&sh.animate){
      try{
        if(!second){
          const dy=R.top-top;
          clone.animate([{transform:'translateY('+dy+'px) scale(1)'},{transform:'translateY('+(dy*-.05)+'px) scale(1.04)',offset:.55},{transform:'none'}],{duration:540,easing:SPR});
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
        clone.animate([{transform:'none'},{transform:'translateY('+(R.top-top)+'px)'}],{duration:190,easing:'ease-in-out',fill:'forwards'});
        sh.animate([{transform:'none'},{transform:'scale(.92)'}],{duration:190,fill:'forwards'});
        if(rx)rx.animate([{transform:'none'},{transform:'scale(.9)'}],{duration:190,fill:'forwards'})
      }catch(e){}
      st.t=setTimeout(()=>{real();if(!st.chained)endCtx()},200)};
    if(!second)st.prevH=mH;
  }
  function onSheet(bg){
    if(!ctxOn())return;
    const sh=bg.querySelector(':scope>.sheet');if(!sh)return;
    const rx=sh.querySelector('.rxbar');
    if(rx){const row=lastRow&&lastRow.isConnected&&performance.now()-lastT<3000?lastRow:null;if(row){if(C)endCtx();ctxBuild(bg,sh,rx,row,false)}}
    else if(C&&C.bg&&C.bg._c&&!C.chained){
      const rows=[...sh.querySelectorAll('.row')];
      if(rows.length&&rows.length<=3&&rows.every(r=>r.classList.contains('bad'))){C.prevH=C.mH;ctxBuild(bg,sh,null,C.row,true)}}
  }
  new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1&&n.classList&&n.classList.contains('sheet-bg'))onSheet(n)}).observe(document.documentElement,{childList:true,subtree:true});

  /* ---- панель в настройках ---- */
  function panel(){
    const row=(id,t,s,on)=>`<div class="grow glass fx-row" id="${id}" style="margin:0 0 10px" role="switch" aria-checked="${on}" tabindex="0"><span class="t"><b>${t}</b><small>${s}</small></span><i class="sw ${on?'on':''}"></i></div>`;
    return `<label class="lbl" style="margin-top:22px">Эффекты</label>`
      +row('fxLg','Жидкое стекло','Прозрачные панели и шторки с размытием, скользящая «линза» на вкладках',get('lg'))
      +row('fxJelly','Желейные анимации','Нажатия пружинят, шторки и сообщения выпрыгивают с отскоком',get('jelly'));
  }
  function bind(el){
    for(const [id,k] of [['#fxLg','lg'],['#fxJelly','jelly']]){
      const n=el.querySelector(id);if(!n)continue;
      const tg=()=>{const v=!get(k);set(k,v);sync();n.setAttribute('aria-checked',v);const sw=n.querySelector('.sw');if(sw)sw.classList.toggle('on',v)};
      n.onclick=tg;n.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();tg()}}
    }
  }
  window.FX={panel,bind,sync,get};
  sync();
})();
