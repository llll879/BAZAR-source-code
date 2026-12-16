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
    if(info.admin&&!panel){const h=$('.ginfo-h',el);if(h&&!h.querySelector('.xfull')){const b=document.createElement('button');b.type='button';b.className='btn xfull';b.textContent='✨ Режим полной кастомизации';b.onclick=open;h.append(b)}}
    obs.takeRecords();
  }
  function open(){
    panel=document.createElement('div');panel.className='xpanel';document.body.append(panel);
    el.querySelectorAll('.xfull').forEach(n=>n.remove());
    const close=()=>{panel.remove();panel=null;file=null;drop=false;removeEventListener('hashchange',cancel)};
    const cancel=()=>{t=full(d.theme);close();loadBg().then(apply)};
    addEventListener('hashchange',cancel);
    const range=(k,label,a,b)=>`<label>${label}<input type="range" data-k="${k}" min="${a}" max="${b}" value="${t[k]}"></label>`;
    const color=(k,label)=>`<label>${label} <input type="color" data-k="${k}" value="${t[k]||'#222222'}"></label>`;
    const sel=(k,list)=>`<select data-k="${k}">${list.map(([v,n])=>`<option value="${v}"${t[k]===v?' selected':''}>${n}</option>`).join('')}</select>`;
    function draw(){
      const top=panel.scrollTop;
      panel.innerHTML=`<div class="xrow"><button class="btn" data-a="save">Сохранить</button><button class="btn ghost" data-a="cancel">Отмена</button><button class="btn ghost" data-a="reset">Сбросить всё</button></div>
      <b>Фон</b><input type="file" accept="image/jpeg,image/png,image/webp">${url?'<button class="btn ghost" data-a="nobg">Убрать картинку</button>':''}${color('bg','Цвет фона')}${range('dim','Затемнение',0,90)}
      <b>Цвета и формы</b>${color('text','Текст')}${color('card','Карточки')}${color('btn','Кнопки')}${range('alpha','Плотность карточек',0,100)}${range('blur','Размытие',0,20)}${range('radius','Скругление',0,32)}
      <b>Шапка</b>${range('ava','Размер аватара',60,180)}${range('round','Форма аватара',0,50)}${range('banh','Высота баннера',80,320)}${sel('align',[['center','По центру'],['left','Слева']])}${sel('font',[['','Обычный шрифт'],['serif','С засечками'],['monospace','Моно'],['cursive','Рукописный']])}
      <b>Порядок блоков</b>${t.order.map((k,i)=>`<div class="xrow"><span>${names[k]}</span><span>${k==='link'||k==='members'?`<button class="xbar" data-hide="${k}">${t.hide.includes(k)?'🙈':'👁'}</button>`:''}<button class="xbar" data-up="${i}">▲</button><button class="xbar" data-down="${i}">▼</button></span></div>`).join('')}
      <b>Надписи и эмодзи (перетаскивайте пальцем)</b><button class="btn ghost" data-a="add">+ Добавить</button>${t.deco.map((o,i)=>`<div class="xdeco"><input maxlength="40" data-d="${i}" data-f="t" value="${esc(o.t)}"><input type="color" data-d="${i}" data-f="c" value="${o.c||'#ffffff'}"><button class="xbar" data-del="${i}">✕</button><label>Размер<input type="range" data-d="${i}" data-f="s" min="12" max="120" value="${o.s}"></label><label>Поворот<input type="range" data-d="${i}" data-f="r" min="-180" max="180" value="${o.r}"></label></div>`).join('')}`;
      panel.scrollTop=top;
    }
    const move=(i,j)=>{if(j>=0&&j<t.order.length)[t.order[i],t.order[j]]=[t.order[j],t.order[i]]};
    panel.oninput=e=>{const n=e.target;
      if(n.type==='file'){const f=n.files[0];if(f){file=f;drop=false;url=URL.createObjectURL(f);draw()}}
      else if(n.dataset.d!==undefined){const o=t.deco[n.dataset.d],f=n.dataset.f;o[f]=f==='s'||f==='r'?+n.value:n.value}
      else if(n.dataset.k)t[n.dataset.k]=n.type==='range'?+n.value:n.value;
      apply()};
    panel.onclick=async e=>{const b=e.target.closest('button');if(!b)return;const q=b.dataset;
      if(q.a==='cancel'){cancel();return}
      if(q.a==='save'){const fd=new FormData();fd.append('id',gid);fd.append('theme',JSON.stringify(t));if(file)fd.append('file',file);else if(drop)fd.append('remove','1');
        try{d=await api('/groups/theme',{method:'POST',form:fd});t=full(d.theme);plain=false;close();await loadBg();apply();toast('Сохранено')}catch(er){toast(er.message,1)}return}
      if(q.a==='reset'){t=full({});url='';file=null;drop=true}
      if(q.a==='nobg'){url='';file=null;drop=true}
      if(q.a==='add'&&t.deco.length<30)t.deco.push({t:'✨',x:40,y:80,s:40,r:0,c:''});
      if(q.del!==undefined)t.deco.splice(+q.del,1);
      if(q.up!==undefined)move(+q.up,q.up-1);
      if(q.down!==undefined)move(+q.down,+q.down+1);
      if(q.hide)t.hide=t.hide.includes(q.hide)?t.hide.filter(k=>k!==q.hide):[...t.hide,q.hide];
      draw();apply()};
    draw();apply();
  }
  obs.observe(el,{childList:true});apply();
}
