/* ===== истории как в Telegram (tools/stories/stories.js) =====
   Ряд кружков вверху «Чатов»: своя история + истории тех, с кем есть переписка. Просмотр на весь экран:
   полоски времени, тап справа/слева, удержание — пауза, свайп вниз — закрыть, ответ автору в личку.
   Бэкенд: forum_stories.py (GET/POST /stories, /stories/view, /stories/viewers, /stories/delete). */
const STORIES=(()=>{
  const PAL=[['#6a46e0','#ff5c8a'],['#0f9b8e','#3ddc97'],['#f7971e','#ffd200'],['#ee0979','#ff6a00'],['#1e3c72','#2a5298'],['#232526','#414345'],['#8e2de2','#4a00e0'],['#f857a6','#ff5858']];
  const SVGX='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const SVGP='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
  const HEX=/^#[0-9a-f]{6}$/i;
  let data={mine:[],users:[]},cur=null,openV=null;
  const fail=e=>toast(e&&e.message?e.message:'Ошибка',1);
  const me=()=>S.me||{id:0,name:'Я'};
  const ava=u=>`<span class="av l">${esc((u.name||'?').trim().charAt(0).toUpperCase())}${u.av===false?'':`<img data-bsrc="/forum/api/avatar/${u.id}${S.avv?'?v='+S.avv:''}" onerror="this.remove()" alt="">`}</span>`;
  const groups=()=>[...(data.mine.length?[{user:me(),items:data.mine,mine:true}]:[]),...data.users];
  async function load(){try{const r=await api('/stories');data={mine:r.mine||[],users:r.users||[]};rings()}catch(e){}}

  /* кольцо вокруг аватарок всех, у кого есть активная история */
  function rings(){
    let st=document.getElementById('stRings');
    if(!st){st=document.createElement('style');st.id='stRings';document.head.appendChild(st)}
    const sel=[...(data.mine.length?[me().id]:[]),...data.users.map(g=>g.user.id)].map(Number).filter(Boolean).flatMap(i=>{const a='/forum/api/avatar/'+i;
      return [`.av[data-href="#/u/${i}"]`,`:has(>[data-bsrc="${a}"])`,`:has(>[data-bsrc^="${a}?"])`]});
    st.textContent=sel.length?`:is(${sel.join(',')}):not(.stA *):not(.stTop *){animation:stRing 1.6s linear infinite!important}`:'';
  }
  setTimeout(function poll(){const n=S.token&&!document.hidden;(n?load():Promise.resolve()).then(()=>setTimeout(poll,S.token?45000:2000))},1500);
  /* ---------- ряд кружков ---------- */
  function draw(){
    if(!cur||!cur.box.isConnected)return;
    const has=data.mine.length;
    cur.box.innerHTML=`<div class="stI" data-st="m"><span class="stA${has?' new':' emp'}">${ava(me())}<i class="stP" data-stadd="1">${SVGP}</i></span><small>Моя история</small></div>`
      +data.users.map((g,i)=>`<div class="stI" data-st="${i}"><span class="stA${g.unseen?' new':''}">${ava(g.user)}</span><small>${esc(String(g.user.name||'').split(' ')[0].slice(0,12))}</small></div>`).join('');
  }
  async function mount(box,el){
    cur={box,el};box.className='stR';
    box.onclick=e=>{
      if(e.target.closest('[data-stadd]')){e.stopPropagation();menu();return}
      const t=e.target.closest('[data-st]');if(!t)return;
      if(t.dataset.st==='m'){if(data.mine.length)view(0);else menu()}
      else view(+t.dataset.st+(data.mine.length?1:0))};
    draw();await load();draw();
    const tm=setInterval(async()=>{if(!el.isConnected){clearInterval(tm);if(cur&&cur.el===el)cur=null;return}if(openV)return;await load();draw()},45000);
  }

  /* ---------- просмотр ---------- */
  function view(gi){
    const G_=groups();if(!G_.length||openV)return;
    let ii=0,raf=0,t0=0,el_=0,dur=6000,done=false,tok=0,sx=0,sy=0;const paused=new Set();
    const start=g=>{if(g.mine)return 0;const k=g.items.findIndex(x=>!x.seen);return k<0?0:k};
    ii=start(G_[gi]);
    const v=document.createElement('div');v.className='stV';
    v.innerHTML='<div class="stBox"><div class="stBars"></div><div class="stTop"></div><div class="stMed"></div><div class="stCap"></div><div class="stBot"></div><div class="stZ"><i data-p></i><i data-n></i></div></div>';
    document.body.appendChild(v);document.body.classList.add('stOpen');openV=v;
    const q=s=>v.querySelector(s);
    function show(){
      cancelAnimationFrame(raf);const my=++tok,g=G_[gi],it=g.items[ii];
      q('.stBars').innerHTML=g.items.map((_,k)=>`<i><b style="width:${k<ii?100:0}%"></b></i>`).join('');
      q('.stTop').innerHTML=`${ava(g.user)}<span class="stN"><b>${esc(g.mine?'Моя история':g.user.name)}</b><small>${esc(ago(it.ts))}</small></span>${g.mine?'<button class="stBtn" data-del type="button" aria-label="Удалить">🗑</button>':''}<button class="stBtn" data-x type="button" aria-label="Закрыть">${SVGX}</button>`;
      const med=q('.stMed');
      if(it.kind==='video'){med.className='stMed ph';med.style.background='';med.innerHTML=`<span class="stSp"></span><video data-bsrc="${esc(it.img)}" playsinline webkit-playsinline preload="auto"></video>`}
      else if(it.kind==='photo'){med.className='stMed ph';med.style.background='';med.innerHTML=`<span class="stSp"></span><img data-bsrc="${esc(it.img)}" alt="">`}
      else{const p=String(it.bg||'').split(','),a=HEX.test(p[0])?p[0]:'#6a46e0',b=HEX.test(p[1])?p[1]:a,n=it.text.length;
        med.className='stMed tx';med.style.background=`linear-gradient(160deg,${a},${b})`;
        med.innerHTML=`<div class="stTxt" style="font-size:${n>160?20:n>70?26:34}px">${esc(it.text)}</div>`}
      q('.stCap').innerHTML=it.kind!=='text'&&it.text?esc(it.text):'';
      q('.stBot').innerHTML=g.mine?`<button class="stViews" data-vw type="button">👁 ${it.views||0}</button>`
        :`<input class="stIn" maxlength="500" placeholder="Ответить…" autocomplete="off"><button class="stBtn" data-lk type="button" aria-label="Нравится">❤️</button><button class="stBtn" data-sd type="button" aria-label="Отправить">➤</button>`;
      if(!g.mine&&!it.seen){it.seen=true;g.unseen=g.items.filter(x=>!x.seen).length;post_('/stories/view',{id:it.id}).catch(()=>{})}
      const img=med.querySelector('img');
      const go=()=>{if(my!==tok)return;const sp=med.querySelector('.stSp');if(sp)sp.remove();dur=it.kind==='photo'?6000:Math.min(12000,3500+it.text.length*55);el_=0;t0=performance.now();raf=requestAnimationFrame(tick)};
      const vd=med.querySelector('video');
      if(vd){vd.onloadeddata=go;vd.onerror=()=>{if(my===tok){toast('Это видео не воспроизводится на устройстве',1);next()}}}
      else if(img){img.onload=go;img.onerror=()=>{if(my===tok){toast('Не удалось загрузить историю',1);next()}}}else go();
    }
    function tick(now){
      if(done)return;
      const pv=q('.stMed video');
      if(pv){const b=q('.stBars i:nth-child('+(ii+1)+') b');
        if(paused.size)pv.pause();
        else if(pv.paused&&!pv.ended&&!pv.dataset.busy){pv.dataset.busy=1;pv.play().catch(()=>{pv.muted=true;return pv.play()}).catch(()=>{}).then(()=>delete pv.dataset.busy)}
        if(pv.ended){next();return}
        if(b&&pv.duration<Infinity)b.style.width=pv.currentTime/pv.duration*100+'%';
        raf=requestAnimationFrame(tick);return}
      if(paused.size){t0=now-el_;raf=requestAnimationFrame(tick);return}
      el_=now-t0;const bar=q('.stBars i:nth-child('+(ii+1)+') b');if(bar)bar.style.width=Math.min(100,el_/dur*100)+'%';
      if(el_>=dur){next();return}
      raf=requestAnimationFrame(tick)}
    function next(){if(ii<G_[gi].items.length-1){ii++;show()}else if(gi<G_.length-1){gi++;ii=start(G_[gi]);show()}else close()}
    function prev(){if(ii>0){ii--;show()}else if(gi>0){gi--;ii=0;show()}else show()}
    function close(){if(done)return;done=true;cancelAnimationFrame(raf);clearTimeout(hold.t);
      document.removeEventListener('keydown',key);removeEventListener('hashchange',close);document.removeEventListener('visibilitychange',vis);
      v.remove();document.body.classList.remove('stOpen');openV=null;draw();load().then(draw)}
    const reply=async t=>{try{await post_('/messages',{peer:G_[gi].user.id,text:'↩ Ответ на историю: '+t});toast('Отправлено')}catch(e){fail(e)}};
    async function del(){
      paused.add('d');const ok=await confirmBox('Удалить эту историю?');paused.delete('d');if(!ok)return;
      const g=G_[gi],it=g.items[ii];try{await post_('/stories/delete',{id:it.id})}catch(e){fail(e);return}
      g.items.splice(ii,1);
      if(!g.items.length){G_.splice(gi,1);if(gi>=G_.length)return close();ii=start(G_[gi])}else if(ii>=g.items.length)ii=g.items.length-1;
      show()}
    async function viewers(){
      paused.add('w');
      try{const r=await api('/stories/viewers?id='+G_[gi].items[ii].id);
        await sheet(r.items.length?r.items.map(x=>({t:esc(x.user.name)+' <small style="opacity:.6">· '+esc(ago(x.ts))+'</small>'})):[{t:'Пока никто не смотрел'}],'Просмотры')}catch(e){fail(e)}
      paused.delete('w')}
    /* удержание — пауза, тап — переключение, свайп вниз — закрыть */
    const hold={t:0,on:false};
    v.addEventListener('pointerdown',e=>{if(!e.target.closest('.stZ'))return;sx=e.clientX;sy=e.clientY;hold.on=false;clearTimeout(hold.t);hold.t=setTimeout(()=>{hold.on=true;paused.add('h');v.classList.add('held')},220)});
    const rel=()=>{clearTimeout(hold.t);if(hold.on){paused.delete('h');v.classList.remove('held')}};
    v.addEventListener('pointerup',e=>{const z=e.target.closest('.stZ i'),was=hold.on;rel();if(!z)return;
      const dx=e.clientX-sx,dy=e.clientY-sy;
      if(dy>110&&Math.abs(dx)<90)return close();
      if(!was&&Math.abs(dx)<14&&Math.abs(dy)<14)z.hasAttribute('data-p')?prev():next()});
    v.addEventListener('pointercancel',rel);
    v.addEventListener('focusin',e=>{if(e.target.matches&&e.target.matches('.stIn'))paused.add('f')});
    v.addEventListener('focusout',e=>{if(e.target.matches&&e.target.matches('.stIn'))paused.delete('f')});
    v.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches&&e.target.matches('.stIn')){const t=e.target.value.trim();if(t){e.target.value='';e.target.blur();reply(t)}}});
    v.addEventListener('click',e=>{
      if(e.target.closest('[data-x]'))return close();
      if(e.target.closest('[data-del]'))return del();
      if(e.target.closest('[data-vw]'))return viewers();
      if(e.target.closest('[data-lk]'))return reply('❤️');
      if(e.target.closest('[data-sd]')){const i=q('.stIn'),t=i.value.trim();if(t){i.value='';i.blur();reply(t)}}});
    const key=e=>{if(e.target.matches&&e.target.matches('input,textarea'))return;if(e.key==='Escape')close();else if(e.key==='ArrowRight')next();else if(e.key==='ArrowLeft')prev()};
    const vis=()=>{document.hidden?paused.add('v'):paused.delete('v')};
    document.addEventListener('keydown',key);addEventListener('hashchange',close);document.addEventListener('visibilitychange',vis);
    show();
  }

  /* ---------- создание ---------- */
  function menu(){
    const bg=document.createElement('div');bg.className='sheet-bg';
    const tile=(k,ic,t,s)=>`<button type="button" class="stTile ${k}" data-k="${k}"><i>${ic}</i><b>${t}</b><small>${s}</small></button>`;
    bg.innerHTML=`<div class="sheet stMenu"><div class="cs-grip"></div><h3>Новая история</h3><div class="stTiles">${tile('p','📷','Фото','из галереи')}${tile('v','🎬','Видео','до 25 МБ')}${tile('t','✍️','Текст','на цветном фоне')}</div></div>`;
    document.body.appendChild(bg);
    bg.onclick=e=>{const b=e.target.closest('[data-k]');if(!b){if(e.target===bg)bg.remove();return}
      bg.remove();const k=b.dataset.k;if(k==='t')return compose('text');
      const kind=k==='v'?'video':'image';
      pickFiles(kind+'/*',async fs=>{const f=await fixType(fs[0]);
        if(!f||!f.type.startsWith(kind+'/'))return toast(k==='v'?'Нужно видео (MP4, MOV, WebM)':'Нужна картинка',1);
        if(k==='v'&&f.size>25*1024*1024)return toast('Видео должно быть до 25 МБ',1);
        compose(k==='v'?'video':'photo',f)})};
  }
  function compose(mode,file){
    const c=document.createElement('div');c.className='stC';
    let pi=0,hours=24;const url=file?URL.createObjectURL(file):'';
    c.innerHTML=`<div class="stCt"><button class="stBtn" data-x type="button" aria-label="Закрыть">${SVGX}</button><b>Новая история</b><span style="width:40px"></span></div>
      <div class="stCm ${mode==='text'?'tx':'ph'}">${mode==='video'?`<video src="${url}" autoplay muted loop playsinline controls></video>`:mode==='photo'?`<img src="${url}" alt="">`:'<textarea class="stTa" maxlength="400" placeholder="Напишите что-нибудь…"></textarea>'}</div>
      <div class="stCf">${mode!=='text'?'<input class="stIn" maxlength="200" placeholder="Подпись (необязательно)" autocomplete="off">':'<div class="stPal">'+PAL.map((p,i)=>`<i data-pal="${i}" class="${i?'':'on'}" style="background:linear-gradient(135deg,${p[0]},${p[1]})"></i>`).join('')+'</div>'}
      <div class="stHr">Показывать: ${[6,12,24,48].map(h=>`<button type="button" data-h="${h}" class="${h===24?'on':''}">${h} ч</button>`).join('')}</div>
      <button class="btn" data-pub type="button">Опубликовать</button></div>`;
    document.body.appendChild(c);document.body.classList.add('stOpen');
    const q=s=>c.querySelector(s),setBg=()=>{if(mode==='text')q('.stCm').style.background=`linear-gradient(160deg,${PAL[pi][0]},${PAL[pi][1]})`};setBg();
    const close=()=>{c.remove();document.body.classList.remove('stOpen');if(url)URL.revokeObjectURL(url)};
    c.addEventListener('click',async e=>{
      if(e.target.closest('[data-x]'))return close();
      const pl=e.target.closest('[data-pal]');if(pl){pi=+pl.dataset.pal;c.querySelectorAll('[data-pal]').forEach(n=>n.classList.toggle('on',n===pl));setBg();return}
      const hb=e.target.closest('[data-h]');if(hb){hours=+hb.dataset.h;c.querySelectorAll('[data-h]').forEach(n=>n.classList.toggle('on',n===hb));return}
      if(!e.target.closest('[data-pub]'))return;
      const btn=q('[data-pub]'),fd=new FormData();fd.append('hours',hours);
      if(mode!=='text'){fd.append('text',q('.stIn').value.trim());const f=mode==='video'?file:await compress(file);
        if(mode==='photo'&&f.size>4*1024*1024){toast('Картинка слишком большая (до 4 МБ)',1);return}
        fd.append('file',f,f.name||'s.jpg')}
      else{const t=q('.stTa').value.trim();if(!t){toast('Напишите текст истории',1);return}fd.append('text',t);fd.append('bg',PAL[pi].join(','))}
      btn.disabled=true;btn.textContent='Публикую…';
      try{await api('/stories',{method:'POST',form:fd});close();toast('История опубликована');await load();draw()}
      catch(er){fail(er);btn.disabled=false;btn.textContent='Опубликовать'}});
  }
  return{mount,refresh:async()=>{await load();draw()}};
})();
