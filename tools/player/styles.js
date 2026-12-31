/* виды плеера */
(()=>{
  const L=[['','Обычный'],['vinyl','Винил'],['lyrics','Караоке'],['studio','Студия']],h=document.documentElement;
  const get=()=>localStorage.getItem('kf_pl_style')||'',set=v=>{localStorage.setItem('kf_pl_style',v);h.dataset.pl=v};
  set(get());
  const st=document.createElement('style');st.textContent=`
  .pls{margin:0 0 14px}.pls b{display:block;margin-bottom:8px}.pls div{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  [data-pl=vinyl] #muFull .mf-art{position:relative;transform:translateX(-12%) scale(.82)}
  [data-pl=vinyl] #muFull .mf-art::before{content:'';position:absolute;top:4%;bottom:4%;aspect-ratio:1;right:-28%;border-radius:50%;background:radial-gradient(circle,#ddd 0 16%,transparent 17%),repeating-radial-gradient(circle,#111 0 2px,#262626 3px 4px);box-shadow:0 8px 30px #0008;animation:plspin 4s linear infinite}
  [data-pl=vinyl] #muFull .flip{position:relative;z-index:1}
  [data-pl=lyrics] #muFull .mf-art{transform:scale(1.06)}
  [data-pl=lyrics] #muFull .ly{font-size:1.6rem;font-weight:800;line-height:1.35;text-align:left;text-shadow:0 0 18px #ff9fc866}
  [data-pl=studio] #muFull .mf-art{transform:scale(.8)}
  [data-pl=studio] #muFull .mf-info{position:relative;padding-top:54px}
  [data-pl=studio] #muFull .mf-info::before{content:'';position:absolute;left:0;right:0;top:0;height:42px;background:repeating-linear-gradient(90deg,currentColor 0 4px,transparent 4px 9px);-webkit-mask:linear-gradient(#000 0 0);opacity:.55;transform-origin:bottom;animation:pleq .9s ease-in-out infinite alternate}
  @keyframes plspin{to{transform:rotate(1turn)}}@keyframes pleq{from{transform:scaleY(.25)}to{transform:scaleY(1)}}
  @media (min-width:1100px){
  html #app #muMini{left:calc(var(--sbw) + var(--lp,0px) + 24px);right:calc(var(--rw) + 24px);bottom:16px!important;max-width:720px;margin:0 auto;box-shadow:0 14px 40px #0009}
  html #app.mu-on #view>div{padding-bottom:92px}
  #muFull .mf-p1{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);grid-template-rows:auto 1fr repeat(6,auto) 1fr;column-gap:56px;width:min(1180px,calc(100% - 64px));height:calc(100% - 64px);margin:32px auto;padding:24px 48px 32px;border-radius:36px;background:rgba(0,0,0,.28);box-shadow:0 40px 100px -30px #000c,inset 0 0 0 1px #ffffff1a;-webkit-backdrop-filter:blur(30px);backdrop-filter:blur(30px)}
  #muFull .mf-p1::before{content:'';grid-area:2/2}
  #muFull .mf-p1>*{grid-column:2;min-width:0}
  #muFull .mf-p1>.mf-top{grid-area:1/1/2/-1}
  #muFull .mf-p1>.mf-art{grid-area:2/1/10/2}
  #muFull .flip{width:min(100%,520px,62vh)}
  #muFull .mf-info b{font-size:2.3rem;line-height:1.15}
  [data-pl=vinyl] #muFull .flip{width:min(82%,460px,56vh)}
  [data-pl=vinyl] #muFull .mf-art{transform:translateX(-4%)}
  [data-pl=studio] #muFull .mf-info{padding-top:130px}
  [data-pl=studio] #muFull .mf-info::before{height:110px}
  [data-pl=lyrics] #muFull .mf-p1{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr) auto auto auto;row-gap:6px}
  [data-pl=lyrics] #muFull .mf-p1::before{display:none}
  [data-pl=lyrics] #muFull .mf-p1>*{grid-area:auto;width:100%;max-width:760px;justify-self:center}
  [data-pl=lyrics] #muFull .mf-p1>.mf-top,[data-pl=lyrics] #muFull .mf-p1>.mf-art{max-width:none}
  [data-pl=lyrics] #muFull .mf-art{transform:none;display:flex}
  [data-pl=lyrics] #muFull .flip{display:grid;grid-template-columns:minmax(0,340px) minmax(0,1fr);gap:48px;width:100%;height:100%;aspect-ratio:auto;transform:none;scale:1;transform-style:flat}
  [data-pl=lyrics] #muFull .flip .face{position:relative;inset:auto;transform:none;-webkit-backface-visibility:visible;backface-visibility:visible;min-height:0}
  [data-pl=lyrics] #muFull .flip .fr{aspect-ratio:1;align-self:center}
  [data-pl=lyrics] #muFull .flip .bk{background:none;-webkit-backdrop-filter:none;backdrop-filter:none}
  [data-pl=lyrics] #muFull .fl-back,[data-pl=lyrics] #muFull .fl-hint{display:none}
  [data-pl=lyrics] #muFull .ly{font-size:2.5rem}
  }`;
  document.head.appendChild(st);
  let was=false;
  new MutationObserver(()=>{
    const a=document.querySelector('#nyBtn');
    if(a&&!document.querySelector('.pls')){
      const d=document.createElement('div');d.className='pls';
      d.innerHTML='<b>Вид плеера</b><div>'+L.map(([v,n])=>`<button class="btn ${v===get()?'':'ghost'}" data-pls="${v}">${n}</button>`).join('')+'</div>';
      a.after(d);
    }
    const open=!!document.querySelector('#muFull.open');
    if(open&&!was&&get()==='lyrics'){const f=document.querySelector('#muFull .flip');if(f&&!f.classList.contains('on'))f.click()}
    was=open;
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
  document.addEventListener('click',e=>{const b=e.target.closest('[data-pls]');if(!b)return;set(b.dataset.pls);
    document.querySelectorAll('[data-pls]').forEach(x=>x.classList.toggle('ghost',x!==b))});
})();
