/* ===== Рич-текст: расширенный редактор (стрелка появляется при 3+ строках в поле ввода) ===== */
(()=>{
  const FIELD='.cform .mtx,.cform textarea';
  const SV=(p,x='')=>'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" '+x+'>'+p+'</svg>';
  const CHEV=SV('<path d="M6 15l6-6 6 6"/>');
  const BTN=[
    ['b','<b>B</b>','Жирный (Ctrl+B)'],['i','<i style="font-family:serif">I</i>','Курсив (Ctrl+I)'],['u','<u>U</u>','Подчёркнутый (Ctrl+U)'],['s','<s>S</s>','Зачёркнутый'],
    ['sp',SV('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/>'),'Скрытый текст (спойлер)'],
    ['m',SV('<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>'),'Моно / код'],
    ['q',SV('<path d="M4 6v12M9 8h11M9 12h11M9 16h7"/>'),'Цитата'],
    ['l',SV('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>'),'Ссылка'],
    ['c',SV('<path d="M5 5h14M12 5v4M8 21l8-12M16 21l-3-4"/>'),'Убрать форматирование']
  ];
  const MARK={b:['**'],i:['*'],u:['__'],s:['~~'],sp:['||'],m:['`']};

  /* ---------- стрелка у поля ввода ---------- */
  const lineCount=f=>{
    const v=String(f.value||'');if(!v.trim())return 1;const n=v.split('\n').length;if(n>=3)return n;
    const cs=getComputedStyle(f),lh=parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.35||22,pad=(parseFloat(cs.paddingTop)||0)+(parseFloat(cs.paddingBottom)||0);
    return Math.round((f.scrollHeight-pad)/lh)};
  function sync(f){
    const form=f.closest&&f.closest('.cform');if(!form)return;
    let b=form.querySelector(':scope>.rx-exp');
    if(lineCount(f)>=3){
      if(!b){b=document.createElement('button');b.type='button';b.className='rx-exp';b.setAttribute('aria-label','Развернуть редактор');b.innerHTML=CHEV;
        b.addEventListener('pointerdown',e=>e.preventDefault());       // не убираем клавиатуру
        b.addEventListener('click',()=>{const t=form.querySelector(FIELD);if(t)open(t)});form.appendChild(b)}
      b.hidden=false}
    else if(b)b.hidden=true}
  document.addEventListener('input',e=>{if(e.target&&e.target.matches&&e.target.matches(FIELD))sync(e.target)},true);
  document.addEventListener('focusin',e=>{if(e.target&&e.target.matches&&e.target.matches(FIELD))sync(e.target)},true);
  /* поле очищают программно (после отправки) — событий нет, поэтому раз в полсекунды проверяем только видимые стрелки */
  setInterval(()=>{document.querySelectorAll('.cform>.rx-exp:not([hidden])').forEach(b=>{const f=b.parentNode.querySelector(FIELD);if(!f||lineCount(f)<3)b.hidden=true})},500);

  /* ---------- редактор ---------- */
  function open(f){
    if(document.querySelector('.rx-ed'))return;
    const max=f.maxLength>0?f.maxLength:0,form=f.closest('.cform'),sendB=form&&form.querySelector('.send');
    const box=document.createElement('div');box.className='rx-ed';
    box.innerHTML='<div class="rx-top"><button class="rx-x" type="button" aria-label="Закрыть">✕</button><b>Редактор текста</b><button class="rx-ok" type="button">Готово</button></div>'
      +'<div class="rx-tb" role="toolbar">'+BTN.map((x,i)=>(i===5||i===8?'<span class="sep"></span>':'')+'<button type="button" data-a="'+x[0]+'" title="'+x[2]+'" aria-label="'+x[2]+'">'+x[1]+'</button>').join('')+'</div>'
      +'<div class="rx-link" hidden><input type="url" inputmode="url" placeholder="https://…" autocapitalize="off" autocomplete="off" spellcheck="false"><button type="button" class="rx-lok">Вставить</button></div>'
      +'<textarea class="rx-ta" spellcheck="true"></textarea>'
      +'<div class="rx-pv" hidden><small></small><div class="rx-pb"></div></div>'
      +'<div class="rx-bot"><span class="rx-cnt"></span>'+(sendB?'<button class="rx-send" type="button">Отправить</button>':'')+'</div>';
    document.body.appendChild(box);
    const ta=box.querySelector('.rx-ta'),pv=box.querySelector('.rx-pv'),pb=box.querySelector('.rx-pb'),cnt=box.querySelector('.rx-cnt'),lk=box.querySelector('.rx-link'),li=lk.querySelector('input');
    if(max)ta.maxLength=max;ta.value=String(f.value||'');
    ta.placeholder=f.dataset.rxPh||'Текст сообщения';box.querySelector('.rx-pv small').textContent=f.dataset.rxPv||'Так увидят получатели';
    const refresh=()=>{const v=ta.value;pv.hidden=!v.trim();if(!pv.hidden){try{pb.innerHTML=typeof fmt==='function'?fmt(v):v}catch(e){pb.textContent=v}}
      cnt.textContent=max?v.length+' / '+max:'';const s=box.querySelector('.rx-send');if(s)s.disabled=!v.trim()};
    ta.addEventListener('input',refresh);refresh();

    /* подгоняем высоту под экранную клавиатуру */
    const vv=window.visualViewport,fit=()=>{box.style.height=(vv?vv.height:innerHeight)+'px';box.style.top=(vv?vv.offsetTop:0)+'px'};
    if(vv){vv.addEventListener('resize',fit);vv.addEventListener('scroll',fit)}fit();

    /* Назад на телефоне закрывает редактор, а не уходит из чата */
    try{history.pushState({rx:1},'',location.href)}catch(e){}
    let done=false;
    const onPop=()=>finish(true,false);
    addEventListener('popstate',onPop);
    function finish(apply,viaBtn){
      if(done)return;done=true;removeEventListener('popstate',onPop);
      if(vv){vv.removeEventListener('resize',fit);vv.removeEventListener('scroll',fit)}
      if(apply)write(ta.value);
      box.classList.add('out');setTimeout(()=>box.remove(),170);
      if(viaBtn&&history.state&&history.state.rx){try{history.back()}catch(e){}}
      if(apply)setTimeout(()=>focusEnd(f),40)}
    function write(v){f.value=v;f.dispatchEvent(new Event('input',{bubbles:true}));sync(f)}
    box.querySelector('.rx-x').onclick=()=>finish(false,true);
    box.querySelector('.rx-ok').onclick=()=>finish(true,true);
    const sb=box.querySelector('.rx-send');
    if(sb)sb.onclick=()=>{if(!ta.value.trim())return;finish(true,true);setTimeout(()=>{if(sendB&&!sendB.disabled)sendB.click()},120)};

    /* ----- форматирование ----- */
    const sel=()=>[ta.selectionStart,ta.selectionEnd];
    const set=(v,a,b)=>{ta.value=v;ta.focus();ta.setSelectionRange(a,b);refresh()};
    function wrap(m){
      const v=ta.value,[s,e]=sel(),x=v.slice(s,e);
      if(s>=m.length&&v.slice(s-m.length,s)===m&&v.slice(e,e+m.length)===m)return set(v.slice(0,s-m.length)+x+v.slice(e+m.length),s-m.length,e-m.length);   // уже обёрнуто — снимаем
      if(x.length>=2*m.length&&x.startsWith(m)&&x.endsWith(m)){const y=x.slice(m.length,x.length-m.length);return set(v.slice(0,s)+y+v.slice(e),s,s+y.length)}
      set(v.slice(0,s)+m+x+m+v.slice(e),s+m.length,e+m.length)}
    function mono(){
      const v=ta.value,[s,e]=sel(),x=v.slice(s,e);
      if(x.indexOf('\n')<0)return wrap('`');
      const o='```\n',c='\n```';
      if(x.startsWith(o)&&x.endsWith(c)){const y=x.slice(o.length,x.length-c.length);return set(v.slice(0,s)+y+v.slice(e),s,s+y.length)}
      set(v.slice(0,s)+o+x+c+v.slice(e),s+o.length,e+o.length)}
    function quote(){
      const v=ta.value,[s,e]=sel(),a=v.lastIndexOf('\n',s-1)+1;let z=v.indexOf('\n',e);if(z<0)z=v.length;
      const ls=v.slice(a,z).split('\n'),all=ls.every(l=>/^> ?/.test(l)),out=ls.map(l=>all?l.replace(/^> ?/,''):'> '+l).join('\n');
      set(v.slice(0,a)+out+v.slice(z),a,a+out.length)}
    let linkSel=[0,0];
    function link(){linkSel=sel();lk.hidden=false;li.value='';setTimeout(()=>li.focus(),30)}
    function linkOk(){
      let u=li.value.trim();if(!u){lk.hidden=true;ta.focus();return}
      if(!/^https?:\/\//i.test(u))u='https://'+u;
      if(/[\s()<>"]/.test(u)){li.setCustomValidity('x');li.focus();return}
      const v=ta.value,[s,e]=linkSel,x=v.slice(s,e)||u,ins='['+x.replace(/[\[\]]/g,'')+']('+u+')';
      lk.hidden=true;set(v.slice(0,s)+ins+v.slice(e),s+ins.length,s+ins.length)}
    function clear(){
      const v=ta.value;let [s,e]=sel();if(s===e){s=0;e=v.length}
      const x=v.slice(s,e).replace(/```\n?([\s\S]*?)\n?```/g,'$1').replace(/\[([^\]\n]*)\]\(https?:\/\/[^\s)]+\)/g,'$1').replace(/\*\*|__|~~|\|\||`/g,'').replace(/(^|\n)> ?/g,'$1').replace(/(^|[^*\w])\*(\S(?:[^*\n]*?\S)?)\*(?![*\w])/g,'$1$2');
      set(v.slice(0,s)+x+v.slice(e),s,s+x.length)}
    const act=a=>{if(MARK[a])wrap(MARK[a][0]);else if(a==='m')mono();else if(a==='q')quote();else if(a==='l')link();else if(a==='c')clear()};
    box.querySelector('.rx-tb').addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault()});   // выделение в тексте не сбрасывается
    box.querySelector('.rx-tb').addEventListener('click',e=>{const b=e.target.closest('button[data-a]');if(!b)return;const a=b.dataset.a;act(a==='m'?'m':a)});
    lk.querySelector('.rx-lok').onclick=linkOk;li.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();linkOk()}});li.addEventListener('input',()=>li.setCustomValidity(''));
    ta.addEventListener('keydown',e=>{
      if(e.key==='Escape'){finish(false,true);return}
      if((e.ctrlKey||e.metaKey)&&!e.shiftKey){const k=e.key.toLowerCase();const a={b:'b',i:'i',u:'u'}[k];if(a){e.preventDefault();act(a)}}});
    /* системное меню «Вырезать / Копировать / Вставить» перекрывает тулбар — подавляем долгое нажатие/правый клик */
    ta.addEventListener('contextmenu',e=>e.preventDefault());
    ta.style.webkitTouchCallout='none';
    /* текстовая кнопка «M» в тулбаре — моно */
    setTimeout(()=>{ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length)},60);
  }
  function focusEnd(f){
    try{f.focus({preventScroll:true});
      if(f.tagName!=='TEXTAREA'){const r=document.createRange();r.selectNodeContents(f);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r)}
      else f.setSelectionRange(f.value.length,f.value.length)}catch(e){}}
  /* ---------- поле поста: кнопка «развернуть» внутри .rx-pw (всегда видна, т.к. поле поста и так большое) ---------- */
  function attach(f){
    const w=f&&f.parentNode;if(!w||!w.classList.contains('rx-pw')||w.querySelector(':scope>.rx-pexp'))return;
    const b=document.createElement('button');b.type='button';b.className='rx-pexp';b.setAttribute('aria-label','Расширенный редактор');b.title='Расширенный редактор';
    b.innerHTML='<b>Aa</b>'+CHEV.replace('M6 15l6-6 6 6','M6 9l6 6 6-6');
    b.addEventListener('pointerdown',e=>e.preventDefault());
    b.addEventListener('click',()=>open(f));
    w.appendChild(b)}
  window.RICH={open,attach};
})();
