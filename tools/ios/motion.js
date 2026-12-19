/* ===== BAZAR · тема «iOS» — движение как в системе (стили: motion.css) =====
   • push / pop-переходы UINavigationController: новый экран выезжает справа, прежний уезжает влево на 30% и темнеет,
     у движущегося экрана — мягкая тень по кромке; «назад» — зеркально. Кривая (.32,.72,0,1) — та самая, что у iOS;
   • свайп от левого края «живой»: под пальцем виден предыдущий экран, он едет с параллаксом и светлеет (хуки из ios.js);
   • резиновая оттяжка на краях списка (как rubber-band в iOS) и плавный возврат.
   Всё только при data-theme="ios", не на широком экране и не при «уменьшении движения». Подключается: inc:ios/motion.js
   Стабильность кадров: во время движения слои заранее выносятся на GPU (will-change только на время перехода), записи стилей жеста
   склеиваются в один requestAnimationFrame, «блокирующий» touchmove вешается только на жест, который реально может понадобиться,
   а бесконечные декоративные анимации на главном потоке на это время ставятся на паузу (html.ios-mv, см. motion.css). */
(()=>{
  const root=document.documentElement,rm=matchMedia('(prefers-reduced-motion:reduce)');
  const on=()=>root.dataset.theme==='ios'&&!rm.matches;
  const wide=()=>matchMedia('(min-width:1100px)').matches;
  const EZ='cubic-bezier(.32,.72,0,1)',PAR=.3,DIM=.16,DUR=720;
  /* настоящие пружины: z — «вязкость» (0.64 — заметное желе, 0.8 — лёгкий перелёт 1.5%, 0.9 — почти без него). Время нормировано, длительность задаёт анимация */
  const SPOK=!!(window.CSS&&CSS.supports&&CSS.supports('animation-timing-function','linear(0,1)'));
  const spring=(z,n=44)=>{if(!SPOK)return EZ;const w=4.6/z,wd=w*Math.sqrt(1-z*z),a=[];
    for(let i=0;i<=n;i++){const t=i/n;a.push(i===n?1:+(1-Math.exp(-z*w*t)*(Math.cos(wd*t)+z*w/wd*Math.sin(wd*t))).toFixed(4))}return 'linear('+a.join(',')+')'};
  const SP_IN=spring(.8),SP_SOFT=spring(.9),SP_JELLY=spring(.64);
  const Z={under:14,dim:16,edge:17,over:18,top:19};      // нижняя панель (nav.bar) имеет z-index 20 — остаётся над переходом
  const view=()=>document.getElementById('view');
  let cur=null,trail=[],skip=false,skipT=0,last=location.hash||'#/',moT=0,drag=null;

  const moOn=ms=>{root.classList.add('ios-mo');clearTimeout(moT);moT=setTimeout(()=>root.classList.remove('ios-mo'),ms)};
  const moOff=()=>{clearTimeout(moT);root.classList.remove('ios-mo')};
  /* ios-mv — только пока экран реально едет (переход или жест): на это время декоративные бесконечные анимации на паузе */
  let mvT=0;
  const mvOn=ms=>{root.classList.add('ios-mv');clearTimeout(mvT);mvT=setTimeout(()=>root.classList.remove('ios-mv'),ms)};
  const mvOff=()=>{clearTimeout(mvT);root.classList.remove('ios-mv')};

  /* ---------- снимок экрана (всё, что за пределами видимости, заменяем «распорками» — в ленте и чате сотни узлов) ---------- */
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
    c.style.cssText=v.style.cssText+';position:absolute;left:0;top:0;width:100%;height:100%;margin:0;animation:none;pointer-events:none;transform:none;box-shadow:none;z-index:auto';
    const o=document.createElement('div');o.className='ios-nav-ov';
    o.style.cssText='position:fixed;left:'+vr.left+'px;top:'+vr.top+'px;width:'+vr.width+'px;height:'+vr.height+'px;overflow:hidden;pointer-events:none;background:var(--bg);will-change:transform';
    o.appendChild(c);o._c=c;o._st=st;o._fix=fix;o._vr=vr;
    return o;
  }
  const mount=o=>{document.body.appendChild(o);o._c.scrollTop=o._st;o._fix.forEach(f=>{try{f[0].scrollTop=f[1]}catch(e){}})};
  function layers(vr,dx){
    const dim=document.createElement('div');dim.className='ios-nav-dim';
    dim.style.cssText='position:fixed;left:'+vr.left+'px;top:'+vr.top+'px;width:'+vr.width+'px;height:'+vr.height+'px;background:#000;opacity:0;pointer-events:none;z-index:'+Z.dim;
    const edge=document.createElement('div');edge.className='ios-nav-edge';
    edge.style.cssText='position:fixed;left:'+(vr.left-32)+'px;top:'+vr.top+'px;width:32px;height:'+vr.height+'px;pointer-events:none;z-index:'+Z.edge+';background:linear-gradient(to left,rgba(0,0,0,.2),rgba(0,0,0,.07) 45%,rgba(0,0,0,0));will-change:transform;transform:translateX('+dx+'px)';
    document.body.append(dim,edge);return{dim,edge}
  }

  /* ---------- завершение перехода ---------- */
  function finish(c,keep){
    if(!c||c.done)return;c.done=true;if(cur===c)cur=null;
    clearTimeout(c.t);clearTimeout(c.w);clearTimeout(c.rrT);try{c.mo&&c.mo.disconnect()}catch(e){}
    if(c.rr)c.rr();                       // вдруг кто-то ещё ждёт settle() — не оставляем его висеть
    mvOff();
    for(const a of c.anims||[]){try{a.cancel()}catch(e){}}
    const v=c.v;if(v){try{v.getAnimations().forEach(a=>a.cancel())}catch(e){}v.style.zIndex=c.z0;v.style.background=c.bg0;v.style.willChange=c.ww0||''}
    for(const n of [c.dim,c.edge])if(n)try{n.remove()}catch(e){}
    if(c.ov){try{c.ov.remove()}catch(e){}
      if(keep){c.ov.style.transform='';c.ov.style.zIndex='';c.ov.style.transition='';trail.push({from:c.from,to:c.to,el:c.ov});if(trail.length>4)trail.shift()}}
  }

  /* ---------- сам переход ---------- */
  function run(c){
    c.started=true;clearTimeout(c.t);
    const v=view();if(!v||v!==c.v||!v.isConnected||!v.animate){moOff();finish(c);return}
    const W=c.vr.width,o={duration:DUR,easing:EZ,fill:'forwards'},A=c.anims=[];
    const {dim,edge}=layers(c.vr,c.kind==='push'?W:0);c.dim=dim;c.edge=edge;
    v.style.background='var(--bg)';
    v.style.willChange='transform';dim.style.willChange='opacity';   // слои создаются до первого кадра, а не посреди движения
    moOn(DUR+1100);mvOn(DUR+250);
    c.rrT=setTimeout(c.rr,Math.round(DUR*.52));                      // к этому моменту пружина прошла ~90%: тяжёлое можно вставлять (см. settle)
    try{
      if(c.kind==='push'){
        c.ov.style.zIndex=Z.under;v.style.zIndex=Z.over;
        A.push(c.ov.animate([{transform:'none'},{transform:'translateX('+(-W*PAR)+'px)'}],{...o,easing:SP_SOFT}));
        A.push(dim.animate([{opacity:0},{opacity:DIM}],{...o,easing:EZ}));
        A.push(edge.animate([{transform:'translateX('+W+'px)'},{transform:'translateX(0)'}],{...o,easing:SP_IN}));
        A.push(v.animate([{transform:'translateX('+W+'px)'},{transform:'none'}],{duration:DUR,easing:SP_IN}));
      }else{
        v.style.zIndex=Z.under;c.ov.style.zIndex=Z.over;
        A.push(v.animate([{transform:'translateX('+(-W*PAR)+'px)'},{transform:'none'}],{duration:DUR,easing:SP_SOFT}));
        A.push(dim.animate([{opacity:DIM},{opacity:0}],{...o,easing:EZ}));
        A.push(edge.animate([{transform:'translateX(0)'},{transform:'translateX('+W+'px)'}],{...o,easing:EZ}));
        A.push(c.ov.animate([{transform:'none'},{transform:'translateX('+W+'px)'}],{...o,easing:EZ,duration:DUR-120}));
      }
    }catch(e){moOff();finish(c);return}
    Promise.all(A.map(a=>a.finished.catch(()=>0))).then(()=>finish(c,c.kind==='push'));
    c.t=setTimeout(()=>finish(c,c.kind==='push'),DUR+900);
  }
  function begin(kind,from,to){
    const v=view();if(!v||!v.animate)return;
    if(cur)finish(cur);
    const vr=v.getBoundingClientRect();if(!vr.width||!vr.height)return;
    const ov=snapshot(v,vr);ov.style.zIndex=kind==='push'?Z.under:Z.over;mount(ov);
    const c=cur={kind,from,to,v,vr,ov,started:false,z0:v.style.zIndex,bg0:v.style.background,ww0:v.style.willChange};
    c.ready=new Promise(r=>{c.rr=r});
    moOn(1500);
    /* ждём настоящий контент: render() сразу кладёт спиннер, а через мгновение — страницу. Если страница не успела за 200 мс — едем со спиннером */
    const spinOnly=()=>v.children.length===1&&(v.firstElementChild.classList.contains('spin'));
    c.mo=new MutationObserver(()=>{
      if(c.started)return;
      if(spinOnly()){if(!c.w)c.w=setTimeout(()=>{if(!c.started)run(c)},200);return}
      clearTimeout(c.w);c.mo.disconnect();run(c)});
    c.mo.observe(v,{childList:true});
    c.t=setTimeout(()=>{if(!c.started){moOff();finish(c)}},1400);
  }

  addEventListener('hashchange',()=>{
    const h=location.hash||'#/',prev=last;last=h;
    if(skip){skip=false;const i=trail.map(t=>t.to).lastIndexOf(prev);if(i>=0)trail.length=i;return}
    if(!on()||wide()||document.hidden||!document.getElementById('nav')){trail=[];return}
    const d=root.dataset.iosDir;
    if(d!=='push'&&d!=='back'){trail=[];return}
    if(d==='back'){const i=trail.map(t=>t.to).lastIndexOf(prev);if(i>=0)trail.length=i;else trail=[]}
    begin(d,prev,h);
  },true);

  /* ---------- живой свайп «назад»: предыдущий экран под пальцем (вызывается из ios.js) ---------- */
  window.IOSMO={
    begin(){
      const t=trail[trail.length-1],v=view();
      if(!on()||wide()||!t||!v||t.to!==(location.hash||'#/'))return false;
      const vr=v.getBoundingClientRect();
      if(Math.abs(t.el._vr.width-vr.width)>2||Math.abs(t.el._vr.height-vr.height)>2)return false;
      if(cur)finish(cur);
      mvOn(4000);                       // после finish(): он сам снимает флаг движения
      const ov=t.el;ov.style.transition='none';ov.style.zIndex=Z.under;ov.style.transform='translateX('+(-vr.width*PAR)+'px)';mount(ov);
      const L=layers(vr,0);L.dim.style.opacity=DIM;
      drag={t,ov,v,W:vr.width,dim:L.dim,edge:L.edge,z0:v.style.zIndex,bg0:v.style.background};
      v.style.zIndex=Z.over;v.style.background='var(--bg)';
      return true;
    },
    drag(dx){
      const d=drag;if(!d)return;const p=Math.min(1,Math.max(0,dx/d.W));d.p=p;
      d.ov.style.transform='translateX('+(-d.W*PAR*(1-p))+'px)';
      d.dim.style.opacity=(DIM*(1-p)).toFixed(3);
      d.edge.style.transform='translateX('+dx+'px)';
    },
    p:0,
    /* render() вызывает это перед вставкой тяжёлого экрана (чат): ждём, пока push-переход почти доехал (~52% времени), и только потом
       кладём в DOM сотни сообщений — раньше их вёрстка попадала в середину анимации и рвала её. Если перехода нет — не ждём вообще */
    settle(){const c=cur;return c&&c.kind==='push'&&c.started&&!c.done?c.ready:Promise.resolve()},
    spring(v,dx){                      // отпустили раньше порога: экран пружинит на место с лёгким желе
      try{v.animate([{transform:'translateX('+dx+'px)'},{transform:'none'}],{duration:760,easing:SP_JELLY})}catch(e){}
    },
    end(commit,snap){
      if(commit){skip=true;clearTimeout(skipT);skipT=setTimeout(()=>{skip=false},2200)}
      const d=drag;drag=null;if(!d)return;
      mvOn(commit?2600:1000);
      const p=d.p||0,W=d.W,dx=p*W;
      if(commit){
        moOn(2800);
        const t=' .36s '+EZ;d.ov.style.transition='transform'+t;d.dim.style.transition='opacity'+t;d.edge.style.transition='transform'+t;
        d.ov.style.transform='none';d.dim.style.opacity=0;d.edge.style.transform='translateX('+W+'px)';
        /* когда ios.js уберёт уехавший экран и вызовет history.back(), прежний экран уже на месте — закрываем им «дырку» до перерисовки */
        setTimeout(()=>{d.ov.style.zIndex=Z.top},300);
        const clean=()=>{
          clearTimeout(d.tm);try{d.mo.disconnect()}catch(e){}
          requestAnimationFrame(()=>{d.ov.remove();d.dim.remove();d.edge.remove();d.v.style.zIndex=d.z0;d.v.style.background=d.bg0;mvOff();setTimeout(moOff,200)})};
        d.mo=new MutationObserver(()=>{if(d.v.children.length===1&&d.v.firstElementChild.classList.contains('spin'))return;clean()});
        setTimeout(()=>d.mo.observe(d.v,{childList:true}),300);
        d.tm=setTimeout(clean,2000);
      }else{
        const o={duration:760,easing:SP_JELLY,fill:'forwards'};
        try{
          d.ov.animate([{transform:'translateX('+(-W*PAR*(1-p))+'px)'},{transform:'translateX('+(-W*PAR)+'px)'}],o);
          d.dim.animate([{opacity:DIM*(1-p)},{opacity:DIM}],{...o,easing:EZ});
          d.edge.animate([{transform:'translateX('+dx+'px)'},{transform:'translateX(0)'}],o);
        }catch(e){}
        d.ov.style.transform='translateX('+(-W*PAR)+'px)';d.dim.style.opacity=DIM;d.edge.style.transform='translateX(0)';
        setTimeout(()=>{d.ov.getAnimations().forEach(a=>a.cancel());d.ov.remove();d.ov.style.transition='';d.dim.remove();d.edge.remove();d.v.style.zIndex=d.z0;d.v.style.background=d.bg0;mvOff()},800);
      }
    }
  };

  /* ---------- резиновая оттяжка на краях прокрутки ----------
     • «блокирующий» (passive:false) touchmove вешается ТОЛЬКО на касание, начатое у верхнего/нижнего края списка, и снимается в конце жеста.
       Раньше он висел на window всегда — а значит каждое касание, даже обычная прокрутка, ждало ответа главного потока;
     • проверка «нет ли внутри горизонтального/вложенного скролла» уехала с touchstart на первое заметное движение;
     • запись transform — один раз за кадр (touchmove на некоторых телефонах приходит чаще, чем рисуются кадры). */
  let rb=null,rbRaf=0;
  const resist=d=>{const h=Math.max(400,innerHeight);return (1-1/(d*.55/h+1))*h};
  const nested=(t,v)=>{
    if(t.closest&&t.closest('input,textarea,[contenteditable],.sheet-bg,.gal,.stV,.cz,[data-noband]'))return true;
    for(let n=t;n&&n!==v;n=n.parentElement){const s=getComputedStyle(n);
      if(((s.overflowY==='auto'||s.overflowY==='scroll')&&n.scrollHeight>n.clientHeight+1)||((s.overflowX==='auto'||s.overflowX==='scroll')&&n.scrollWidth>n.clientWidth+1))return true}
    return false};
  const rbPaint=()=>{rbRaf=0;if(rb&&rb.dir)rb.v.style.transform=rb.shown?'translateY('+rb.shown.toFixed(1)+'px)':''};
  function rbMove(e){
    if(!rb)return;const p=e.touches[0],dy=p.clientY-rb.y,dx=p.clientX-rb.x;
    if(!rb.dir){
      if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>8){rbStop();return}
      if(Math.abs(dy)<6)return;
      const v=rb.v;
      if(dy>0&&v.scrollTop<=0)rb.dir=1;
      else if(dy<0&&v.scrollTop+v.clientHeight>=v.scrollHeight-1)rb.dir=-1;
      else{rbStop();return}
      if(nested(rb.t,v)){rbStop();return}
      rb.y0=p.clientY;rb.v.getAnimations().forEach(a=>a.cancel());rb.v.style.willChange='transform';
    }
    const d=(p.clientY-rb.y0)*rb.dir;
    if(d<=0){rb.off=0;rb.shown=0;if(!rbRaf)rbRaf=requestAnimationFrame(rbPaint);return}
    rb.off=resist(d)*rb.dir;rb.shown=rb.off;
    if(!rbRaf)rbRaf=requestAnimationFrame(rbPaint);
    if(e.cancelable)e.preventDefault();
  }
  function rbStop(){
    if(rb&&rb.dir){rb.v.style.transform='';rb.v.style.willChange=''}      // жест прервали (второй палец и т.п.) — не оставляем экран смещённым
    rb=null;if(rbRaf){cancelAnimationFrame(rbRaf);rbRaf=0}removeEventListener('touchmove',rbMove,{passive:false})}
  addEventListener('touchstart',e=>{
    if(rb)rbStop();
    if(!on()||wide()||e.touches.length!==1)return;
    const v=view(),t=e.target,p=e.touches[0];
    if(!v||v.style.overflow==='hidden'||p.clientX<24||!v.contains(t)||v.scrollHeight<=v.clientHeight+2)return;
    /* касание не у края списка — оттяжка в этом жесте невозможна (направление выбирается один раз), слушатель не нужен совсем */
    if(v.scrollTop>1&&v.scrollTop+v.clientHeight<v.scrollHeight-2)return;
    rb={v,t,x:p.clientX,y:p.clientY,dir:0,off:0,shown:0};
    addEventListener('touchmove',rbMove,{passive:false});
  },{passive:true});
  const rbEnd=()=>{
    if(!rb)return;const {v,off,dir}=rb;
    if(rbRaf){cancelAnimationFrame(rbRaf);rbRaf=0}
    rb=null;removeEventListener('touchmove',rbMove,{passive:false});
    if(!off){if(dir){v.style.transform='';v.style.willChange=''}return}
    v.style.transform='';
    try{v.animate([{transform:'translateY('+off+'px)'},{transform:'none'}],{duration:820,easing:spring(.72)})}catch(e){}
    setTimeout(()=>{v.style.willChange=''},840);
  };
  addEventListener('touchend',rbEnd,{passive:true});addEventListener('touchcancel',rbEnd,{passive:true});
})();
