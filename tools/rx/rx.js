/* ===== реакции: прокручиваемая строка + меню всех эмодзи (tools/rx/rx.js) ===== */
function rxFace(e){const m=/^:em(\d{1,9}):$/.exec(e);return m?`<img data-bsrc="/forum/api/stickers/img/${m[1]}" alt="🙂" draggable="false">`:esc(e)}
function rxRecent(){try{return JSON.parse(ls.get('rx_recent')||'[]')}catch(e){return []}}
function rxUsed(e){ls.set('rx_recent',JSON.stringify([e,...rxRecent().filter(x=>x!==e)].slice(0,16)))}
function rxButton(e,i,cur){return `<button type="button" class="${cur===e?'on':''}" data-i="${i}" data-e="${esc(e)}" aria-label="Реакция">${rxFace(e)}</button>`}
function rxBar(i,cur){
  const list=[...new Set([cur,...RX,...rxRecent()].filter(Boolean))];
  return `<div class="rxbar"><div class="rxsc">${list.map(e=>rxButton(e,i,cur)).join('')}</div><button type="button" class="rxmore" data-rxi="${i}" aria-label="Все эмодзи">▾</button></div>`}
async function rxPanel(bg,i){
  const old=bg.querySelector(':scope>.rx-panel');if(old){old.remove();return}
  const p=document.createElement('div');p.className='rx-panel';
  const block=(t,a)=>a.length?`<h4>${esc(t)}</h4><div>${a.map(e=>rxButton(e,i,'')).join('')}</div>`:'';
  p.innerHTML=block('Недавние',rxRecent())+'<span class="rxpk"></span>'+block('Смайлики',[...new Set([...RX,...EMO])]);
  p.addEventListener('click',e=>{if(!e.target.closest('[data-i]'))e.stopPropagation()});   // клик мимо эмодзи меню не закрывает
  bg.appendChild(p);
  try{const packs=(await api('/stickers/mine')).packs.filter(x=>x.kind==='emoji'&&x.items.length);
    p.querySelector('.rxpk').innerHTML=packs.map(x=>block(x.title,x.items.map(s=>':em'+s.id+':'))).join('')}catch(e){toast(e.message,1)}}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.rxmore');if(!b)return;const bg=b.closest('.sheet-bg');if(bg){e.stopPropagation();rxPanel(bg,+b.dataset.rxi)}},true);
