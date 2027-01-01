/* Тема «Нефть»: живая жидкость под интерфейсом и меню-пятно. Работает только при data-theme="oil". */
(()=>{
  const root=document.documentElement;
  // у кого была выбрана удалённая тема — переводим на тёмную
  try{if(String(localStorage.getItem('kf_theme')).startsWith('nost')){localStorage.setItem('kf_theme','dark');root.dataset.theme='dark'}}catch(e){}
  const nav=()=>document.getElementById('nav');

  // ---- сама нефть: шейдер в маленьком разрешении, 30 кадров, чтобы не лагало ----
  const cv=document.createElement('canvas');cv.className='oil-sea';cv.setAttribute('aria-hidden','true');document.body.prepend(cv);
  const gl=cv.getContext('webgl',{antialias:false,powerPreference:'low-power'});
  const FS=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 R,G;uniform float T,S;uniform vec3 P[4];uniform vec4 B[12];
float gd,gm;
// форма луж: скруглённые блоки, слипающиеся перемычками
void pools(vec2 u){
  u+=.006*vec2(sin(u.y*23.+T*1.7),sin(u.x*19.-T*1.3));gd=10.;gm=0.;
  for(int i=0;i<12;i++){vec4 b=B[i];if(b.z<=0.)continue;
    vec2 h=vec2(b.z,abs(b.w));float r=min(h.x,h.y)*.85;vec2 q=abs(u-b.xy)-h+r;
    float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r;
    if(b.w<0.&&d<.004)gm=1.;
    float k=clamp(.5+.5*(d-gd)/.04,0.,1.);gd=mix(d,gd,k)-.04*k*(1.-k);}}
float H(vec2 u){
  float rip=0.;
  for(int i=0;i<4;i++){float a=T-P[i].z;if(a<0.||a>3.5)continue;
    vec2 d=u-P[i].xy;float l=length(d)+.001,f=exp(-a*1.3);
    u-=d/l*exp(-l*7.)*f*.16;                       // палец раздвигает нефть
    rip+=sin(l*42.-a*11.)*exp(-abs(l-a*.35)*11.)*f*.22;}
  vec2 q=u*2.4+G;
  for(int i=1;i<4;i++){float k=float(i);q+=.62/k*sin(k*1.35*q.yx+vec2(T*.21,-T*.17)+k*1.7);}
  float a=T-S,w=0.;
  if(a>=0.&&a<1.4)w=exp(-abs(u.y-1.15+a*1.2+.07*sin(u.x*14.+T*3.))*11.)*.9;   // волна при переходе
  float sea=sin(q.x)*sin(q.y)*.32+sin(q.x+q.y*.6)*.14+w;
  pools(u);
  float in_=smoothstep(-.004,.004,-gd);
  return mix(sea,sqrt(clamp(-gd/.03,0.,1.))*.045+sea*.1,in_)+rip;}
void main(){
  vec2 u=gl_FragCoord.xy/R.y;float e=2.5/R.y,h=H(u),d0=gd,m0=gm;
  vec3 n=normalize(vec3((h-H(u+vec2(e,0.)))/e,(h-H(u+vec2(0.,e)))/e,1.5));
  float a=pow(max(dot(n,normalize(vec3(-.45,.6,.66))),0.),38.);
  float b=pow(max(dot(n,normalize(vec3(.7,-.25,.67))),0.),90.);
  float rim=pow(1.-n.z,2.);
  vec3 c=vec3(.006)+vec3(.9,.91,.95)*a+vec3(.5)*b+vec3(.2,.2,.23)*rim;
  float in_=smoothstep(-.004,.004,-d0);
  c*=mix(.55,1.,in_);                                  // море темнее, лужи выпуклые
  c+=in_*m0*vec3(.11,.11,.125);                        // свои сообщения светлее
  c+=vec3(.16)*smoothstep(.006,0.,abs(d0));            // мокрый край
  gl_FragColor=vec4(c,1.);}`;
  const U={},P=new Float32Array(12).fill(-99);let slot=0,surge=-99,gx=0,gy=0,ox=0,oy=0,raf=0,prev=0,ok=false;
  const t0=performance.now(),now=()=>(performance.now()-t0)/1000;
  if(gl){
    const sh=(k,src)=>{const o=gl.createShader(k);gl.shaderSource(o,src);gl.compileShader(o);return o},pr=gl.createProgram();
    gl.attachShader(pr,sh(35633,'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));gl.attachShader(pr,sh(35632,FS));gl.linkProgram(pr);
    ok=gl.getProgramParameter(pr,gl.LINK_STATUS);
    if(ok){gl.useProgram(pr);gl.bindBuffer(34962,gl.createBuffer());gl.bufferData(34962,new Float32Array([-1,-1,3,-1,-1,3]),35044);
      gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,5126,false,0,0);
      for(const n of ['R','G','T','S','P','B'])U[n]=gl.getUniformLocation(pr,n)}
    else console.warn('oil shader',gl.getProgramInfoLog(pr));
  }
  const SEL='.crow,.post,.tcard,.grow,.gi,.mu-row,.fcard,.msg:not(.mm)';
  const B=new Float32Array(48),st=new WeakMap(),seen=new Set();let dirty=true,moving=0,finger={x:0,y:0,r:0};
  const io=new IntersectionObserver(a=>{for(const x of a)x.isIntersecting?seen.add(x.target):(seen.delete(x.target),st.delete(x.target));run()});
  const watched=new WeakSet();
  new MutationObserver(()=>{dirty=true}).observe(document.body,{childList:true,subtree:true});
  const pools=()=>{
    if(dirty){dirty=false;for(const x of seen)if(!x.isConnected)seen.delete(x);
      for(const x of document.querySelectorAll(SEL))if(!watched.has(x)){watched.add(x);io.observe(x)}}
    B.fill(0);let n=0;const H=innerHeight;moving=0;
    for(const x of seen){
      if(n>10)break;const r=x.getBoundingClientRect();if(!r.width)continue;
      const tx=(r.left+r.width/2)/H,ty=1-(r.top+r.height/2)/H,tw=r.width/2/H,th=r.height/2/H;
      let o=st.get(x);if(!o)st.set(x,o={x:tx,y:ty,w:tw*.2,h:th*.05});
      o.x+=(tx-o.x)*.4;o.y+=(ty-o.y)*.3;o.w+=(tw-o.w)*.16;o.h+=(th-o.h)*.12;
      o.y=Math.max(ty-.11,Math.min(ty+.11,o.y));                 // вязкий хвост при прокрутке
      const lag=Math.abs(ty-o.y);moving=Math.max(moving,lag+Math.abs(tw-o.w)+Math.abs(th-o.h));
      B.set([o.x,(o.y+ty)/2,o.w,(o.h+lag/2)*(x.matches('.msg.me')?-1:1)],n++*4)}
    // капля под пальцем: тянется следом и прилипает к лужам
    finger.r+=((down?.04:0)-finger.r)*(down?.25:.08);
    if(finger.r>.004)B.set([finger.x,finger.y,finger.r,finger.r],44);
    gl.uniform4fv(U.B,B)};
  const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
  const draw=ms=>{
    raf=0;
    const live=ok&&root.dataset.theme==='oil'&&!calm();root.classList.toggle('oil-live',live);
    if(!ok||root.dataset.theme!=='oil'||document.hidden)return;
    if(!calm())raf=requestAnimationFrame(draw);
    // пока что-то движется — 30 кадров, в покое 12
    const busy=down||moving>.004||ms-last<3500||ms-scrolled<600||now()-surge<1.5,gap=ms-prev;
    if(gap<(busy?32:80))return;prev=ms;
    // слабый телефон (кадры приходят с опозданием) — уменьшаем разрешение
    if(busy&&gap<200){slow=gap>70?slow+1:Math.max(0,slow-1);if(slow>8&&scale>.2){scale-=.08;slow=0}}
    const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale);
    if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;gl.viewport(0,0,w,h)}
    ox+=gx;oy+=gy;
    gl.uniform2f(U.R,w,h);gl.uniform2f(U.G,ox,oy);gl.uniform1f(U.T,now());gl.uniform1f(U.S,surge);gl.uniform3fv(U.P,P);if(live)pools();
    gl.drawArrays(4,0,3)};
  const run=()=>{if(!raf)raf=requestAnimationFrame(draw)};
  let down=false,last=-1e4,scale=.34,slow=0,scrolled=-1e4;
  addEventListener('scroll',()=>{scrolled=performance.now()},{capture:true,passive:true});
  const poke=e=>{if(root.dataset.theme!=='oil'||calm())return;finger.x=e.clientX/innerHeight;finger.y=1-e.clientY/innerHeight;P.set([finger.x,finger.y,now()],slot*3);slot=(slot+1)%4;last=performance.now()};
  addEventListener('pointerdown',e=>{down=true;poke(e)},true);
  addEventListener('pointermove',e=>{if(!down)return;finger.x=e.clientX/innerHeight;finger.y=1-e.clientY/innerHeight;if(performance.now()-last>110)poke(e)},{passive:true,capture:true});
  for(const n of ['pointerup','pointercancel'])addEventListener(n,()=>{down=false},true);
  addEventListener('hashchange',()=>{surge=now();run()});
  addEventListener('deviceorientation',e=>{gx=Math.max(-1,Math.min(1,(e.gamma||0)/45))*-.012;gy=Math.max(-1,Math.min(1,((e.beta||45)-45)/45))*.012});
  addEventListener('resize',run);document.addEventListener('visibilitychange',run);
  new MutationObserver(run).observe(root,{attributes:true,attributeFilter:['data-theme']});
  run();

  // ---- меню-пятно: крутишь пальцем или жмёшь на раздел ----
  const wheel=document.createElement('div');wheel.className='oil-wheel';document.body.append(wheel);
  const STEP=42;let btns=[],items=[],sig='',rot=0,cur=-1,from=null;
  const layout=()=>{
    const sel=Math.round(-rot/STEP);
    wheel.firstChild&&(wheel.firstChild.style.transform=`rotate(${rot*2}deg)`);
    items.forEach((u,i)=>{const a=i*STEP+rot;u.style.transform=`rotate(${a}deg) translateY(-102px) rotate(${-a}deg)`;u.style.visibility=Math.abs(a)>130?'hidden':'';u.classList.toggle('on',i===sel)})};
  const sync=()=>{
    const n=nav(),on=root.dataset.theme==='oil'&&!!n&&!n.hidden&&!/^#\/(c|g)\//.test(location.hash);
    wheel.classList.toggle('on',on);
    if(!on)return;
    btns=[...n.querySelectorAll(':scope>button:not(.nb-me,.nb-brand)')];
    const now=btns.map(b=>b.innerHTML).join('|');
    if(now!==sig){sig=now;wheel.innerHTML='<s></s>';items=btns.map(b=>{const u=document.createElement('u');u.innerHTML=b.innerHTML;u.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'));wheel.append(u);return u});cur=-1}
    const i=btns.findIndex(b=>b.classList.contains('on'));
    if(i!==cur&&!from){cur=i;if(i>=0)rot=-i*STEP;layout()}
  };
  const pick=i=>{rot=-i*STEP;layout();btns[i]?.click();navigator.vibrate?.(12)};
  wheel.addEventListener('pointerdown',e=>{from={x:e.clientX,rot,item:items.indexOf(e.target.closest('u')),moved:false};wheel.setPointerCapture(e.pointerId)});
  wheel.addEventListener('pointermove',e=>{if(!from)return;const dx=e.clientX-from.x;
    if(!from.moved&&Math.abs(dx)<8)return;
    from.moved=true;wheel.classList.add('grab','drag');
    const next=Math.max(-(items.length-1)*STEP,Math.min(0,from.rot+dx*.45));
    if(Math.round(next/STEP)!==Math.round(rot/STEP))navigator.vibrate?.(5);
    rot=next;layout()});
  const end=ok=>{const f=from;from=null;wheel.classList.remove('grab','drag');if(!f)return;
    if(ok&&f.moved)pick(Math.round(-rot/STEP));else if(ok&&f.item>=0)pick(f.item);else{rot=f.rot;layout()}};
  wheel.addEventListener('pointerup',()=>end(true));wheel.addEventListener('pointercancel',()=>end(false));
  document.addEventListener('click',()=>setTimeout(sync,0));
  addEventListener('hashchange',sync);

  let wait=0;
  new MutationObserver(()=>{wait||=setTimeout(()=>{wait=0;sync()},200)}).observe(document.body,{childList:true,subtree:true});
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-theme']});
  sync();
})();
