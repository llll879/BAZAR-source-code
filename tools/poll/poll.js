/* ===== опросы в группах и каналах (tools/poll/poll.js, бэкенд — forum_groups.py: /groups/poll/create и /groups/poll/vote) =====
   • POLL.card(m, mine, tk) — карточка опроса в чате (по образцу giftBubble): сообщение приходит с сервера с полем m.poll.
   • POLL.paint(log)        — после отрисовки списка: полоски плавно «доезжают» до новых значений (только transform/opacity).
   • POLL.tap(m, i, io)     — тап по варианту (i = -1 — отозвать голос): голос виден сразу, на сервер уходит в фоне, при ошибке откатывается.
   • POLL.create(send)      — окно «Опрос» из меню вложений («скрепка»). */
const POLL=(()=>{
  const seen=new Map();                              // id сообщения -> что было нарисовано в прошлый раз (чтобы анимация шла от старых значений, а не с нуля)
  const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const plural=(n,a,b,c)=>{const m=n%100,k=n%10;return m>10&&m<20?c:k===1?a:k>1&&k<5?b:c};
  const closed=p=>!!p.closed||(!!p.closes&&p.closes<=Date.now()/1000);
  const left=p=>{if(!p.closes||closed(p))return'';const s=Math.max(0,p.closes-Date.now()/1000),h=Math.floor(s/3600),m=Math.ceil((s%3600)/60);
    return h>=1?'ещё '+h+' ч':'ещё '+Math.max(1,m)+' мин'};
  /* подпись состояния для сравнения строк в чате: пока она не поменялась, карточка не перерисовывается */
  const sig=p=>'q'+p.voters+':'+p.opts.map(o=>o.n+(o.mine?'m':'')).join(',')+(closed(p)?'c':left(p));
  const CK='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function card(m,vme,tk){
    const p=m.poll,cl=closed(p),tot=p.voters||0,mine=p.opts.some(o=>o.mine);
    const rows=p.opts.map((o,i)=>{const v=tot?o.n/tot:0,pc=Math.round(v*100);
      const w=o.who&&o.who.length?o.who.map(esc).join(', ')+(o.n>o.who.length?' +'+(o.n-o.who.length):''):'';
      return `<button type="button" class="pl-o${o.mine?' on':''}" data-po="${i}"${cl?' disabled':''} aria-pressed="${!!o.mine}"><span class="pl-ck${p.multi?' sq':''}">${CK}</span><span class="pl-t">${esc(o.t)}</span><b class="pl-p">${pc}%</b><i class="pl-b"><i class="pl-f" data-v="${v}" style="transform:scaleX(${v})"></i></i>${w?`<small class="pl-w">${w}</small>`:''}</button>`}).join('');
    const info=cl?'Опрос завершён':left(p);
    return `<div class="msg poll${vme?' me':''}${cl?' cl':''}" data-pmid="${m.id}"><div class="pl-q">${esc(p.q)}</div><div class="pl-sub">${p.anon?'Анонимный опрос':'Открытый опрос'}${p.multi?' · можно несколько ответов':''}</div>${rows}`+
      `<div class="pl-ft"><span>${tot} ${plural(tot,'голос','голоса','голосов')}${info?' · '+info:''}</span>${mine&&!cl?'<button type="button" class="pl-un" data-pr="1">Отозвать голос</button>':''}</div><small>${tk||''}</small></div>`}
  function paint(root){
    const quiet=calm();
    (root||document).querySelectorAll('.poll[data-pmid]').forEach(c=>{
      const id=c.dataset.pmid,old=seen.get(id),fs=[...c.querySelectorAll('.pl-f')],os=[...c.querySelectorAll('.pl-o')],vs=fs.map(f=>+f.dataset.v||0),ms=os.map(o=>o.classList.contains('on'));
      seen.set(id,{v:vs,m:ms});if(seen.size>300)seen.delete(seen.keys().next().value);
      if(quiet)return;
      fs.forEach((f,i)=>{const a=old?old.v[i]||0:0,b=vs[i];
        if(f.animate&&a!==b)f.animate([{transform:'scaleX('+a+')'},{transform:'scaleX('+b+')'}],{duration:640,easing:'cubic-bezier(.22,1,.36,1)'});   // только transform
        const pe=os[i].querySelector('.pl-p');if(old&&a!==b&&pe&&pe.animate)pe.animate([{opacity:.25},{opacity:1}],{duration:420,easing:'ease-out'})});
      os.forEach((o,i)=>{if(ms[i]&&!(old&&old.m[i])){const k=o.querySelector('.pl-ck svg');if(k&&k.animate)k.animate([{transform:'scale(.2)',opacity:0},{transform:'scale(1.25)',opacity:1,offset:.6},{transform:'scale(1)',opacity:1}],{duration:380,easing:'ease-out'})}})})}
  function tap(m,i,io){
    const p=m.poll;if(!p||m.tmp)return;
    if(closed(p)){toast('Опрос завершён');io.paint();return}
    const was=p.opts.map(o=>!!o.mine);
    let want=p.opts.map((o,k)=>i<0?false:k===i?(p.multi?!was[k]:true):(p.multi?was[k]:false));
    if(want.every((x,k)=>x===was[k]))return;           // в опросе с одним ответом повторный тап по выбранному ничего не меняет (отозвать — отдельной кнопкой)
    const apply=(w,prev)=>{p.opts.forEach((o,k)=>{o.n+=(w[k]?1:0)-(prev[k]?1:0);o.mine=w[k]});p.voters=Math.max(0,(p.voters||0)+(w.some(Boolean)?1:0)-(prev.some(Boolean)?1:0))};
    apply(want,was);io.paint();typeof vib==='function'&&vib(8);
    p._q=(p._q||Promise.resolve()).then(()=>io.send(m.id,want.map((x,k)=>x?k:-1).filter(k=>k>=0)))
      .then(()=>io.sync(),e=>{apply(was,want);io.paint();io.sync();toast(e.message,1)})}
  /* окно создания опроса */
  function create(send){
    const bg=document.createElement('div');bg.className='sheet-bg';let vals=['',''],busy=false;
    bg.innerHTML=`<div class="sheet pl-new"><div class="sh-t">Новый опрос</div>
      <input class="inp" id="plQ" maxlength="200" placeholder="Вопрос" autocomplete="off" enterkeyhint="next">
      <div class="pl-h">Варианты ответа</div><div id="plO"></div>
      <button class="pl-add" id="plA" type="button">+ Добавить вариант</button>
      <label class="pl-sw"><span>Анонимный<small>Никто не увидит, кто как проголосовал</small></span><input type="checkbox" id="plAn"><i></i></label>
      <label class="pl-sw"><span>Несколько ответов<small>Можно выбрать больше одного варианта</small></span><input type="checkbox" id="plMu"><i></i></label>
      <label class="pl-sw"><span>Закрыть через 24 ч<small>Потом голосовать будет нельзя</small></span><input type="checkbox" id="plCl"><i></i></label>
      <div class="pl-bt"><button class="btn ghost" id="plN" type="button" style="flex:1">Отмена</button><button class="btn" id="plS" type="button" style="flex:1.4" disabled>Создать</button></div></div>`;
    const Q=bg.querySelector('#plQ'),O=bg.querySelector('#plO'),A=bg.querySelector('#plA'),S=bg.querySelector('#plS'),N=bg.querySelector('#plN');
    const clean=()=>vals.map(v=>v.trim()).filter(Boolean);
    const ok=()=>{const c=clean();S.disabled=busy||!Q.value.trim()||c.length<2||new Set(c.map(x=>x.toLowerCase())).size!==c.length};
    const draw=focus=>{O.innerHTML=vals.map((v,i)=>`<div class="pl-r"><input class="inp" data-i="${i}" maxlength="80" placeholder="Вариант ${i+1}" value="${esc(v)}" autocomplete="off">${vals.length>2?`<button type="button" class="pl-x" data-x="${i}" aria-label="Убрать вариант">×</button>`:''}</div>`).join('');
      A.hidden=vals.length>=6;if(focus!=null){const f=O.querySelector('[data-i="'+focus+'"]');if(f)f.focus()}ok()};
    O.addEventListener('input',e=>{const i=e.target.dataset.i;if(i!=null){vals[+i]=e.target.value;ok()}});
    O.addEventListener('keydown',e=>{if(e.key!=='Enter'||e.target.dataset.i==null)return;e.preventDefault();const i=+e.target.dataset.i;
      if(i<vals.length-1)O.querySelector('[data-i="'+(i+1)+'"]').focus();else if(vals.length<6){vals.push('');draw(vals.length-1)}});
    O.addEventListener('click',e=>{const x=e.target.closest('[data-x]');if(!x||vals.length<=2)return;vals.splice(+x.dataset.x,1);draw()});
    A.onclick=()=>{if(vals.length<6){vals.push('');draw(vals.length-1)}};
    Q.oninput=ok;Q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const f=O.querySelector('[data-i="0"]');if(f)f.focus()}};
    const done=()=>bg.remove();N.onclick=()=>{if(!busy)done()};bg.onclick=e=>{if(e.target===bg&&!busy)done()};
    S.onclick=async()=>{if(S.disabled)return;busy=true;S.disabled=N.disabled=true;S.textContent='Создаём…';
      try{await send({question:Q.value.trim(),options:clean(),anonymous:bg.querySelector('#plAn').checked,multiple:bg.querySelector('#plMu').checked,close24:bg.querySelector('#plCl').checked});done()}
      catch(e){toast(e.message,1);busy=false;N.disabled=false;S.textContent='Создать';ok()}};
    document.body.appendChild(bg);draw();setTimeout(()=>Q.focus(),60)}
  return{card,paint,tap,create,sig,closed}
})();
