/* ===== реакции: прокручиваемая строка + меню всех эмодзи (tools/rx/rx.js) ===== */
function rxFace(e){const m=/^:em(\d{1,9}):$/.exec(e);return m?`<img data-bsrc="/forum/api/stickers/img/${m[1]}" alt="🙂" draggable="false">`:esc(e)}
function rxRecent(){try{return JSON.parse(ls.get('rx_recent')||'[]')}catch(e){return []}}
function rxUsed(e){ls.set('rx_recent',JSON.stringify([e,...rxRecent().filter(x=>x!==e)].slice(0,16)))}
function rxButton(e,i,cur){const on=Array.isArray(cur)?cur.includes(e):cur===e;return `<button type="button" class="${on?'on':''}" data-i="${i}" data-e="${esc(e)}" aria-label="Реакция">${rxFace(e)}</button>`}
function rxBar(i,cur){
  const list=[...new Set([...(Array.isArray(cur)?cur:[cur]),...RX,...rxRecent()].filter(Boolean))];
  return `<div class="rxbar"><div class="rxsc">${list.map(e=>rxButton(e,i,cur)).join('')}</div><button type="button" class="rxmore" data-rxi="${i}" aria-label="Все эмодзи" aria-expanded="false"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7l5 5 5-5"/><path d="M7 13l5 5 5-5"/></svg></button></div>`}
/* меню всех эмодзи. Всё, что анимируется, — только transform/opacity (идёт на GPU и не лагает);
   тяжёлая работа (вёрстка сотен эмодзи, загрузка паков) начинается уже ПОСЛЕ старта анимации стрелки и раскрытия */
async function rxPanel(bg,i){
  const btn=bg.querySelector('.rxmore'),old=bg.querySelector(':scope>.rx-panel:not(.out)'),calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mark=v=>{if(btn){btn.classList.toggle('open',v);btn.setAttribute('aria-expanded',v)}};
  /* точка, из которой «разворачивается» меню — центр кнопки-стрелки */
  const origin=el=>{const a=btn.getBoundingClientRect(),b=el.getBoundingClientRect();return `${a.left+a.width/2-b.left}px ${a.top+a.height/2-b.top}px`};
  if(old){mark(false);old.classList.add('out');
    if(calm||!old.animate||!btn){old.remove();return}
    old.style.transformOrigin=origin(old);
    old.animate([{transform:'scale(1)',opacity:1},{transform:'scale(.12)',opacity:0}],{duration:240,easing:'cubic-bezier(.4,0,.8,.3)',fill:'forwards'}).finished.then(()=>old.remove(),()=>old.remove());return}
  mark(true);
  const p=document.createElement('div');p.className='rx-panel';
  const mine=[...bg.querySelectorAll('.rxsc button.on')].map(b=>b.dataset.e);   // уже выбранные — подсвечены и в меню
  const block=(t,a)=>a.length?`<h4>${esc(t)}</h4><div>${a.map(e=>rxButton(e,i,mine)).join('')}</div>`:'';
  /* сразу — только то, что видно на экране; остальное дорисуем, когда анимация закончится */
  const base=[...new Set([...RX,...EMO])],FIRST=42;
  p.innerHTML=block('Недавние',rxRecent().slice(0,14))+'<span class="rxpk"></span><h4>Смайлики</h4><div class="rxall">'+base.slice(0,FIRST).map(e=>rxButton(e,i,mine)).join('')+'</div>';
  p.addEventListener('click',e=>{if(!e.target.closest('[data-i]'))e.stopPropagation()});   // клик мимо эмодзи меню не закрывает
  bg.appendChild(p);
  let done=Promise.resolve();
  if(!calm&&p.animate&&btn){
    p.style.transformOrigin=origin(p);
    p.style.willChange='transform,opacity';
    const a=p.animate([{transform:'scale(.14)',opacity:0},{transform:'scale(1.025)',opacity:1,offset:.7},{transform:'scale(1)',opacity:1}],{duration:420,easing:'cubic-bezier(.2,.8,.3,1)'});
    done=a.finished.then(()=>{p.style.willChange=''},()=>{p.style.willChange=''});
    /* эмодзи выпрыгивают волной (transform+opacity, только те, что видны) */
    [...p.querySelectorAll('button')].forEach((b,n)=>b.animate&&b.animate(
      [{opacity:0,transform:'scale(.3) rotate(-18deg)'},{opacity:1,transform:'scale(1.15) rotate(4deg)',offset:.65},{opacity:1,transform:'none'}],
      {duration:380,delay:120+(n%7+Math.floor(n/7))*26,easing:'ease-out',fill:'backwards'}))}
  await done;                                   // тяжёлое — только после анимации
  if(!p.isConnected||p.classList.contains('out'))return;
  /* остальные смайлики — пачками, чтобы не фризить прокрутку */
  const all=p.querySelector('.rxall');
  for(let k=FIRST;k<base.length&&p.isConnected;k+=60){all.insertAdjacentHTML('beforeend',base.slice(k,k+60).map(e=>rxButton(e,i,mine)).join(''));await new Promise(r=>setTimeout(r,16))}
  try{const packs=(await api('/stickers/mine')).packs.filter(x=>x.kind==='emoji'&&x.items.length);
    if(!p.isConnected)return;
    p.querySelector('.rxpk').innerHTML=packs.map(x=>block(x.title,x.items.map(s=>':em'+s.id+':'))).join('')}catch(e){toast(e.message,1)}}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.rxmore');if(!b)return;const bg=b.closest('.sheet-bg');if(bg){e.stopPropagation();rxPanel(bg,+b.dataset.rxi)}},true);
/* ===== опросы в группах и каналах (tools/poll/poll.js, бэкенд — forum_groups.py: /groups/poll/create и /groups/poll/vote) =====
   • POLL.card(m, mine, tk) — карточка опроса в чате (по образцу giftBubble): сообщение приходит с сервера с полем m.poll.
   • POLL.paint(log)        — после отрисовки списка: полоски плавно «доезжают» до новых значений (только transform/opacity).
   • POLL.tap(m, i, io)     — тап по варианту (i = -1 — отозвать голос): голос виден сразу, на сервер уходит в фоне, при ошибке откатывается.
   • POLL.create(send)      — окно «Опрос» из меню вложений («скрепка»). */
