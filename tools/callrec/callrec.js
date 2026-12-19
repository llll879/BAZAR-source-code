/* ===== Записи о звонках в чате (tools/callrec). Сервер пишет их обычным сообщением («📞 Звонок · 3:21», «📞 Пропущенный звонок»…, см. forum_calls.write_log),
   здесь они узнаются по тексту и рисуются отдельным пузырём: значок состояния, заголовок с направлением, время и длительность, кнопка «перезвонить».
   Такую запись нельзя изменить, закрепить, переслать, ответить на неё или поставить реакцию — только перезвонить, выбрать и удалить (сервер тоже не даст изменить/закрепить). ===== */
const CR=(()=>{
  const RE=/^(📞|📹) (?:(Групповой )?([Вв]идеозвонок|[Зз]вонок)(?: · ([0-9:]+))?|(Звонок отклонён)|(Отменённый звонок)|(Пропущенный звонок))$/;
  const info=m=>{
    if(!m||!m.body||m.file||m.voice||m.note||m.sticker||m.poll||m.gift)return null;
    const x=RE.exec(String(m.body).trim());if(!x)return null;
    const video=x[1]==='📹'||/идеозвонок/.test(x[3]||'');
    const kind=x[5]?'declined':x[6]?'cancel':x[7]?'missed':'ok';
    return{video,group:!!x[2],kind,dur:x[4]||''}};
  /* что показать: заголовок, цвет, стрелка направления */
  const look=(ci,mine)=>{
    const v=ci.video;
    if(ci.group)return{t:v?'Групповой видеозвонок':'Групповой звонок',c:'ok',ar:''};
    if(ci.kind==='ok')return{t:(mine?'Исходящий ':'Входящий ')+(v?'видеозвонок':'звонок'),c:'ok',ar:mine?'↗':'↙'};
    if(ci.kind==='missed')return mine?{t:'Нет ответа',c:'warn',ar:'↗'}:{t:'Пропущенный '+(v?'видеозвонок':'звонок'),c:'bad',ar:'↙'};
    if(ci.kind==='cancel')return mine?{t:'Отменённый '+(v?'видеозвонок':'звонок'),c:'off',ar:'↗'}:{t:'Пропущенный '+(v?'видеозвонок':'звонок'),c:'bad',ar:'↙'};
    return mine?{t:'Звонок отклонён',c:'off',ar:'↗'}:{t:'Вы отклонили звонок',c:'off',ar:'↙'}};
  const html=(m,ci,mine,time)=>{
    const L=look(ci,mine),ic=ci.video?KI.cam:KI.phone;
    const sub=(L.ar?`<i>${L.ar}</i>`:'')+`<em>${time}</em>`+(ci.dur?`<em class="cl-d">${ci.dur}</em>`:'');
    return `<div class="msg cl ${mine?'me ':''}c-${L.c}" role="button" tabindex="0" data-callrec="1" aria-label="${L.t}. Нажмите, чтобы позвонить"><span class="cl-i">${ic}</span><span class="cl-t"><b>${L.t}</b><span>${sub}</span></span><button class="cl-b" type="button" tabindex="-1" aria-hidden="true">${ci.video?KI.cam:KI.phone}</button></div>`};
  return{info,html,look}
})();
