const EXTRA=(()=>{
  const fail=e=>toast(e.message,1);
  const modal=()=>{const bg=document.createElement('div');bg.className='sheet-bg';bg.innerHTML='<div class="sheet xbox"></div>';bg.onclick=e=>{if(e.target===bg)bg.remove()};document.body.appendChild(bg);return bg.firstChild};
  const foot=m=>m.views===undefined||m.tmp?'':`<div class="xfoot"><span>👁 ${m.views}</span><button type="button" data-cm="${m.id}">💬 ${m.cm?'Комментарии: '+m.cm:'Комментировать'}</button></div>`;
  async function comments(gid,mid,done){
    const box=modal();
    const draw=r=>{box.innerHTML='<b>Комментарии</b>'+(r.items.map(c=>`<div class="xrow"><span><b>${esc(c.name)}</b>\n${esc(c.text)}</span><span>${r.admin&&!c.mine?`<button class="xbar" data-mute="${c.uid}">🔇</button>`:''}${r.admin||c.mine?`<button class="xbar" data-del="${c.id}">✕</button>`:''}</span></div>`).join('')||'<span>Пока пусто</span>')+'<textarea rows="2" maxlength="1000" placeholder="Комментарий"></textarea><button class="btn" data-send>Отправить</button>';
      const post=b=>post_('/groups/comments',{id:gid,mid,...b}).then(x=>{draw(x);done()}).catch(fail);
      box.querySelector('[data-send]').onclick=()=>{const t=box.querySelector('textarea').value.trim();if(t)post({text:t})};
      box.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>post({del:b.dataset.del}));
      box.querySelectorAll('[data-mute]').forEach(b=>b.onclick=()=>mute(gid,+b.dataset.mute))};
    try{draw(await api('/groups/comments?id='+gid+'&mid='+mid))}catch(e){box.parentNode.remove();fail(e)}
  }
  async function mute(gid,uid){
    const r=await sheet([{t:'На 15 минут',k:15},{t:'На час',k:60},{t:'На сутки',k:1440},{t:'На неделю',k:10080},{t:'Отмена',k:0}],'Запретить писать');
    if(r&&r.k)post_('/groups/mod',{id:gid,act:'mute',uid,min:r.k}).then(()=>toast('Участник заглушён')).catch(fail);
  }
  async function panel(o){
    const box=modal(),channel=o.grp.kind==='channel',call=b=>post_('/groups/mod',{id:o.peer,...b});
    const draw=r=>{
      box.innerHTML=`<b>Отправка</b><textarea rows="3" placeholder="Текст поста">${esc(o.ta.value)}</textarea><label><input type="checkbox" data-s> Без звука</label><input type="datetime-local"><button class="btn" data-now>Отправить сейчас</button><button class="btn" data-later>Запланировать</button>`
      +r.scheduled.map(s=>`<div class="xrow"><span>${new Date(s.at*1000).toLocaleString('ru-RU')}${s.silent?' 🔕':''}\n${esc(s.text)}</span><button class="xbar" data-un="${s.id}">✕</button></div>`).join('')
      +(channel?'':'<b>Медленный режим</b><div class="xrow" style="flex-wrap:wrap">'+[[0,'Выкл'],[10,'10 с'],[30,'30 с'],[60,'1 мин'],[300,'5 мин'],[900,'15 мин'],[3600,'1 ч']].map(([v,t])=>`<button class="btn" data-slow="${v}">${r.slow===v?'✓ ':''}${t}</button>`).join('')+'</div>')
      +r.mutes.map(u=>`<div class="xrow"><span>🔇 ${esc(u.name)}</span><button class="btn" data-um="${u.uid}">Снять</button></div>`).join('');
      const q=s=>box.querySelector(s),text=()=>q('textarea').value.trim(),silent=()=>q('[data-s]').checked;
      const run=b=>call(b).then(draw).catch(fail),sent=()=>{o.ta.value='';o.ta.dispatchEvent(new Event('input'))};
      q('[data-now]').onclick=()=>{if(text())post_('/groups/send',{id:o.peer,text:text(),silent:silent()}).then(()=>{sent();box.parentNode.remove();o.reload()}).catch(fail)};
      q('[data-later]').onclick=()=>{const at=new Date(q('[type=datetime-local]').value).getTime()/1000;if(!at)return toast('Выберите время',1);call({act:'schedule',text:text(),silent:silent(),at}).then(x=>{sent();draw(x);toast('Запланировано')}).catch(fail)};
      box.querySelectorAll('[data-un]').forEach(b=>b.onclick=()=>run({act:'unschedule',sid:b.dataset.un}));
      box.querySelectorAll('[data-slow]').forEach(b=>b.onclick=()=>run({act:'slow',sec:+b.dataset.slow}));
      box.querySelectorAll('[data-um]').forEach(b=>b.onclick=()=>run({act:'mute',uid:+b.dataset.um,min:0}));
    };
    call({act:'state'}).then(draw).catch(e=>{box.parentNode.remove();fail(e)});
  }
  function bar(form,get){
    let b=form.querySelector('[data-xbar]');const o=get();
    if(!o.grp.admin){if(b)b.remove();return}
    if(!b){b=document.createElement('button');b.type='button';b.className='xbar';b.dataset.xbar=1;b.textContent='⏱';b.title='Отложить, без звука, модерация';form.prepend(b)}
    b.onclick=()=>panel(get());
  }
  const XC=['','#e5484d','#f76b15','#d6a100','#30a46c','#0090ff','#8e4ec6','#e93d82'];
  async function profile(el,gid){
    let l,i;try{[l,i]=await Promise.all([api('/groups/look?id='+gid),api('/groups/info?id='+gid)])}catch(e){return}
    const put=()=>{const h=$('.ginfo-h',el);if(!h||h.dataset.xl)return;h.dataset.xl=1;
      const t=$('h2',h);if(l.color){t.style.color=l.color;h.style.borderBottom='3px solid '+l.color}
      if(l.emoji)t.append(' '+l.emoji);
      if(l.banner){const b=document.createElement('div');b.className='xban';b.dataset.bbg='/forum/api/groups/banner/'+gid+'?v='+l.banner;h.prepend(b)}
      if(i.admin){const b=document.createElement('button');b.type='button';b.className='btn ghost sm';b.textContent='🎨 Оформление';b.onclick=edit;h.append(b)}};
    function edit(){
      const box=modal();let color=l.color,remove=false;
      box.innerHTML=`<b>Оформление</b><label>Баннер (лучше широкий)<br><input type="file" accept="image/jpeg,image/png,image/webp"></label>${l.banner?'<label><input type="checkbox"> Убрать баннер</label>':''}<div class="xrow">${XC.map(c=>`<button type="button" class="xdot" data-c="${c}" style="background:${c||'transparent'}">${c===color?'✓':c?'':'∅'}</button>`).join('')}</div><textarea rows="1" data-e placeholder="Эмодзи-статус, например 🔥">${esc(l.emoji)}</textarea><button class="btn">Сохранить</button>`;
      box.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{color=b.dataset.c;box.querySelectorAll('[data-c]').forEach(x=>x.textContent=x===b?'✓':x.dataset.c?'':'∅')});
      box.querySelector('.btn').onclick=async()=>{const fd=new FormData(),f=box.querySelector('[type=file]').files[0],rm=box.querySelector('[type=checkbox]');
        fd.append('id',gid);fd.append('color',color);fd.append('emoji',box.querySelector('[data-e]').value);
        if(rm&&rm.checked)fd.append('remove','1');else if(f)fd.append('file',f);
        try{l=await api('/groups/look',{method:'POST',form:fd});box.parentNode.remove();
          const h=$('.ginfo-h',el);h.querySelectorAll('.xban,.btn').forEach(n=>n.remove());const t=$('h2',h);t.textContent=i.title=(await api('/groups/info?id='+gid)).title;t.style.color=h.style.borderBottom='';delete h.dataset.xl;put()}catch(e){fail(e)}};
    }
    new MutationObserver(put).observe(el,{childList:true,subtree:true});put();
  }
  return{profile,foot,comments,mute,bar};
})();
