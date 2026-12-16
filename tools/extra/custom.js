async function CUSTOM(el,gid){
  let d,info;try{[d,info]=await Promise.all([api('/groups/theme?id='+gid),api('/groups/info?id='+gid)])}catch(e){return}
  const names={head:'Шапка',actions:'Кнопки',notif:'Уведомления',link:'Ссылка',members:'Участники',bottom:'Выход'};
  const full=t=>({alpha:70,dim:40,blur:8,radius:16,ava:100,round:50,banh:130,card:'',text:'',btn:'',bg:'',font:'',align:'center',order:Object.keys(names),hide:[],deco:[],...t});
  let t=full(d.theme),url='',file=null,drop=false,panel=null,plain=ls.get('xplain'+gid)==='1';
  const loadBg=async()=>{url=d.bg?await blobOf('/forum/api/groups/bg/'+gid+'?v='+d.bg).catch(()=>''):''};
  await loadBg();
  const rgba=(c,a)=>`rgba(${[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))},${a/100})`;
  const obs=new MutationObserver(()=>apply());
  function apply(){
    el.querySelectorAll(':scope>.xlayer,:scope>.xplain').forEach(n=>n.remove());
    const used=Object.keys(d.theme).length||d.bg||panel,on=used&&(!plain||panel);
    el.classList.toggle('xt',!!on);
    const s=el.style;s.cssText=on?'':'height:'+(s.height||'auto');
    if(on){
      Object.assign(s,{display:'flex',flexDirection:'column',position:'relative',minHeight:'100%',fontFamily:t.font,color:t.text,paddingBottom:panel?'55vh':'',backgroundColor:t.bg});
      if(url)s.background=`linear-gradient(rgba(0,0,0,${t.dim/100}),rgba(0,0,0,${t.dim/100})),url(${url}) center/cover`;
      const v={'--xc':t.card?rgba(t.card,t.alpha):'','--xf':t.text,'--xr':t.radius+'px','--xb':t.blur+'px','--xa':t.ava/100,'--xo':t.round+'%','--xh':t.banh+'px','--xbtn':t.btn,'--xal':t.align==='left'?'flex-start':'center'};
      for(const k in v)if(v[k]!=='')s.setProperty(k,v[k]);
    }
    let key='head';
    for(const n of el.children){
      if(n.matches('.ginfo-h'))key='head';else if(n.matches('.ginfo-a'))key='actions';else if(n.id==='gMu')key='notif';else if(n.id==='gInv'||n.querySelector('#gInvR'))key='link';else if(n.matches('.sec,#gml,#gMore'))key='members';else if(n.querySelector('#gLv,#gDel'))key='bottom';
      const head=n.matches('.ph2');
      n.style.order=on?(head?-1:t.order.indexOf(key)):'';
      n.style.display=on&&!head&&t.hide.includes(key)?'none':'';
    }
    if(on){
      const layer=document.createElement('div');layer.className='xlayer';
      t.deco.forEach(o=>{const n=document.createElement('span');n.textContent=o.t;
        n.style.cssText=`left:${o.x}%;top:${o.y}px;font-size:${o.s}px;transform:rotate(${o.r}deg);color:${o.c}`;
        if(panel){n.className='drag';n.onpointerdown=e=>{e.preventDefault();n.setPointerCapture(e.pointerId);const b=el.getBoundingClientRect();
          n.onpointermove=m=>{o.x=Math.round(Math.min(90,Math.max(0,(m.clientX-b.left)/b.width*100)));o.y=Math.round(Math.min(3000,Math.max(0,m.clientY-el.getBoundingClientRect().top)));n.style.left=o.x+'%';n.style.top=o.y+'px'};
          n.onpointerup=()=>n.onpointermove=null}}
        layer.append(n)});
      el.append(layer);
    }
    if(used&&!panel){const b=document.createElement('button');b.type='button';b.className='btn ghost sm xplain';b.textContent=plain?'Вид от админов':'Обычный вид';
      b.onclick=()=>{plain=!plain;ls.set('xplain'+gid,plain?'1':'0');apply()};el.append(b)}
    if(info.admin&&!panel){const h=$('.ginfo-h',el);if(h&&!h.querySelector('.xfull')){const b=document.createElement('button');b.type='button';b.className='btn ghost sm xfull';b.innerHTML=I('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>')+'Оформление';b.onclick=open;h.append(b)}}
    obs.takeRecords();
  }
  const TABS=[['theme','Тема'],['bg','Фон'],['head','Шапка'],['blocks','Блоки'],['deco','Надписи']];
  const PRESETS=[
    {n:'Графит',v:{bg:'#121316',card:'#ffffff',alpha:8,text:'#f1f1ee',btn:'#4b5060'}},
    {n:'Бумага',v:{bg:'#f2efe8',card:'#ffffff',alpha:90,text:'#1b1a17',btn:'#2a2824'}},
    {n:'Океан',v:{bg:'#0d1a24',card:'#7aa2c8',alpha:14,text:'#e6eef5',btn:'#3f6f9c'}},
    {n:'Лес',v:{bg:'#0f1a14',card:'#8fb996',alpha:12,text:'#e7efe9',btn:'#3f7a58'}},
    {n:'Бордо',v:{bg:'#1a0f13',card:'#c98a8a',alpha:12,text:'#f3e8ea',btn:'#9c4358'}},
    {n:'Песок',v:{bg:'#e9e1d0',card:'#ffffff',alpha:70,text:'#2b2418',btn:'#7a5f30'}}
  ];
  const PAL={
    bg:['#0e0f12','#16181d','#0d1a24','#0f1a14','#1a0f13','#f2efe8','#e9e1d0'],
    text:['#ffffff','#e8e4da','#c9d1d9','#1b1b1b'],
    card:['#ffffff','#000000','#7aa2c8','#8fb996','#c98a8a','#e6dfd0'],
    btn:['#4b5060','#3f6f9c','#3f7a58','#9c4358','#7a5f30','#2a2824']
  };
  const ICO={
    up:'<path d="m6 15 6-6 6 6"/>',down:'<path d="m6 9 6 6 6-6"/>',x:'<path d="M6 6l12 12M18 6 6 18"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',img:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/>'
  };
  function open(){
    let tab='theme',mini=false,askReset=false;
    panel=document.createElement('div');panel.className='cz';document.body.append(panel);
    el.querySelectorAll('.xfull').forEach(n=>n.remove());
    const close=()=>{panel.remove();panel=null;file=null;drop=false;removeEventListener('hashchange',cancel)};
    const cancel=()=>{t=full(d.theme);close();loadBg().then(apply)};
    addEventListener('hashchange',cancel);

    const rng=(k,label,a,b,u='')=>`<div class="cz-f"><div class="cz-l"><span>${label}</span><output data-o="${k}">${t[k]}${u}</output></div><input type="range" data-k="${k}" data-u="${u}" min="${a}" max="${b}" value="${t[k]}"></div>`;
    const seg=(k,list)=>`<div class="cz-seg">${list.map(([v,n,st])=>`<button type="button" data-s="${k}" data-v="${v}"${t[k]===v?' class="on"':''}${st?` style="${st}"`:''}>${n}</button>`).join('')}</div>`;
    const sw=(k,label,list)=>{
      const cur=(t[k]||'').toLowerCase(),own=cur&&!list.includes(cur);
      return `<div class="cz-f"><div class="cz-l"><span>${label}</span></div><div class="cz-sw">
        <button type="button" class="cz-s no${cur?'':' on'}" data-c="${k}" data-v="" title="По умолчанию"></button>
        ${list.map(c=>`<button type="button" class="cz-s${cur===c?' on':''}" style="--c:${c}" data-c="${k}" data-v="${c}"></button>`).join('')}
        <label class="cz-s own${own?' on':''}"${own?` style="--c:${cur}"`:''} title="Свой цвет">${own?'':I(ICO.plus)}<input type="color" data-k="${k}" value="${cur||'#808080'}"></label></div></div>`};
    const same=p=>['bg','card','text','btn'].every(k=>(t[k]||'').toLowerCase()===p.v[k]);

    const pages={
      theme:()=>`<div class="cz-pre">${PRESETS.map((p,i)=>`<button type="button" class="cz-p${same(p)?' on':''}" data-p="${i}"><i style="background:${p.v.bg}"><b style="background:${p.v.btn}"></b><u style="background:${p.v.text}"></u></i><span>${p.n}</span></button>`).join('')}</div>
        ${sw('text','Текст',PAL.text)}${sw('card','Карточки',PAL.card)}${sw('btn','Кнопки',PAL.btn)}
        ${rng('alpha','Плотность карточек',0,100,'%')}${rng('blur','Размытие под карточками',0,20)}${rng('radius','Скругление',0,32)}
        <button type="button" class="cz-link" data-a="reset">${askReset?'Нажмите ещё раз, чтобы сбросить всё':'Сбросить оформление'}</button>`,
      bg:()=>`<div class="cz-f"><div class="cz-l"><span>Картинка</span></div>
          <label class="cz-pick${url?' has':''}"${url?` style="background-image:url('${url}')"`:''}><input type="file" accept="image/jpeg,image/png,image/webp">${url?'<span class="cz-tag">Заменить</span>':I(ICO.img)+'<span>Выбрать картинку</span><small>JPEG, PNG или WebP до 4 МБ</small>'}</label>
          ${url?'<button type="button" class="cz-link" data-a="nobg">Убрать картинку</button>':''}</div>
        ${sw('bg','Цвет фона',PAL.bg)}${url?rng('dim','Затемнение картинки',0,90,'%'):''}`,
      head:()=>`${rng('ava','Размер аватара',60,180,'%')}
        <div class="cz-f"><div class="cz-l"><span>Форма аватара</span></div>${seg('round',[[50,'Круг'],[22,'Мягкий'],[0,'Квадрат']])}</div>
        ${rng('banh','Высота баннера',80,320)}
        <div class="cz-f"><div class="cz-l"><span>Выравнивание</span></div>${seg('align',[['center','По центру'],['left','Слева']])}</div>
        <div class="cz-f"><div class="cz-l"><span>Шрифт</span></div>${seg('font',[['','Обычный'],['serif','Антиква','font-family:serif'],['monospace','Моно','font-family:monospace'],['cursive','Рукопись','font-family:cursive']])}</div>`,
      blocks:()=>`<p class="cz-hint">Порядок блоков на странице. Ссылку и участников можно скрыть.</p>`+t.order.map((k,i)=>`<div class="cz-row"><span>${names[k]}</span><span class="cz-act">${k==='link'||k==='members'?`<button type="button" class="cz-tg${t.hide.includes(k)?'':' on'}" role="switch" aria-checked="${!t.hide.includes(k)}" aria-label="Показывать: ${names[k]}" data-hide="${k}"></button>`:''}<button type="button" class="cz-ic" aria-label="Выше" data-up="${i}"${i?'':' disabled'}>${I(ICO.up)}</button><button type="button" class="cz-ic" aria-label="Ниже" data-down="${i}"${i<t.order.length-1?'':' disabled'}>${I(ICO.down)}</button></span></div>`).join(''),
      deco:()=>`<p class="cz-hint">Надпись или эмодзи на фоне. Перетаскивайте их прямо на странице.</p>
        ${t.deco.map((o,i)=>`<div class="cz-card"><div class="cz-line"><input maxlength="40" data-d="${i}" data-f="t" value="${esc(o.t)}" placeholder="Текст"><label class="cz-s own on" style="--c:${o.c||'#ffffff'}"><input type="color" data-d="${i}" data-f="c" value="${o.c||'#ffffff'}"></label><button type="button" class="cz-ic" aria-label="Удалить" data-del="${i}">${I(ICO.x)}</button></div>
          <div class="cz-f"><div class="cz-l"><span>Размер</span><output data-o="d${i}s">${o.s}</output></div><input type="range" data-d="${i}" data-f="s" min="12" max="120" value="${o.s}"></div>
          <div class="cz-f"><div class="cz-l"><span>Поворот</span><output data-o="d${i}r">${o.r}°</output></div><input type="range" data-d="${i}" data-f="r" min="-180" max="180" value="${o.r}"></div></div>`).join('')}
        ${t.deco.length<30?`<button type="button" class="btn ghost sm cz-add" data-a="add">${I(ICO.plus)}Добавить надпись</button>`:''}`
    };
    function draw(){
      const old=panel.querySelector('.cz-body'),top=old?old.scrollTop:0;
      panel.classList.toggle('min',mini);
      panel.innerHTML=`<button type="button" class="cz-grab" data-a="min" aria-label="${mini?'Развернуть':'Свернуть'}"></button>
        <div class="cz-top"><b>Оформление</b><span><button type="button" class="cz-txt" data-a="cancel">Отмена</button><button type="button" class="btn sm" data-a="save">Сохранить</button></span></div>
        <div class="cz-tabs" role="tablist">${TABS.map(([k,n])=>`<button type="button" role="tab" aria-selected="${tab===k}" class="${tab===k?'on':''}" data-t="${k}">${n}</button>`).join('')}</div>
        <div class="cz-body">${pages[tab]()}</div>`;
      const b=panel.querySelector('.cz-body');if(b)b.scrollTop=top;
      const on=panel.querySelector('.cz-tabs .on');if(on)on.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    const move=(i,j)=>{if(j>=0&&j<t.order.length)[t.order[i],t.order[j]]=[t.order[j],t.order[i]]};
    panel.oninput=e=>{const n=e.target;
      if(n.type==='file'){const f=n.files[0];if(f){file=f;drop=false;url=URL.createObjectURL(f);draw()}return}
      if(n.dataset.d!==undefined){const o=t.deco[n.dataset.d],f=n.dataset.f,num=f==='s'||f==='r';o[f]=num?+n.value:n.value;
        const out=panel.querySelector(`[data-o="d${n.dataset.d}${f}"]`);if(out)out.textContent=n.value+(f==='r'?'°':'')}
      else if(n.dataset.k){t[n.dataset.k]=n.type==='range'?+n.value:n.value;
        const out=panel.querySelector(`[data-o="${n.dataset.k}"]`);if(out)out.textContent=n.value+(n.dataset.u||'')}
      apply()};
    panel.onchange=e=>{if(e.target.type==='color'&&e.target.dataset.k)draw()};
    panel.onclick=async e=>{const b=e.target.closest('button');if(!b)return;const q=b.dataset;
      if(q.t){tab=q.t;mini=false;askReset=false;draw();return}
      if(q.a==='min'){mini=!mini;draw();return}
      if(q.a==='cancel'){cancel();return}
      if(q.a==='save'){const fd=new FormData();fd.append('id',gid);fd.append('theme',JSON.stringify(t));if(file)fd.append('file',file);else if(drop)fd.append('remove','1');
        try{d=await api('/groups/theme',{method:'POST',form:fd});t=full(d.theme);plain=false;close();await loadBg();apply();toast('Сохранено')}catch(er){toast(er.message,1)}return}
      if(q.a==='reset'){if(!askReset){askReset=true;draw();return}askReset=false;t=full({});url='';file=null;drop=true}
      if(q.a==='nobg'){url='';file=null;drop=true}
      if(q.a==='add'&&t.deco.length<30){t.deco.push({t:'Текст',x:40,y:80,s:40,r:0,c:''});tab='deco'}
      if(q.p!==undefined)Object.assign(t,PRESETS[+q.p].v);
      if(q.c!==undefined)t[q.c]=q.v;
      if(q.s!==undefined)t[q.s]=q.s==='round'?+q.v:q.v;
      if(q.del!==undefined)t.deco.splice(+q.del,1);
      if(q.up!==undefined)move(+q.up,q.up-1);
      if(q.down!==undefined)move(+q.down,+q.down+1);
      if(q.hide)t.hide=t.hide.includes(q.hide)?t.hide.filter(k=>k!==q.hide):[...t.hide,q.hide];
      draw();apply()};
    dragSheet(panel,'.cz-grab,.cz-top',()=>{if(!panel.classList.contains('min'))panel.querySelector('.cz-grab').click()});
    draw();apply();
  }
  obs.observe(el,{childList:true});apply();
}
/* потянуть за верх: вверх — на весь экран, вниз — свернуть/закрыть */
function dragSheet(p,handle,down){
  let y=null,h=0,moved=false;
  const hit=e=>typeof handle==='string'?e.target.closest(handle):handle.contains(e.target)&&handle;
  p.addEventListener('pointerdown',e=>{const t=hit(e);moved=false;if(!t||e.target.closest('button:not(.cz-grab)'))return;y=e.clientY;h=p.offsetHeight});
  p.addEventListener('pointermove',e=>{if(y===null)return;const d=y-e.clientY;if(Math.abs(d)>8)moved=true;if(moved){if(!p.hasPointerCapture(e.pointerId))p.setPointerCapture(e.pointerId);p.style.height=Math.max(90,h+d)+'px';p.style.maxHeight='100%'}});
  const end=e=>{if(y===null)return;const d=y-e.clientY,from=p.offsetHeight;y=null;p.style.height=p.style.maxHeight='';
    if(moved&&document.documentElement.hasAttribute('data-jelly'))requestAnimationFrame(()=>{if(p.isConnected)p.animate([{height:from+'px'},{height:p.offsetHeight+'px'}],{duration:480,easing:getComputedStyle(document.documentElement).getPropertyValue('--jl').trim()||'ease-out'})});
    if(d>50){if(p.classList.contains('min'))p.querySelector('.cz-grab').click();else p.classList.add('full')}
    else if(d<-50){if(p.classList.contains('full'))p.classList.remove('full');else down()}};
  p.addEventListener('pointerup',end);p.addEventListener('pointercancel',end);
}
/* сообщение под пальцем: и по самому пузырю, и по пустому месту в той же строке */
function rowAt(t,y){
  if(!t||!t.closest)return null;
  const r=t.closest('.mrow[data-mid]');if(r)return r;
  const log=t.closest('#log');if(!log||t.closest('button,a,input,.mrow'))return null;
  for(const n of log.querySelectorAll('.mrow[data-mid]')){const b=n.getBoundingClientRect();if(y>=b.top&&y<=b.bottom)return n}
  return null;
}
