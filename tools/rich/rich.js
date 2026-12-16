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

  /* ---------- редактор: «живой» — сразу видно, как увидят получатели ---------- */
  function open(f){
    if(document.querySelector('.rx-ed'))return;
    const max=f.maxLength>0?f.maxLength:0,form=f.closest('.cform'),sendB=form&&form.querySelector('.send');
    const CO=window.__chatOut,canImg=!!(CO&&CO.el&&CO.el.isConnected&&CO.el.contains(f)&&sendB&&CO.file&&(!CO.can||CO.can()));
    const BT=BTN.concat(canImg?[['img',SV('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/>'),'Картинка в тексте']]:[]);
    const box=document.createElement('div');box.className='rx-ed';
    box.innerHTML='<div class="rx-top"><button class="rx-x" type="button" aria-label="Закрыть">✕</button><b>Редактор текста</b><button class="rx-ok" type="button">Готово</button></div>'
      +'<div class="rx-tb" role="toolbar">'+BT.map((x,i)=>(i===5||i===8||i===9?'<span class="sep"></span>':'')+'<button type="button" data-a="'+x[0]+'" title="'+x[2]+'" aria-label="'+x[2]+'">'+x[1]+'</button>').join('')+'</div>'
      +'<div class="rx-link" hidden><input type="url" inputmode="url" placeholder="https://…" autocapitalize="off" autocomplete="off" spellcheck="false"><button type="button" class="rx-lok">Вставить</button></div>'
      +'<div class="rx-ta" contenteditable="true" role="textbox" aria-multiline="true" spellcheck="true"></div>'
      +'<div class="rx-bot"><span class="rx-cnt"></span>'+(sendB?'<button class="rx-send" type="button">Отправить</button>':'')+'</div>';
    document.body.appendChild(box);
    const ta=box.querySelector('.rx-ta'),cnt=box.querySelector('.rx-cnt'),lk=box.querySelector('.rx-link'),li=lk.querySelector('input');
    ta.dataset.ph=f.dataset.rxPh||'Текст сообщения';
    try{document.execCommand('defaultParagraphSeparator',false,'div')}catch(e){}
    const X_=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const imgs=new Map();let imgN=0;

    /* ----- текст с разметкой -> HTML редактора ----- */
    const RXI=/`([^`]+)`|\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)|\*\*(\S(?:.*?\S)?)\*\*|__(\S(?:.*?\S)?)__|~~(\S(?:.*?\S)?)~~|\|\|(\S(?:.*?\S)?)\|\||(^|[^*\w])\*(\S(?:[^*]*?\S)?)\*(?![*\w])/;
    function inlH(x){let o='';while(x){const m=RXI.exec(x);if(!m){o+=X_(x);break}
      o+=X_(x.slice(0,m.index));
      if(m[1]!=null)o+='<code class="mono">'+X_(m[1])+'</code>';
      else if(m[2]!=null)o+='<a href="'+X_(m[3])+'">'+inlH(m[2])+'</a>';
      else if(m[4]!=null)o+='<b>'+inlH(m[4])+'</b>';
      else if(m[5]!=null)o+='<u>'+inlH(m[5])+'</u>';
      else if(m[6]!=null)o+='<s>'+inlH(m[6])+'</s>';
      else if(m[7]!=null)o+='<span class="spl">'+inlH(m[7])+'</span>';
      else o+=X_(m[8])+'<i>'+inlH(m[9])+'</i>';
      x=x.slice(m.index+m[0].length)}return o}
    function mdH(v){v=String(v||'').replace(/```\n?([\s\S]*?)\n?```/g,(m,c)=>c.split('\n').map(l=>l?'`'+l.replace(/`/g,'')+'`':'').join('\n'));
      return v.split('\n').map(l=>{const q=/^> ?(.*)$/.exec(l);const h=inlH(q?q[1]:l)||'<br>';return '<div'+(q?' class="rxq"':'')+'>'+h+'</div>'}).join('')}

    /* ----- DOM редактора -> текст с разметкой ----- */
    const wrapM=(m,s)=>{const a=/^\s*/.exec(s)[0],z=/\s*$/.exec(s)[0],c=s.trim();return c?a+m+c+m+z:s};
    function ser(n){let o='';
      n.childNodes.forEach(c=>{
        if(c.nodeType===3){o+=c.data.replace(/\u200B/g,'');return}
        if(c.nodeType!==1)return;
        const t=c.tagName;
        if(t==='BR'){o+='\n';return}
        if(c.classList&&c.classList.contains('rximg')){o+=(o&&!o.endsWith('\n')?'\n':'')+'[[rximg:'+c.dataset.k+']]\n';return}
        if(t==='DIV'||t==='P'){o+=(o&&!o.endsWith('\n')?'\n':'')+ser(c);return}
        const s=ser(c);
        if(t==='B'||t==='STRONG')o+=wrapM('**',s);
        else if(t==='I'||t==='EM')o+=wrapM('*',s);
        else if(t==='U')o+=wrapM('__',s);
        else if(t==='S'||t==='STRIKE'||t==='DEL')o+=wrapM('~~',s);
        else if(t==='CODE')o+=wrapM('`',s.replace(/`/g,''));
        else if(t==='SPAN'&&c.classList.contains('spl'))o+=wrapM('||',s);
        else if(t==='A'&&/^https?:\/\//i.test(c.getAttribute('href')||'')&&s.trim())o+='['+s.replace(/[\[\]]/g,'')+']('+c.getAttribute('href')+')';
        else o+=s});
      return o}
    function blockMD(b){let t=ser(b);if(t.endsWith('\n'))t=t.slice(0,-1);return t}
    function toMD(root){root=root||ta;const L=[];
      [...root.childNodes].forEach(c=>{
        if(c.nodeType===1&&c.classList.contains('rximg')){L.push('[[rximg:'+c.dataset.k+']]');return}
        if(c.nodeType===1&&/^(DIV|P)$/.test(c.tagName)){let t=blockMD(c);if(c.classList.contains('rxq'))t=t.split('\n').map(l=>'> '+l).join('\n');L.push(t);return}
        const w=document.createElement('div');w.appendChild(c.cloneNode(true));L.push(blockMD(w))});
      return L.join('\n').replace(/\s+$/,'')}
    const TOK=/\n?\[\[rximg:\d+\]\]\n?/g,plainOf=md=>md.replace(TOK,'\n');

    /* ----- служебное ----- */
    function caretTo(node,off){const r=document.createRange();r.setStart(node,off);r.collapse(true);const s=getSelection();s.removeAllRanges();s.addRange(r)}
    function norm(){
      const s=getSelection();let an=null,ao=0;if(s.rangeCount&&s.isCollapsed&&ta.contains(s.anchorNode)){an=s.anchorNode;ao=s.anchorOffset}
      let run=null;
      [...ta.childNodes].forEach(k=>{
        if(k.nodeType===1&&/^(DIV|P)$/.test(k.tagName)){run=null;return}
        if(k.nodeType===3&&!k.data){k.remove();return}
        if(!run){run=document.createElement('div');ta.insertBefore(run,k)}
        run.appendChild(k)});
      if(!ta.firstChild)ta.innerHTML='<div><br></div>';
      if(an&&an.isConnected&&!ta.contains(s.anchorNode))caretTo(an,Math.min(ao,an.nodeType===3?an.data.length:an.childNodes.length))}
    const len=()=>plainOf(toMD()).length;
    const refresh=()=>{const md=toMD(),txt=plainOf(md);
      ta.classList.toggle('empty',!txt.trim()&&!ta.querySelector('.rximg'));
      cnt.textContent=max?txt.length+' / '+max:'';
      const s=box.querySelector('.rx-send');if(s)s.disabled=!txt.trim()&&!imgs.size};
    ta.innerHTML=mdH(f.value)||'<div><br></div>';refresh();

    /* спойлер раскрывается, пока в нём курсор — чтобы его можно было править */
    const onSel=()=>{const s=getSelection();let n=s.rangeCount?s.anchorNode:null;if(n&&n.nodeType===3)n=n.parentNode;
      const cur=n&&n.closest&&ta.contains(n)?n.closest('.spl'):null;
      ta.querySelectorAll('.spl.rev').forEach(x=>{if(x!==cur)x.classList.remove('rev')});if(cur)cur.classList.add('rev')};
    document.addEventListener('selectionchange',onSel);

    /* ----- ввод: ||текст||, **текст**, __текст__, ~~текст~~, `код`, *курсив* превращаются в оформление сразу ----- */
    function autoFmt(){
      const s=getSelection();if(!s.rangeCount||!s.isCollapsed)return;
      const n=s.anchorNode;if(!n||n.nodeType!==3||!ta.contains(n))return;
      if(n.parentNode.closest&&n.parentNode.closest('code,.spl,a'))return;
      const off=s.anchorOffset,t=n.data.slice(0,off);
      const P=[[/\|\|([^|\n]+?)\|\|$/,'span','spl'],[/\*\*([^*\n]+?)\*\*$/,'b'],[/__([^_\n]+?)__$/,'u'],[/~~([^~\n]+?)~~$/,'s'],[/`([^`\n]+?)`$/,'code','mono'],[/(^|[^*\w])\*([^*\s](?:[^*\n]*?[^*\s])?)\*$/,'i']];
      for(const [re,tag,cls] of P){const m=re.exec(t);if(!m)continue;
        const inner=tag==='i'?m[2]:m[1];if(!inner.trim()||inner!==inner.trim())continue;
        const start=off-(m[0].length-(tag==='i'?m[1].length:0));
        const e=document.createElement(tag);if(cls)e.className=cls;e.textContent=inner;
        const par=n.parentNode,pre=document.createTextNode(n.data.slice(0,start)),post=document.createTextNode('\u200B'+n.data.slice(off));
        par.insertBefore(pre,n);par.insertBefore(e,n);par.insertBefore(post,n);par.removeChild(n);
        caretTo(post,1);return true}}
    ta.addEventListener('beforeinput',e=>{
      if(max&&e.inputType&&e.inputType.indexOf('insert')===0&&e.inputType!=='insertCompositionText'&&len()>=max)e.preventDefault()});
    ta.addEventListener('input',e=>{if(!e.isComposing)autoFmt();norm();refresh()});
    ta.addEventListener('paste',e=>{e.preventDefault();const t=(e.clipboardData||window.clipboardData).getData('text/plain');if(t){document.execCommand('insertText',false,t);}});
    ta.addEventListener('drop',e=>e.preventDefault());
    ta.addEventListener('compositionend',()=>setTimeout(()=>{autoFmt();norm();refresh()},0));
    ta.addEventListener('click',e=>{const x=e.target.closest&&e.target.closest('.rxix');if(!x)return;e.preventDefault();
      const d=x.closest('.rximg'),im=imgs.get(+d.dataset.k);if(im){URL.revokeObjectURL(im.url);imgs.delete(+d.dataset.k)}d.remove();norm();refresh()});

    /* подгоняем высоту под экранную клавиатуру */
    const vv=window.visualViewport,fit=()=>{box.style.height=(vv?vv.height:innerHeight)+'px';box.style.top=(vv?vv.offsetTop:0)+'px'};
    if(vv){vv.addEventListener('resize',fit);vv.addEventListener('scroll',fit)}fit();

    /* Назад на телефоне закрывает редактор, а не уходит из чата */
    try{history.pushState({rx:1},'',location.href)}catch(e){}
    let done=false;
    const onPop=()=>finish(true,false);
    addEventListener('popstate',onPop);
    function finish(apply,viaBtn){
      if(done)return;done=true;removeEventListener('popstate',onPop);document.removeEventListener('selectionchange',onSel);
      if(vv){vv.removeEventListener('resize',fit);vv.removeEventListener('scroll',fit)}
      if(apply)write(plainOf(toMD()).replace(/^\n+/,''));
      imgs.forEach(i=>URL.revokeObjectURL(i.url));
      box.classList.add('out');setTimeout(()=>box.remove(),170);
      if(viaBtn&&history.state&&history.state.rx){try{history.back()}catch(e){}}
      if(apply)setTimeout(()=>focusEnd(f),40)}
    function write(v){f.value=v;f.dispatchEvent(new Event('input',{bubbles:true}));sync(f)}
    box.querySelector('.rx-x').onclick=()=>finish(false,true);
    box.querySelector('.rx-ok').onclick=()=>{
      if(imgs.size){try{toast('С картинками — нажмите «Отправить»',1)}catch(e){}return}
      finish(true,true)};
    const sb=box.querySelector('.rx-send');
    if(sb)sb.onclick=async()=>{
      const md=toMD(),txt=plainOf(md);
      if(!imgs.size){if(!txt.trim())return;finish(true,true);setTimeout(()=>{if(sendB&&!sendB.disabled)sendB.click()},120);return}
      /* текст и картинки уходят отдельными сообщениями — в том порядке, в каком стоят в редакторе */
      const jobs=[];md.split(/\n?\[\[rximg:(\d+)\]\]\n?/).forEach((p,i)=>{
        if(i%2===0){const t=p.replace(/^\n+|\n+$/g,'');if(t.trim())jobs.push({t})}
        else{const im=imgs.get(+p);if(im)jobs.push({f:im.file})}});
      f.value='';f.dispatchEvent(new Event('input',{bubbles:true}));sync(f);
      finish(false,true);
      for(const j of jobs){
        if(j.t)CO.text(j.t);
        else{let ff=j.f;try{if(typeof compress==='function')ff=await compress(ff)}catch(e){}CO.file(ff)}}};

    /* ----- форматирование ----- */
    const inTa=r=>r&&ta.contains(r.commonAncestorContainer);
    const getR=()=>{const s=getSelection();return s.rangeCount&&inTa(s.getRangeAt(0))?s.getRangeAt(0):null};
    const unwrap=m=>{const p=m.parentNode;while(m.firstChild)p.insertBefore(m.firstChild,m);p.removeChild(m)};
    const blocksOf=r=>[...ta.children].filter(b=>!b.classList.contains('rximg')&&(!r||r.intersectsNode(b)));
    function toggleInline(tag,cls){
      const r=getR();if(!r)return;
      let n=r.startContainer;if(n.nodeType===3)n=n.parentNode;
      const ex=n.closest&&n.closest(tag+(cls?'.'+cls:''));
      if(ex&&ta.contains(ex)){unwrap(ex);norm();return}
      if(r.collapsed){const e=document.createElement(tag);if(cls)e.className=cls;e.textContent='\u200B';r.insertNode(e);caretTo(e.firstChild,1);return}
      let last=null;
      blocksOf(r).forEach(b=>{const rr=document.createRange();rr.selectNodeContents(b);
        if(b.contains(r.startContainer))rr.setStart(r.startContainer,r.startOffset);
        if(b.contains(r.endContainer))rr.setEnd(r.endContainer,r.endOffset);
        if(rr.collapsed)return;
        const e=document.createElement(tag);if(cls)e.className=cls;e.appendChild(rr.extractContents());rr.insertNode(e);last=e});
      if(last){const nr=document.createRange();nr.selectNodeContents(last);const s=getSelection();s.removeAllRanges();s.addRange(nr)}}
    function quote(){
      const r=getR();const bs=r?blocksOf(r):blocksOf(null).slice(-1);if(!bs.length)return;
      const all=bs.every(b=>b.classList.contains('rxq'));bs.forEach(b=>b.classList.toggle('rxq',!all))}
    let linkR=null;
    function link(){const r=getR();linkR=r?r.cloneRange():null;lk.hidden=false;li.value='';setTimeout(()=>li.focus(),30)}
    function linkOk(){
      let u=li.value.trim();if(!u){lk.hidden=true;ta.focus();return}
      if(!/^https?:\/\//i.test(u))u='https://'+u;
      if(/[\s()<>"]/.test(u)){li.setCustomValidity('x');li.focus();return}
      lk.hidden=true;ta.focus();
      if(linkR){const s=getSelection();s.removeAllRanges();s.addRange(linkR)}
      const r=getR();
      if(r&&!r.collapsed)document.execCommand('createLink',false,u);
      else document.execCommand('insertHTML',false,'<a href="'+X_(u)+'">'+X_(u)+'</a>\u200B');
      refresh()}
    const strip=x=>x.replace(/\[([^\]\n]*)\]\(https?:\/\/[^\s)]+\)/g,'$1').replace(/\*\*|__|~~|\|\||`/g,'').replace(/(^|[^*\w])\*(\S(?:[^*\n]*?\S)?)\*(?![*\w])/g,'$1$2');
    function clear(){
      const r=getR();let bs=r&&!r.collapsed?blocksOf(r):blocksOf(null);
      bs.forEach(b=>{const t=strip(blockMD(b));b.className='';b.innerHTML=inlH(t)||'<br>'});refresh()}
    function pick(cb){const i=document.createElement('input');i.type='file';i.accept='image/*';i.multiple=true;i.style.display='none';document.body.appendChild(i);
      i.onchange=()=>{const a=[...i.files];i.remove();cb(a)};i.addEventListener('cancel',()=>i.remove());i.click()}
    function addImg(file){
      const k=++imgN,url=URL.createObjectURL(file);imgs.set(k,{file,url});
      const d=document.createElement('div');d.className='rximg';d.contentEditable='false';d.dataset.k=k;
      d.innerHTML='<img alt="" src="'+url+'"><button type="button" class="rxix" aria-label="Убрать картинку">✕</button>';
      const nb=document.createElement('div');nb.innerHTML='<br>';
      const r=getR();let blk=r?r.startContainer:null;while(blk&&blk.parentNode!==ta)blk=blk.parentNode;
      if(blk&&blk.parentNode===ta&&!blk.classList.contains('rximg')){
        const tail=document.createRange();tail.selectNodeContents(blk);tail.setStart(r.endContainer,r.endOffset);
        const rest=tail.extractContents(),blank=x=>!x.textContent.replace(/\u200B/g,'').trim();
        if(!blank(rest)){nb.innerHTML='';nb.appendChild(rest);nb.className=blk.className}
        blk.after(d);d.after(nb);if(blank(blk))blk.remove()}
      else if(blk&&blk.parentNode===ta){blk.after(d);d.after(nb)}
      else{ta.append(d,nb)}
      caretTo(nb,0);refresh();nb.scrollIntoView({block:'nearest'})}
    function addImgs(){const r=getR(),keep=r&&r.cloneRange();
      pick(fs=>{ta.focus();if(keep){const s=getSelection();s.removeAllRanges();s.addRange(keep)}fs.slice(0,10).forEach(addImg)})}
    const act=a=>{
      if(a==='b')document.execCommand('bold');else if(a==='i')document.execCommand('italic');
      else if(a==='u')document.execCommand('underline');else if(a==='s')document.execCommand('strikeThrough');
      else if(a==='sp')toggleInline('span','spl');else if(a==='m')toggleInline('code','mono');
      else if(a==='q')quote();else if(a==='l'){link();return}else if(a==='c')clear();else if(a==='img'){addImgs();return}
      refresh()};
    box.querySelector('.rx-tb').addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault()});   // выделение в тексте не сбрасывается
    box.querySelector('.rx-tb').addEventListener('click',e=>{const b=e.target.closest('button[data-a]');if(!b)return;act(b.dataset.a)});
    lk.querySelector('.rx-lok').onclick=linkOk;li.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();linkOk()}});li.addEventListener('input',()=>li.setCustomValidity(''));
    ta.addEventListener('keydown',e=>{if(e.key==='Escape')finish(false,true)});
    ta.addEventListener('contextmenu',e=>e.preventDefault());
    setTimeout(()=>{ta.focus();const l=ta.lastElementChild;if(l){const r=document.createRange();r.selectNodeContents(l);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r)}},60);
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
