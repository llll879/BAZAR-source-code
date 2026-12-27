/* Свой видеоплеер просмотрщика: звук включён сразу, выключается кнопкой */
window.BZPlayer=(function(){
  const svg=p=>'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'+p+'</svg>';
  const I={
    play:svg('<path d="M8 5v14l11-7z"/>'),
    pause:svg('<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>'),
    on:svg('<path d="M4 9v6h4l5 5V4L8 9zM16 8.5a4.5 4.5 0 010 7v-2.2a2.5 2.5 0 000-2.6z"/>'),
    off:svg('<path d="M4 9v6h4l5 5V4L8 9z"/><path d="M15.5 9.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="2" fill="none"/>'),
    full:svg('<path d="M5 5h5v2H7v3H5zM14 5h5v5h-2V7h-3zM5 14h2v3h3v2H5zM17 14h2v5h-5v-2h3z"/>')
  };
  const fmt=s=>{s=Math.max(0,Math.floor(s||0));const h=Math.floor(s/3600),m=Math.floor(s/60)%60,z=n=>String(n).padStart(2,'0');return (h?h+':'+z(m):m)+':'+z(s%60)};
  return function(src,onError){
    const box=document.createElement('div');box.className='bzp';box.tabIndex=0;
    box.innerHTML='<video data-bzp playsinline webkit-playsinline preload="auto"></video>'+
      '<button type="button" class="bzp-big" aria-label="Воспроизвести">'+I.play+'</button>'+
      '<div class="bzp-bar"><input type="range" class="bzp-seek" min="0" max="1000" value="0" aria-label="Перемотка">'+
      '<div class="bzp-row"><button type="button" class="bzp-pp" aria-label="Пауза">'+I.pause+'</button>'+
      '<button type="button" class="bzp-mu" aria-label="Выключить звук">'+I.on+'</button>'+
      '<span class="bzp-t">0:00 / 0:00</span><span class="bzp-sp"></span>'+
      '<button type="button" class="bzp-rate" aria-label="Скорость">1×</button>'+
      '<button type="button" class="bzp-fs" aria-label="На весь экран">'+I.full+'</button></div></div>';
    const q=s=>box.querySelector(s),v=q('video'),big=q('.bzp-big'),bar=q('.bzp-bar'),seek=q('.bzp-seek'),
      pp=q('.bzp-pp'),mu=q('.bzp-mu'),time=q('.bzp-t'),rate=q('.bzp-rate');
    let timer=0,drag=false;
    const show=()=>{box.classList.remove('idle');clearTimeout(timer);
      timer=setTimeout(()=>{if(!v.paused&&!drag)box.classList.add('idle')},2800)};
    const play=()=>{const p=v.play();
      /* если браузер не дал автозапуск — НЕ глушим, а ждём нажатия на большую кнопку */
      if(p&&p.catch)p.catch(()=>sync())};
    const toggle=()=>{v.paused?play():v.pause();show()};
    const paint=()=>{const d=isFinite(v.duration)?v.duration:0,k=d?v.currentTime/d:0;
      if(!drag)seek.value=Math.round(k*1000);
      seek.style.setProperty('--k',(seek.value/10)+'%');
      time.textContent=fmt(drag?seek.value/1000*d:v.currentTime)+' / '+fmt(d)};
    const sync=()=>{const off=v.muted||!v.volume;
      mu.innerHTML=off?I.off:I.on;mu.setAttribute('aria-label',off?'Включить звук':'Выключить звук');
      pp.innerHTML=v.paused?I.play:I.pause;pp.setAttribute('aria-label',v.paused?'Воспроизвести':'Пауза');
      box.classList.toggle('paused',v.paused);show();paint()};
    ['play','pause','ended','volumechange'].forEach(e=>v.addEventListener(e,sync));
    ['timeupdate','loadedmetadata','durationchange'].forEach(e=>v.addEventListener(e,paint));
    v.addEventListener('error',()=>{if(v.getAttribute('src')&&onError)onError()});
    big.onclick=toggle;pp.onclick=toggle;
    v.onclick=()=>{if(box.classList.contains('idle'))show();else toggle()};
    mu.onclick=()=>{const off=v.muted||!v.volume;v.muted=!off;if(off&&!v.volume)v.volume=1;show()};
    rate.onclick=()=>{const L=[1,1.5,2,0.5],r=L[(L.indexOf(v.playbackRate)+1)%L.length];v.playbackRate=r;rate.textContent=r+'×';show()};
    seek.addEventListener('input',()=>{drag=true;if(v.duration)v.currentTime=seek.value/1000*v.duration;paint();show()});
    seek.addEventListener('change',()=>{drag=false;show()});
    q('.bzp-fs').onclick=()=>{
      if(document.fullscreenElement)document.exitFullscreen();
      else if(box.requestFullscreen)box.requestFullscreen().catch(()=>{});
      else if(v.webkitEnterFullscreen)v.webkitEnterFullscreen()};
    /* перемотка пальцем не должна листать галерею */
    [bar,big].forEach(el=>['pointerdown','pointerup'].forEach(e=>el.addEventListener(e,x=>x.stopPropagation())));
    box.addEventListener('pointermove',show);
    box.addEventListener('keydown',e=>{const k=e.key;
      if(k===' '&&e.target.tagName!=='BUTTON')toggle();
      else if(k==='m'||k==='ь')mu.onclick();
      else if(k==='ArrowLeft'){v.currentTime=Math.max(0,v.currentTime-5);show()}
      else if(k==='ArrowRight'){v.currentTime=Math.min(v.duration||0,v.currentTime+5);show()}
      else return;
      e.preventDefault();e.stopPropagation()});
    v.muted=false;v.volume=1;v.src=src;sync();play();
    return box;
  };
})();
