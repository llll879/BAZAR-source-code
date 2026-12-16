/* ===== реакции: прокручиваемая строка + меню всех эмодзи (tools/rx/rx.js) ===== */
function rxFace(e){const m=/^:em(\d{1,9}):$/.exec(e);return m?`<img data-bsrc="/forum/api/stickers/img/${m[1]}" alt="🙂" draggable="false">`:esc(e)}
function rxRecent(){try{return JSON.parse(ls.get('rx_recent')||'[]')}catch(e){return []}}
function rxUsed(e){ls.set('rx_recent',JSON.stringify([e,...rxRecent().filter(x=>x!==e)].slice(0,16)))}
function rxButton(e,i,cur){return `<button type="button" class="${cur===e?'on':''}" data-i="${i}" data-e="${esc(e)}" aria-label="Реакция">${rxFace(e)}</button>`}
function rxBar(i,cur){
  const list=[...new Set([cur,...RX,...rxRecent()].filter(Boolean))];
  return `<div class="rxbar"><div class="rxsc">${list.map(e=>rxButton(e,i,cur)).join('')}</div><button type="button" class="rxmore" data-rxi="${i}" aria-label="Все эмодзи" aria-expanded="false"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7l5 5 5-5"/><path d="M7 13l5 5 5-5"/></svg></button></div>`}
async function rxPanel(bg,i){
  const btn=bg.querySelector('.rxmore'),old=bg.querySelector(':scope>.rx-panel:not(.out)'),calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mark=v=>{if(btn){btn.classList.toggle('open',v);btn.setAttribute('aria-expanded',v)}};
  /* круг, «разливающийся» из кнопки-стрелки */
  const clip=(el,r)=>{const a=btn.getBoundingClientRect(),b=el.getBoundingClientRect(),x=a.left+a.width/2-b.left,y=a.top+a.height/2-b.top;return [`circle(18px at ${x}px ${y}px)`,`circle(${Math.hypot(b.width,b.height)+Math.abs(y)+Math.abs(x)}px at ${x}px ${y}px)`]};
  if(old){mark(false);old.classList.add('out');
    if(calm||!old.animate||!btn){old.remove();return}
    const [s,f]=clip(old);old.animate([{clipPath:f,opacity:1},{clipPath:s,opacity:0}],{duration:260,easing:'cubic-bezier(.5,0,.8,.4)',fill:'forwards'}).finished.then(()=>old.remove(),()=>old.remove());return}
  mark(true);
  const p=document.createElement('div');p.className='rx-panel';
  const block=(t,a)=>a.length?`<h4>${esc(t)}</h4><div>${a.map(e=>rxButton(e,i,'')).join('')}</div>`:'';
  p.innerHTML=block('Недавние',rxRecent())+'<span class="rxpk"></span>'+block('Смайлики',[...new Set([...RX,...EMO])]);
  p.addEventListener('click',e=>{if(!e.target.closest('[data-i]'))e.stopPropagation()});   // клик мимо эмодзи меню не закрывает
  bg.appendChild(p);
  if(!calm&&p.animate&&btn){const [s,f]=clip(p);
    p.animate([{clipPath:s,opacity:.4,transform:'translateY(24px) scale(.96)'},{clipPath:f,opacity:1,transform:'none'}],{duration:460,easing:'cubic-bezier(.22,1,.36,1)'})}
  /* эмодзи выпрыгивают волной (только первые, что видны) */
  const wave=root=>{if(calm)return;[...root.querySelectorAll('button')].slice(0,42).forEach((b,n)=>b.animate&&b.animate([{opacity:0,transform:'scale(.2) rotate(-25deg)'},{opacity:1,transform:'scale(1.22) rotate(6deg)',offset:.65},{opacity:1,transform:'none'}],{duration:420,delay:90+(n%7+Math.floor(n/7))*28,easing:'ease-out',fill:'backwards'}))};
  wave(p);
  try{const packs=(await api('/stickers/mine')).packs.filter(x=>x.kind==='emoji'&&x.items.length);
    p.querySelector('.rxpk').innerHTML=packs.map(x=>block(x.title,x.items.map(s=>':em'+s.id+':'))).join('');wave(p.querySelector('.rxpk'))}catch(e){toast(e.message,1)}}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.rxmore');if(!b)return;const bg=b.closest('.sheet-bg');if(bg){e.stopPropagation();rxPanel(bg,+b.dataset.rxi)}},true);
