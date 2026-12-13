/* Offline, room-level investigation log. Save IDs, never live NPC objects or combat timers. */
const FieldLog=(()=>{
  'use strict';
  const key='se-plantao-v1', ids=Object.keys(ROOMS), names=['Redação','Consultas públicas','Órgão de controle','Encontro com Elias','Gabinete','Fechamento'];
  const vital=[2,3,5,6,8,10], byId=n=>document.getElementById(n);
  const files=ids.flatMap(r=>ROOMS[r].entities.filter(e=>e.type==='clue').map(e=>({room:r,e})));
  const topics=['Relato da moradora','Anúncios de inauguração','Repasse público','Direção do instituto','Notas fiscais','Vistoria','Análise técnica','Registro da empresa','Lista de atendimentos','Arquivos contábeis'];
  const need=()=>files.filter(({e})=>vital.includes(e.ord)&&!e._collected);
  const gate=e=>e.locked==='guard'?game.guardStunned<=0:e.locked==='boss'?!game.bossBeaten:!!(e.locked&&!game.abilities[e.locked]);
  function nearDoor(e,p=game.player){
    const x=Math.max(28,Math.min(W-28,e.x*TILE+16));
    return Math.abs(p.x+p.w/2-x)<53 && Math.abs(p.y+p.h-(e.y+1)*TILE)<39;
  }
  const book=byId('notebook'),resume=byId('resumeGame'),back=byId('backToWork'),visited=new Set();
  let saved=null,focusRoom=null,paused=false;
  function persist(){
    if(!game.spawnPoint||game.state==='end'||game.state==='fired')return;
    visited.add(game.room);
    saved={version:1,room:game.room,side:game.spawnPoint.x>W/2?'right':'left',difficulty:game.difficulty,
      clues:game.clues.map(e=>e.ord),tools:Object.keys(game.abilities).filter(k=>game.abilities[k]),
      bossBeaten:game.bossBeaten,visited:[...visited]};
    try{localStorage.setItem(key,JSON.stringify(saved));}catch{}
  }
  function read(){
    try{
      const s=JSON.parse(localStorage.getItem(key));
      if(s?.version!==1||!ids.includes(s.room)||!Object.hasOwn(DIFFICULTIES,s.difficulty)||!Array.isArray(s.clues)||!s.clues.every(n=>Number.isInteger(n)&&n>=1&&n<=10)||!Array.isArray(s.tools)||!s.tools.every(k=>Object.hasOwn(game.abilities,k))||!Array.isArray(s.visited)||!s.visited.every(r=>ids.includes(r))||typeof s.bossBeaten!=='boolean')return;
      if((ids.indexOf(s.room)>3&&!s.tools.includes('doc'))||(s.room==='publicacao'&&!s.bossBeaten))return;
      saved=s;resume.hidden=false;
      resume.textContent='Continuar · '+names[ids.indexOf(s.room)]+' · '+s.clues.length+'/10';
      byId('startBtn').textContent='Nova apuração';
    }catch{}
  }
  function erase(){saved=null;try{localStorage.removeItem(key);}catch{}}
  function syncTools(){
    for(const [k,hud,btn,label] of [['cam','abCam','.tc-z','Câmera'],['rec','abRec','.tc-x','Gravador'],['ped','abPed','.tc-c','Pedido formal'],['chief','abChief','.tc-v','Editora-chefe']]){
      const on=game.abilities[k],b=document.querySelector(btn);
      byId(hud).classList.toggle('on',on);b.classList.toggle('locked',!on);
      b.setAttribute('aria-label',label+(on?'':' (bloqueado)'));
    }
    byId('clueCount').textContent=game.clues.length+'/'+game.totalClues;
  }
  function restore(){
    if(!saved)return;
    const s=saved;
    unlockAudio();dismissVolumeHint();releaseAllInputs();setDifficulty(s.difficulty);
    document.body.classList.add('playing');byId('titleScreen').classList.add('hidden');byId('hud').classList.remove('hidden');byId('audioPanel').classList.remove('show');
    for(const name of s.visited){visited.add(name);_roomIntroSeen[name]=true;}
    for(const k of s.tools)game.abilities[k]=true;
    game.clues=files.filter(({e})=>s.clues.includes(e.ord)).map(({e})=>(e._collected=true,e));
    game.bossBeaten=s.bossBeaten;
    const boss=ROOMS.confronto.entities.find(e=>e.type==='boss');
    boss.defeated=s.bossBeaten;if(boss.defeated){boss._maxHp=boss.hp;boss._hp=0;boss._y=boss.y*TILE;}
    game.state='play';
    const spawn=s.side==='right'?{x:28,y:13}:s.room==='redacao'?null:{x:1,y:13};
    setRoom(s.room,spawn);game.player.invuln=80;syncTools();setMute(!soundOn);
  }
  function objective(id){
    const a=game.abilities;
    if(game.bossBeaten&&id!=='publicacao'){
      const pend=need().filter(f=>f.room===id);
      if(pend.length)return 'Falta conferir: '+pend.map(({e})=>topics[e.ord-1].toLowerCase()).join(' e ')+'. '+(pend[0].e.y<13?'Procure nas plataformas.':'Procure no chão.');
      if(need().length){
        const target=need()[0].room;
        return 'Há provas em '+names[ids.indexOf(target)]+'. Vá à '+(ids.indexOf(target)>ids.indexOf(id)?'direita.':'esquerda.');
      }
      return 'Documentação conferida. Siga à direita até o fechamento.';
    }
    if(id==='redacao')return 'Fale com Marta [E]. Vá à direita para consultar os documentos.';
    if(id==='arquivo')return !a.cam?'Suba as estantes em zigue-zague. A câmera fica na mais alta.':'Siga à direita para o órgão de controle. Use o flash [Z] para passar pelos lobistas.';
    if(id==='forum'){
      if(!a.cam)return 'Volte à esquerda para pegar a câmera nas consultas públicas.';
      if(!a.rec)return 'Pegue o gravador no alto. Depois use o flash [Z] perto da saída à direita.';
      return 'Use o flash [Z] junto à segurança e atravesse a porta com [E].';
    }
    if(id==='campo')return !a.rec?'Volte à esquerda e suba até o gravador.':!a.doc?'Converse com Elias [E] para receber o pendrive.':'Confira os arquivos dos dois lados de Elias. O gabinete fica à direita.';
    if(id==='confronto')return game.bossBeaten?'A porta da direita está aberta. À esquerda, você pode voltar às provas.':'O pedido [C] atravessa a blindagem. A editora [V] afasta os aliados. Chamadas: '+game.chiefCharges+'/2.';
    return need().length?'Ainda faltam provas essenciais. Use a porta da esquerda para voltar.':'A pauta está pronta. Aproxime-se da mesa central para fechar a matéria.';
  }
  function drawMap(id){
    const room=ROOMS[id],c=byId('routeView').getContext('2d');
    c.fillStyle='#101d2b';c.fillRect(0,0,960,360);
    c.fillStyle='#58636b';
    for(let y=0;y<=14;y++)for(let x=0;x<30;x++)if(room.map[y][x]==='#')c.fillRect(x*32,(y-4)*32,32,9);
    for(const e of room.entities){
      const x=(e.x+.5)*32,y=(e.y-3)*32-18;
      if(e.type==='door'){c.fillStyle=gate(e)?'#db8068':'#86dfc0';c.fillRect(x-8,y-30,16,48);}
      if(e.type==='clue'&&!e._collected&&(!e.hidden||game.abilities[e.hiddenBy])){
        c.fillStyle=vital.includes(e.ord)?'#f0b844':'#faefcb';c.fillRect(x-13,y-17,26,33);
      }
      if((e.type==='ability'&&!game.abilities[e.key])||e.type==='finish'||e.type==='npc'||e.type==='guard'){
        c.fillStyle='#82dcba';c.beginPath();c.arc(x,y-9,13,0,Math.PI*2);c.fill();
      }
    }
    if(id===game.room){
      const x=game.player.x+game.player.w/2, y=Math.max(22,game.player.y+game.player.h-179);
      c.fillStyle='#fff';c.beginPath();c.moveTo(x-15,y-9);c.lineTo(x+15,y-9);c.lineTo(x,y+12);c.fill();
    }
  }
  function select(id){
    focusRoom=id;
    const nav=byId('rooms');nav.replaceChildren();
    ids.forEach((rid,i)=>{
      const b=document.createElement('button'),roomFiles=files.filter(f=>f.room===rid);
      b.type='button'; b.disabled=!visited.has(rid);b.textContent=names[i]+(roomFiles.length?'  '+roomFiles.filter(x=>x.e._collected).length+'/'+roomFiles.length:'');
      b.setAttribute('aria-pressed',String(rid===id));if(rid===game.room)b.setAttribute('aria-current','location');
      b.onclick=()=>select(rid);nav.append(b);
    });
    byId('lead').textContent=objective(id);
    byId('progressText').textContent=(6-need().length)+'/6 provas essenciais';
    byId('docs').replaceChildren();
    for(const {room,e} of files.filter(f=>f.room===id)){
      const row=document.createElement('details'),label=document.createElement('summary');
      label.textContent=(e._collected?'✓ ':'○ ')+topics[e.ord-1]+(vital.includes(e.ord)?' · essencial':'');
      if(e._collected)row.className='obtained';row.append(label);
      const detail=document.createElement('p');
      detail.textContent=e._collected?e.text:e.hidden&&!game.abilities.doc?'Leia o pendrive de Elias para localizar este arquivo.':(e.y<13?'Procure nas plataformas, ':'Procure no chão, ')+(e.x<10?'à esquerda.':e.x<19?'no centro.':'à direita.');
      row.append(detail);byId('docs').append(row);
    }
    drawMap(id);book.scrollTop=0;
  }
  function open(){
    if(game.state!=='play'||game.fadeDir)return;
    releaseAllInputs();game.state='notebook';paused=true;Music.setDucked(true,'notebook');select(game.room);
    byId('audioPanel').classList.remove('show');book.showModal();
  }
  function close(){
    if(!paused)return;
    paused=false;book.close();Music.setDucked(false,'notebook');releaseAllInputs();
    game.state='play';last=performance.now();simAccumulator=0;byId('openLog').blur();
  }
  byId('openLog').onclick=open;byId('closeLog').onclick=close;
  book.addEventListener('cancel',e=>{e.preventDefault();close();});
  window.addEventListener('keydown',e=>{
    const k=e.key.toLowerCase();
    if(k==='m'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();paused?close():open();return;}
    if(paused){e.stopImmediatePropagation();if(k==='escape'){e.preventDefault();close();}}
    else if(game.state==='tutorial'&&['escape','enter',' '].includes(k)&&!e.repeat){
      e.preventDefault();e.stopImmediatePropagation();
      if(_activeInfo)closeInfoCard();else if(k==='escape')endTutorial();else nextTutorialStep();
      releaseAllInputs();
    }
  },true);
  resume.onclick=restore;
  byId('startBtn').addEventListener('click',e=>{
    if(saved&&!confirm('Substituir a apuração salva e começar do zero?')){e.stopImmediatePropagation();return;}
    erase();document.body.classList.add('playing');
  },true);
  byId('replayBtn').addEventListener('click',erase,true);
  back.onclick=()=>{
    const dest=need()[0]?.room;if(!dest)return;
    byId('endScreen').classList.add('hidden');releaseAllInputs();game.state='play';
    setRoom(dest,{x:1,y:13});game.player.invuln=100;open();
  };
  function ending(){back.hidden=!need().length;if(!need().length)erase();}
  read();
  return {persist,syncTools,gate,nearDoor,need,ending,erase,objective};
})();
// Retain the site's course invitation in normal document flow, never over controls.
(()=>{
  const move=()=>{
    const banner=document.querySelector('df-course-banner');
    if(!banner)return false;
    document.getElementById('titleScreen').append(banner);return true;
  };
  if(!move()){
    const watcher=new MutationObserver(()=>{if(move())watcher.disconnect();});
    watcher.observe(document.body,{childList:true});
  }
})();
