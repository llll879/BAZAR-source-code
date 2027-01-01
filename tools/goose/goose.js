/* Тема «Шиза Гуся»: гусь, взрывы предметов и кряканье. Работает только при data-theme="goose". */
(()=>{
  const root=document.documentElement,on=()=>root.dataset.theme==='goose';
  const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
  const goose=document.createElement('button');
  goose.className='gs';goose.type='button';goose.setAttribute('aria-label','Гусь');
  goose.innerHTML='<b></b><span><i>🦆</i></span>';document.body.append(goose);
  const SAY=['КРЯ.','Я тут главный','Где мой огурец?','Ты это видел? Я нет','Налоговая для гусей закрыта','Мне 400 лет','Пельмень — это подушка','Не трогай. Хотя трогай','Я купил носок. Один','Вторник отменяется','Гусь одобряет','АААААА (спокойно)'];
  const pick=a=>a[Math.random()*a.length|0];
  let timer=0,taps=0,audio=null;
  const say=t=>{const b=goose.firstChild;b.textContent=t;clearTimeout(timer);timer=setTimeout(()=>{b.textContent=''},2600)};
  const quack=()=>{try{
    audio=audio||new AudioContext();const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
    o.type='sawtooth';o.frequency.setValueAtTime(520,t);o.frequency.exponentialRampToValueAtTime(190,t+.18);
    g.gain.setValueAtTime(.12,t);g.gain.exponentialRampToValueAtTime(.001,t+.2);
    o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.21)}catch(e){}};
  const boom=(x,y,n,what)=>{if(calm())return;for(let i=0;i<n;i++){
    const e=document.createElement('i');e.className='gs-bit';e.textContent=what||pick(['🥒','🧦','🍌','🥔','🐸','🌭','🧀','🚽','🦷']);
    e.style.left=x+'px';e.style.top=y+'px';document.body.append(e);
    const dx=(Math.random()-.5)*220,dy=-40-Math.random()*120;
    e.animate([{transform:'scale(.3)'},{transform:`translate(${dx}px,${dy}px) rotate(${dx*3}deg) scale(1.3)`},{transform:`translate(${dx*1.4}px,${dy+260}px) rotate(${dx*6}deg)`,opacity:0}],{duration:900,easing:'ease-out'}).onfinish=()=>e.remove()}};
  // ---- разговор с гусем (ИИ на сервере: POST /goose) ----
  const panel=document.createElement('div');panel.className='gs-chat';panel.hidden=true;
  panel.innerHTML='<header><b>🦆 Гусь</b><button type="button" data-a="mat"></button><button type="button" data-a="x">✕</button></header><div class="gs-log"></div><footer><input maxlength="500" placeholder="Скажи гусю…" aria-label="Сообщение гусю"><button type="button" data-a="go">КРЯ</button></footer>';
  document.body.append(panel);
  const log=panel.querySelector('.gs-log'),inp=panel.querySelector('input'),matBtn=panel.querySelector('[data-a=mat]');
  let mat=false,busy=false;const hist=[];
  try{mat=localStorage.getItem('kf_goose_mat')==='1'}catch(e){}
  const paintMat=()=>{matBtn.textContent=mat?'мат: ДА':'мат: нет'};paintMat();
  const line=(cls,t)=>{const p=document.createElement('p');p.className=cls;p.textContent=t;log.append(p);log.scrollTop=1e6;return p};
  line('g','КРЯ. Чего припёрся? Спрашивай. Хочешь, чтоб я матерился, — жми «мат» сверху.');
  const send=async()=>{
    const t=inp.value.trim();if(!t||busy)return;busy=true;inp.value='';line('u',t);
    const wait=line('g','гусь думает одной извилиной…');
    try{const d=await api('/goose',{method:'POST',body:{text:t,history:hist,mat}});
      wait.textContent=d.reply;hist.push('человек: '+t,'гусь: '+d.reply);quack();
      if(/ху[йяеё]|пизд|бля|еба|пошёл|пошел/i.test(d.reply)){boom(innerWidth/2,innerHeight/2,24,'🦆');shake()}}
    catch(e){wait.textContent=(mat?'Связь сдохла, нахуй. ':'Связь сдохла. ')+((e&&e.message)||'')+' Кря.'}
    busy=false;log.scrollTop=1e6};
  const shake=()=>{if(!calm())document.getElementById('app')?.animate([{translate:'0 0'},{translate:'-12px 5px'},{translate:'12px -5px'},{translate:'-8px 0'},{translate:'0 0'}],{duration:380,iterations:2})};
  panel.addEventListener('click',e=>{const a=e.target.closest('[data-a]')?.dataset.a;
    if(a==='x')panel.hidden=true;else if(a==='go')send();
    else if(a==='mat'){mat=!mat;paintMat();try{localStorage.setItem('kf_goose_mat',mat?'1':'0')}catch(err){}}});
  inp.addEventListener('keydown',e=>{if(e.key==='Enter')send()});
  new MutationObserver(()=>{if(!on())panel.hidden=true}).observe(root,{attributes:true,attributeFilter:['data-theme']});

  // ---- полная дичь: пролёт огромного гуся, парад гусят, дождь из предметов ----
  const fly=(cls,txt)=>{const e=document.createElement('i');e.className=cls;e.textContent=txt;document.body.append(e);e.onanimationend=()=>e.remove()};
  // каждые 3,5 секунды случается что-то необъяснимое
  const word=()=>fly('gs-word',pick(['ПЕЛЬМЕНЬ!','ШО?','КРЯЯЯ','ОГУРЕЦ','НАЗУЙ','АААА']));
  const EVENTS=[
    ()=>fly('gs-giant','🦆'),
    ()=>fly('gs-eyes','👁️👄👁️'),
    word,
    ()=>fly('gs-parade','🐥🐥🐥🥒🐥🚽🐥'),
    ()=>{for(let i=0;i<22;i++)boom(Math.random()*innerWidth,80,1)},
    ()=>fly('gs-news',pick(['СРОЧНО: пельмень избран мэром','Вам пришёл один носок','Гусь подал на вас в суд','Обновление: добавлен второй вторник'])),
    ()=>{fly('gs-pop','🦆');word();shake()}];
  let turn=0;
  setInterval(()=>{if(on()&&!document.hidden&&!calm()&&panel.hidden)EVENTS[turn++%EVENTS.length]()},3500);
  const pel=document.createElement('i');pel.className='gs-pel';pel.textContent='🥟';document.body.append(pel);

  goose.onclick=e=>{e.stopPropagation();quack();panel.hidden=!panel.hidden;say(pick(SAY));boom(e.clientX,e.clientY,8);
    if(++taps%5===0&&!calm()){const a=document.getElementById('app');say('ПЕРЕВОРОТ!');a.classList.add('gs-roll');a.addEventListener('animationend',function done(ev){if(ev.target!==a)return;a.classList.remove('gs-roll');a.removeEventListener('animationend',done)})}};
  document.addEventListener('pointerdown',e=>{if(on()&&!goose.contains(e.target)&&e.target.closest('button,.crow,.row'))boom(e.clientX,e.clientY,3)});
  let last=0;
  document.addEventListener('input',e=>{if(!on()||Date.now()-last<400)return;last=Date.now();const r=e.target.getBoundingClientRect();boom(r.left+r.width/2,r.top,1,pick(['кря','бдыщ','пыщ','ой']))},true);
  setInterval(()=>{if(on()&&!document.hidden&&!goose.firstChild.textContent)say(pick(SAY))},20000);
})();
