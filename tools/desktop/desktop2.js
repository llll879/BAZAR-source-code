(()=>{
const wide=()=>matchMedia('(min-width:1100px)').matches,$=s=>document.querySelector(s);
const get=k=>{try{return localStorage.getItem(k)==='1'}catch(e){return false}},set=(k,v)=>{try{localStorage.setItem(k,v?'1':'0')}catch(e){}};
let nav,pill,pal;
function move(){if(!nav||!pill)return;const b=nav.querySelector('button.on:not(.nb-new):not(.plus)');pill.style.opacity=b?1:0;
  if(b){pill.style.height=b.offsetHeight+'px';pill.style.transform=`translateY(${b.offsetTop}px)`}}
function toggle(cls,key){const a=$('#app');set(key,a.classList.toggle(cls));setTimeout(move,60)}
function mount(){const n=$('#nav');if(!n||n===nav)return;nav=n;
  pill=document.createElement('i');pill.className='dx-pill';n.prepend(pill);
  const t=document.createElement('button');t.type='button';t.className='dk dx-tog';t.title='Свернуть меню (Ctrl+B)';t.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg><span>Свернуть</span>';
  t.onclick=()=>toggle('dx-mini','dxMini');n.insertBefore(t,n.querySelector('.nb-me'));
  $('#app').classList.toggle('dx-mini',get('dxMini'));$('#app').classList.toggle('dx-nr',get('dxNr'));
  new MutationObserver(move).observe(n,{subtree:true,attributes:true,attributeFilter:['class']});new ResizeObserver(move).observe(n);move()}
new MutationObserver(mount).observe(document.getElementById('app'),{childList:true});mount();
addEventListener('hashchange',()=>{const v=$('#view');if(!v||!wide())return;v.classList.add('dx-enter');clearTimeout(v._dx);v._dx=setTimeout(()=>v.classList.remove('dx-enter'),900)});
const CMD=[['Главная','#/','Alt+1'],['Разделы','#/boards','Alt+2'],['Чаты','#/chats','Alt+3'],['Уведомления','#/notif','Alt+4'],['Профиль','#/me','Alt+5'],['Закладки','#/saved',''],['Настройки','#/settings',''],['Новый пост','#/new',''],['Свернуть меню',()=>toggle('dx-mini','dxMini'),'Ctrl+B'],['Правая панель',()=>toggle('dx-nr','dxNr'),'Ctrl+.']];
const close=()=>{if(pal){pal.remove();pal=null}};
const run=a=>{close();typeof a==='function'?a():location.hash=a};
function open(){close();pal=document.createElement('div');pal.className='dx-pal';pal.innerHTML='<div class="dx-box"><input placeholder="Куда перейти или что найти?" aria-label="Команды"><div></div></div>';
  const inp=pal.querySelector('input'),list=inp.nextElementSibling;let sel=0,items=[];
  const draw=()=>{const q=inp.value.trim();items=CMD.filter(c=>c[0].toLowerCase().includes(q.toLowerCase()));
    if(q&&$('#rlS'))items.push(['Найти: '+q,()=>{const f=$('#rlS');f.querySelector('input').value=q;f.requestSubmit()},'↵']);
    sel=Math.max(0,Math.min(sel,items.length-1));list.textContent='';
    items.forEach((c,i)=>{const b=document.createElement('button'),k=document.createElement('kbd');b.textContent=c[0];k.textContent=c[2];b.append(k);b.className=i===sel?'sel':'';b.onclick=()=>run(c[1]);list.append(b)})};
  inp.oninput=()=>{sel=0;draw()};
  inp.onkeydown=e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+items.length)%(items.length||1);draw()}else if(e.key==='Enter'&&items[sel])run(items[sel][1])};
  pal.onclick=e=>{if(e.target===pal)close()};document.body.append(pal);draw();inp.focus()}
addEventListener('keydown',e=>{if(e.key==='Escape'&&pal){e.stopPropagation();close();return}
  if(!wide()||!nav)return;const c=e.ctrlKey||e.metaKey;
  if(c&&e.code==='KeyK'){e.preventDefault();open()}
  else if(c&&e.code==='KeyB'&&!e.target.closest('input,textarea,[contenteditable]')){e.preventDefault();toggle('dx-mini','dxMini')}
  else if(c&&e.code==='Period'){e.preventDefault();toggle('dx-nr','dxNr')}
  else if(e.altKey&&/^Digit[1-5]$/.test(e.code)){e.preventDefault();run(CMD[e.code.slice(5)-1][1])}},true);
})();
