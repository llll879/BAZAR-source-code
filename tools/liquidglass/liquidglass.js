/* ===== настоящее «жидкое стекло» (tools/liquidglass/liquidglass.js) =====
   Работает поверх ползунка «Жидкое стекло» (Настройки → Эффекты, html[data-lg]).
   Вместо простого размытия у нижней панели, шторок, меню, уведомлений и «линзы» вкладок края стекла
   ПРЕЛОМЛЯЮТ фон, как выпуклая линза: для каждого элемента строится карта смещения (выпуклая «фаска» по контуру,
   направление — внутрь стекла, сила — по наклону поверхности), на неё накладывается слабая хроматическая дисперсия
   и зеркальный блик по ободку. Всё это SVG-фильтр в backdrop-filter: url(#…) — его понимают Chromium / Android WebView
   (т.е. APK). В Safari/iOS и Firefox backdrop-filter: url() не работает — там остаётся обычное размытие. */
(()=>{
  const ua=navigator.userAgent||'',root=document.documentElement;
  if(!/Chrome\/|Chromium\//.test(ua)||/iPhone|iPad|iPod|Firefox|FxiOS|CriOS|EdgiOS/.test(ua))return;
  const NS='http://www.w3.org/2000/svg',SEL='nav.bar,.toast,.sheet,.cs-panel,.fx-rx,.fx-lens,.nbn';
  const live=new Map(),cache=new Map();
  let svg=null,defs=null,uid=0,on=false;
  const ensure=()=>{if(svg&&svg.isConnected)return;
    svg=document.createElementNS(NS,'svg');svg.setAttribute('width','0');svg.setAttribute('height','0');svg.setAttribute('aria-hidden','true');
    svg.style.cssText='position:absolute;width:0;height:0;pointer-events:none';
    defs=document.createElementNS(NS,'defs');svg.appendChild(defs);(document.body||root).appendChild(svg)};

  /* карта смещения + блик для прямоугольника w×h со скруглением r.
     open — у шторки нижний край уходит за экран: считаем так, будто прямоугольник продолжается вниз. */
  function build(w,h,r,open,bzCss,dpr){
    const key=[w,h,r,open?1:0,bzCss,dpr].join('_');let hit=cache.get(key);if(hit)return hit;
    const W=Math.max(2,Math.round(w*dpr)),H=Math.max(2,Math.round(h*dpr)),R=Math.min(r*dpr,W/2),bz=bzCss*dpr;
    const hx=W/2,hy=(H+(open?400*dpr:0))/2,ex=hx-R,ey=hy-R;
    const cd=document.createElement('canvas'),cs=document.createElement('canvas');cd.width=cs.width=W;cd.height=cs.height=H;
    const xd=cd.getContext('2d'),xs=cs.getContext('2d'),di=xd.createImageData(W,H),si=xs.createImageData(W,H),dd=di.data,ss=si.data;
    const Lx=-.55,Ly=-.83,rim=1.6*dpr;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const px=x+.5-hx,py=y+.5-hy,qx=Math.abs(px)-ex,qy=Math.abs(py)-ey,ox=Math.max(qx,0),oy=Math.max(qy,0);
      const d=R-(Math.hypot(ox,oy)+Math.min(Math.max(qx,qy),0));      // расстояние от контура вглубь стекла (<0 — снаружи)
      let gx=0,gy=0;                                                    // внешняя нормаль контура
      if(ox>0||oy>0){const l=Math.hypot(ox,oy)||1;gx=ox/l*Math.sign(px);gy=oy/l*Math.sign(py)}else if(qx>qy)gx=Math.sign(px);else gy=Math.sign(py);
      const i=(y*W+x)*4;let dx=0,dy=0,al=0;
      if(d>=0&&d<bz){
        const u=1-d/bz,u4=u*u*u*u,slope=u*u*u/Math.pow(Math.max(1-u4,1e-3),.75);   // наклон выпуклой «фаски» (squircle)
        const m=Math.tanh(slope*.8);dx=-gx*m;dy=-gy*m;                                // берём фон из глубины стекла
        const lit=Math.max(0,gx*Lx+gy*Ly)+.45*Math.max(0,-(gx*Lx+gy*Ly));            // свет сверху-слева + слабый отсвет снизу-справа
        al=Math.min(1,(Math.exp(-d/rim)+.3*u*u*u*u)*lit)*.9;
      }
      dd[i]=Math.round(128+dx*127);dd[i+1]=Math.round(128+dy*127);dd[i+2]=128;dd[i+3]=255;
      ss[i]=ss[i+1]=ss[i+2]=255;ss[i+3]=Math.round(al*255);
    }
    xd.putImageData(di,0,0);xs.putImageData(si,0,0);
    hit={d:cd.toDataURL('image/png'),s:cs.toDataURL('image/png')};cache.set(key,hit);
    if(cache.size>40)cache.delete(cache.keys().next().value);return hit}

  function filter(w,h,maps,scale,disp){
    const id='lg'+(++uid),f=document.createElementNS(NS,'filter');
    f.id=id;f.setAttribute('filterUnits','userSpaceOnUse');f.setAttribute('primitiveUnits','userSpaceOnUse');
    f.setAttribute('x','0');f.setAttribute('y','0');f.setAttribute('width',w);f.setAttribute('height',h);f.setAttribute('color-interpolation-filters','sRGB');
    const im=(u,res)=>`<feImage href="${u}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="${res}"/>`;
    const dm=(s,res)=>`<feDisplacementMap in="SourceGraphic" in2="map" scale="${s}" xChannelSelector="R" yChannelSelector="G" result="${res}"/>`;
    const ch=(i,m,res)=>`<feColorMatrix in="${i}" type="matrix" values="${m}" result="${res}"/>`;
    f.innerHTML=im(maps.d,'map')+(disp
      ?dm(scale*1.06,'a')+dm(scale,'b')+dm(scale*.94,'c')
        +ch('a','1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0','r')+ch('b','0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0','g')+ch('c','0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0','bl')
        +'<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="bl" mode="screen" result="px"/>'
      :dm(scale,'px'))
      +im(maps.s,'spec')+'<feBlend in="spec" in2="px" mode="normal"/>';
    defs.appendChild(f);return f}

  function clear(el){const s=live.get(el);if(!s)return;
    if(s.node){s.node.remove();s.node=null}s.sig='';
    el.style.removeProperty('backdrop-filter');el.style.removeProperty('-webkit-backdrop-filter')}

  function apply(el){
    if(!on||!el.isConnected)return;
    const w=el.offsetWidth,h=el.offsetHeight;if(w<24||h<16){clear(el);return}
    const cs=getComputedStyle(el),rb=parseFloat(cs.borderBottomLeftRadius)||0;
    const r=Math.min(parseFloat(cs.borderTopLeftRadius)||0,w/2,h/2);if(r<6){clear(el);return}
    const lens=el.classList.contains('fx-lens'),big=el.matches('.sheet,.cs-panel'),open=big&&rb<2;
    const bz=lens?Math.min(w,h)*.5:big?26:Math.min(h*.38,24),scale=2*(lens?Math.min(bz*.95,20):bz*.85);
    const dpr=w*h>150000?1:Math.min(2,window.devicePixelRatio||1),disp=w*h<150000;
    const sig=[w,h,Math.round(r),open?1:0,Math.round(bz),dpr].join('_');
    const s=live.get(el);if(s.sig===sig&&s.node)return;
    ensure();if(s.node)s.node.remove();
    const maps=build(Math.round(w/4)*4,Math.round(h/4)*4,r,open,bz,dpr);
    s.node=filter(w,h,maps,scale,disp);s.sig=sig;
    const bl=lens?0:big?10:4,v=(bl?`blur(${bl}px) `:'')+`url(#${s.node.id}) saturate(${lens?1.4:1.6}) brightness(${lens?1.1:1.06})`;
    el.style.setProperty('backdrop-filter',v,'important');el.style.setProperty('-webkit-backdrop-filter',v,'important')}

  const ro=new ResizeObserver(es=>es.forEach(e=>{const s=live.get(e.target);if(!s)return;clearTimeout(s.t);s.t=setTimeout(()=>apply(e.target),60)}));
  function track(el){if(!live.has(el)){live.set(el,{sig:'',node:null,t:0});ro.observe(el)}apply(el)}
  const scan=n=>{if(n.matches&&n.matches(SEL))track(n);if(n.querySelectorAll)n.querySelectorAll(SEL).forEach(track)};
  new MutationObserver(ms=>{if(!on)return;for(const m of ms)m.addedNodes.forEach(n=>{if(n.nodeType===1)scan(n)})}).observe(root,{childList:true,subtree:true});

  function sync(){
    const want=root.hasAttribute('data-lg');
    if(want&&!on){on=true;root.setAttribute('data-lgr','');scan(root)}
    else if(!want&&on){on=false;root.removeAttribute('data-lgr');live.forEach((s,el)=>clear(el))}
    else if(on)live.forEach((s,el)=>{s.sig='';apply(el)})      // сменилась тема — радиусы и цвета другие
  }
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-lg','data-theme','data-ios']});
  setInterval(()=>live.forEach((s,el)=>{if(!el.isConnected){if(s.node)s.node.remove();ro.unobserve(el);live.delete(el)}}),4000);
  sync();
})();
