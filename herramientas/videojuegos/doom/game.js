"use strict";
(() => {
  const strings={
    es:{catalogue:"Zona de juegos",language:"Idioma",back:"Volver a juegos",subtitle:"Acción retro en primera persona, con el motor Chocolate Doom.",load:"Cargar juego",loading:"Cargando recursos",engine:"Inicializando motor",ready:"Listo para jugar",play:"Jugar",starting:"Iniciando partida",playing:"En juego",initial:"Listo para cargar",failed:"No se pudo iniciar. Recarga e intenta nuevamente.",retry:"Recargar",loadHint:"Carga inicial aproximada de 35 MB. El juego se ejecuta en tu propio navegador.",readyHint:"Pulsa Jugar para iniciar.",details:"Detalles técnicos",touch:"Controles táctiles",sound:"Sonido",soundEnable:"Activar sonido",soundMute:"Silenciar",soundUnavailable:"Activar sonido",moveStick:"Joystick: mover y girar",fullscreen:"Pantalla completa",exitFullscreen:"Salir de pantalla completa",left:"Girar a la izquierda",right:"Girar a la derecha",up:"Avanzar",down:"Retroceder",strafeL:"Lateral I",strafeR:"Lateral D",fire:"Disparar",use:"Usar",run:"Correr",enter:"Entrar",menu:"Menú",controls:"Controles",movement:"Mover / girar",strafe:"Desplazar lateralmente",weapons:"Cambiar arma",touchHint:"Usa el joystick con el pulgar izquierdo y mantén pulsado Disparar con el derecho. Puedes guardar desde el menú.",credits:"Créditos y licencias",about:"Freedoom utiliza contenido original de libre distribución. No incluye los recursos comerciales de Doom. El motor Chocolate Doom se publica bajo GPLv2 y el contenido Freedoom bajo BSD de 3 cláusulas.",port:"Port web original",engineSource:"Código fuente del motor",authors:"Autores de Freedoom",saveReady:"Las partidas guardadas desde el menú se conservan en este navegador.",saved:"Partida guardada en este navegador.",saveError:"No se pudo guardar localmente: comprueba el almacenamiento del navegador.",fileError:"Abre el juego desde un servidor HTTP(S), no como archivo local."},
    en:{catalogue:"Gaming Zone",language:"Language",back:"Back to games",subtitle:"Retro first-person action powered by Chocolate Doom.",load:"Load game",loading:"Loading assets",engine:"Initializing engine",ready:"Ready to play",play:"Play",starting:"Starting game",playing:"Playing",initial:"Ready to load",failed:"Unable to start. Reload and try again.",retry:"Reload",loadHint:"The initial download is about 35 MB. The game runs on your own browser.",readyHint:"Press Play to start.",details:"Technical details",touch:"Touch controls",sound:"Sound",soundEnable:"Enable sound",soundMute:"Mute sound",soundUnavailable:"Enable sound",moveStick:"Joystick: move and turn",fullscreen:"Fullscreen",exitFullscreen:"Exit fullscreen",left:"Turn left",right:"Turn right",up:"Move forward",down:"Move backward",strafeL:"Strafe L",strafeR:"Strafe R",fire:"Fire",use:"Use",run:"Run",enter:"Enter",menu:"Menu",controls:"Controls",movement:"Move / turn",strafe:"Strafe",weapons:"Change weapon",touchHint:"Move the joystick with your left thumb and hold Fire with your right. Save from the game menu.",credits:"Credits and licenses",about:"Freedoom uses its own freely distributed content and does not include commercial Doom assets. Chocolate Doom is licensed under GPLv2 and Freedoom content under the 3-clause BSD license.",port:"Original web port",engineSource:"Engine source code",authors:"Freedoom authors",saveReady:"Games saved from the menu are stored in this browser.",saved:"Game saved in this browser.",saveError:"Could not save locally: check browser storage.",fileError:"Open the game via HTTP(S), not as a local file."}
  };
  const $=id=>document.getElementById(id);
  const canvas=$("canvas"), player=$("player"), boot=$("boot"), bootBtn=$("bootBtn"), pad=$("pad"), progress=$("progress");
  const saveKey="jcm.freedoom.v1.saves", held=new Map();
  let phase="initial", saveState="", progressPct=null, touchEnabled=matchMedia("(any-pointer:coarse)").matches||((typeof navigator!=="undefined"?navigator.maxTouchPoints:0)||0)>0, running=false, logCount=0;
  let wadBytes=null, configBytes=null, saveSnapshot="", saveTimer=null;
  let nativeFullscreen=false, theater=false, fsReady=false;
  const joystick=$("joystick"), joyKnob=$("joyKnob"), soundToggle=$("soundToggle");
  let joyPointer=null, joyDirections=new Set(), pressSequence=0;
  let audioWanted=true, watchedAudioContext=null;
  const audioBackend=()=>window.Module?.SDL2;
  const currentContext=()=>audioBackend()?.audioContext;

  // A mobile browser may suspend the Web Audio device until a real user gesture.
  // Use the SDL mixer context itself, rather than duplicating game sounds.
  function updateSoundControl(){
    const ctx=currentContext(), output=Boolean(audioBackend()?.audio?.scriptProcessorNode);
    const active=Boolean(audioWanted&&ctx?.state==="running"&&output);
    soundToggle.disabled=phase!=="playing";
    soundToggle.textContent=SiteLang.t(phase!=="playing"?"sound":active?"soundMute":"soundEnable");
    soundToggle.setAttribute("aria-pressed",String(active));
    soundToggle.setAttribute("data-audio-state",ctx?.state||"unavailable");
    soundToggle.setAttribute("data-audio-output",String(output));
  }
  function watchAudio(ctx){
    if(ctx&&ctx!==watchedAudioContext){
      watchedAudioContext=ctx;
      ctx.addEventListener?.("statechange",updateSoundControl);
    }
    return ctx;
  }
  function prepareAudio(){
    // Called synchronously from the trusted Play click before callMain().
    // SDL will reuse this AudioContext when it opens its audio device.
    if(!window.Module)return;
    try{
      const Ctor=window.AudioContext||window.webkitAudioContext;
      if(!Ctor)return;
      const backend=window.Module.SDL2||(window.Module.SDL2={});
      if(!backend.audioContext||backend.audioContext.state==="closed")backend.audioContext=new Ctor();
      watchAudio(backend.audioContext);
      resumeAudio();
    }catch(e){log("Audio initialization: "+(e?.message||e));}
  }
  function resumeAudio(){
    if(!audioWanted)return;
    const ctx=watchAudio(currentContext());
    if(!ctx||ctx.state==="closed")return;
    try{
      // Call resume inside a real click/touch-end; never await before starting.
      if(ctx.state!=="running")Promise.resolve(ctx.resume()).then(updateSoundControl).catch(e=>{log("Audio resume: "+(e?.message||e));updateSoundControl();});
      else updateSoundControl();
    }catch(e){log("Audio resume: "+(e?.message||e));updateSoundControl();}
  }
  soundToggle.addEventListener("click",()=>{
    if(phase!=="playing")return;
    const ctx=currentContext();
    if(audioWanted&&ctx?.state==="running"&&audioBackend()?.audio?.scriptProcessorNode){
      audioWanted=false;
      try{Promise.resolve(ctx.suspend()).then(updateSoundControl).catch(e=>{audioWanted=true;log(e);updateSoundControl();});}catch(e){audioWanted=true;log(e);}
      updateSoundControl();
    }else{
      audioWanted=true;
      if(ctx)resumeAudio();else prepareAudio();
      updateSoundControl();
    }
  });
  // Safari/iOS treats touch-end/click as activation; a synthetic key event
  // from an on-screen control must not be relied on to unlock audio.
  function unlockOnGesture(e){
    if(e.isTrusted!==false&&phase==="playing"&&audioWanted&&currentContext()?.state!=="running")resumeAudio();
  }
  for(const event of ["pointerup","touchend","keydown"])document.addEventListener(event,unlockOnGesture,{capture:true,passive:true});


  function log(message) {
    if(logCount++>=250)return;
    $("diagnostics").hidden=false;
    $("log").textContent+=String(message)+"\n";
    $("log").scrollTop=$("log").scrollHeight;
  }
  function isFull(){return Boolean(document.fullscreenElement===player||theater);}
  function updateLanguage(){
    $("playerStatus").textContent=SiteLang.t(phase)+(phase==="loading"&&progressPct!==null?" "+progressPct+"%":"");
    const key={initial:"load",loading:"loading",engine:"engine",ready:"play",starting:"starting",playing:"play",failed:"retry"}[phase];
    bootBtn.textContent=SiteLang.t(key);
    bootBtn.disabled=phase==="loading"||phase==="engine"||phase==="starting"||phase==="playing";
    $("bootHint").textContent=SiteLang.t(phase==="ready"?"readyHint":phase==="failed"?"failed":"loadHint");
    $("fullscreen").textContent=SiteLang.t(isFull()?"exitFullscreen":"fullscreen");
    $("fullscreen").setAttribute("aria-pressed",String(isFull()));
    $("touchToggle").setAttribute("aria-pressed",String(touchEnabled));
    $("runToggle").setAttribute("aria-pressed",String(running));
    $("saveStatus").textContent=saveState?SiteLang.t(saveState):"";
    updateSoundControl();
  }
  function setPhase(next){phase=next;updateLanguage();}
  function setSaveState(next){saveState=next;updateLanguage();}
  function fail(err){
    log(err?.message||err);
    if(phase==="playing"){persistSaves();releaseAll();}
    progress.hidden=true;
    setPhase("failed");
    boot.hidden=false;
    pad.hidden=true;
    $("diagnostics").open=true;
  }
  function applyTouch(){pad.hidden=!(phase==="playing"&&touchEnabled);updateLanguage();}
  SiteLang.init(strings,updateLanguage);
  $("touchToggle").addEventListener("click",()=>{
    touchEnabled=!touchEnabled; if(!touchEnabled)releaseAll();
    applyTouch(); if(phase==="playing")canvas.focus({preventScroll:true});
  });

  async function toggleFullscreen(){
    if(theater){
      theater=false;player.classList.remove("theater");document.body.classList.remove("theater-open");
    }else if(document.fullscreenElement===player){
      try{await document.exitFullscreen();}catch(e){log(e);}
    }else{
      try{
        if(!player.requestFullscreen)throw Error("Fullscreen API unavailable");
        await player.requestFullscreen();
      }catch(_){
        theater=true;player.classList.add("theater");document.body.classList.add("theater-open");
        player.scrollIntoView({block:"nearest"});
      }
    }
    updateLanguage();
    if(phase==="playing")canvas.focus({preventScroll:true});
  }
  $("fullscreen").addEventListener("click",toggleFullscreen);
  document.addEventListener("fullscreenchange",()=>{nativeFullscreen=document.fullscreenElement===player;updateLanguage();});

  const KEY={
    ArrowUp:["ArrowUp","ArrowUp",38],ArrowDown:["ArrowDown","ArrowDown",40],ArrowLeft:["ArrowLeft","ArrowLeft",37],ArrowRight:["ArrowRight","ArrowRight",39],
    Control:["Control","ControlLeft",17],Space:[" ","Space",32],Shift:["Shift","ShiftLeft",16],Escape:["Escape","Escape",27],Enter:["Enter","Enter",13],
    Comma:[",","Comma",188],Period:[".","Period",190],
    ...Object.fromEntries(Array.from({length:7},(_,i)=>["Digit"+(i+1),[String(i+1),"Digit"+(i+1),49+i]]))
  };
  function send(type,name){
    const k=KEY[name];if(!k||phase!=="playing")return;
    const ev=new KeyboardEvent(type,{key:k[0],code:k[1],keyCode:k[2],which:k[2],bubbles:true,cancelable:true});
    try{Object.defineProperty(ev,"keyCode",{get:()=>k[2]});Object.defineProperty(ev,"which",{get:()=>k[2]});}catch(_){}
    canvas.dispatchEvent(ev);
  }
  function hold(el,name,id){
    if(held.has(id))return;
    const already=[...held.values()].some(v=>v.name===name);
    held.set(id,{el,name,started:Date.now()});el.classList.add("on");
    if(!already)send("keydown",name);
  }
  function release(id){
    const item=held.get(id);if(!item)return;held.delete(id);
    if(![...held.values()].some(v=>v.el===item.el))item.el.classList.remove("on");
    if(![...held.values()].some(v=>v.name===item.name))send("keyup",item.name);
  }
  function releaseTap(id){
    const item=held.get(id);if(!item)return;
    const delay=Math.max(0,90-(Date.now()-item.started));
    if(delay)setTimeout(()=>release(id),delay);else release(id);
  }
  function resetJoystick(){
    const pointer=joyPointer;joyPointer=null;
    for(const name of joyDirections)release("joy:"+name);
    joyDirections.clear();
    joyKnob.style.setProperty("--joy-x","0px");joyKnob.style.setProperty("--joy-y","0px");
    joystick.classList.remove("on");
    if(pointer!==null){try{joystick.releasePointerCapture(pointer);}catch(_){}}
  }
  function releaseAll(){
    resetJoystick();
    for(const id of [...held.keys()])release(id);
    if(running){send("keyup","Shift");running=false;$("runToggle").classList.remove("on");}
    updateLanguage();
  }

  // The stick supports diagonal movement, simultaneous firing, a dead zone,
  // and pointer capture so a thumb sliding off its rim still stays in control.
  function moveJoystick(e){
    if(e.pointerId!==joyPointer||phase!=="playing")return;
    e.preventDefault();
    const rect=joystick.getBoundingClientRect(), travel=Math.max(1,Math.min(rect.width,rect.height)*.31);
    const dx=e.clientX-(rect.left+rect.width/2),dy=e.clientY-(rect.top+rect.height/2);
    const scale=Math.max(1,Math.hypot(dx,dy)/travel),x=dx/scale,y=dy/scale;
    joyKnob.style.setProperty("--joy-x",x.toFixed(1)+"px");joyKnob.style.setProperty("--joy-y",y.toFixed(1)+"px");
    const next=new Set();
    const values={ArrowUp:-y/travel,ArrowDown:y/travel,ArrowLeft:-x/travel,ArrowRight:x/travel};
    for(const [name,value] of Object.entries(values)){
      if(value>(joyDirections.has(name) ? .20 : .32))next.add(name);
    }
    for(const name of joyDirections)if(!next.has(name))release("joy:"+name);
    for(const name of next)if(!joyDirections.has(name))hold(joystick,name,"joy:"+name);
    joyDirections=next;
  }
  joystick.addEventListener("pointerdown",e=>{
    if(phase!=="playing"||joyPointer!==null)return;
    if(e.pointerType==="mouse"&&e.button!==0)return;
    e.preventDefault();joyPointer=e.pointerId;canvas.focus({preventScroll:true});
    try{joystick.setPointerCapture(e.pointerId);}catch(_){}
    moveJoystick(e);
  });
  joystick.addEventListener("pointermove",moveJoystick);
  for(const event of ["pointerup","pointercancel","lostpointercapture"]){
    joystick.addEventListener(event,e=>{
      if(e.pointerId===joyPointer){e.preventDefault();resetJoystick();}
    });
  }

  document.querySelectorAll(".pad-btn[data-key]").forEach(el=>{
    const name=el.dataset.key, pointers=new Map();
    el.addEventListener("pointerdown",e=>{
      if(phase!=="playing"||(e.pointerType==="mouse"&&e.button!==0))return;
      e.preventDefault();canvas.focus({preventScroll:true});
      const old=pointers.get(e.pointerId);if(old)release(old);
      const token="button:"+(++pressSequence);
      pointers.set(e.pointerId,token);
      try{el.setPointerCapture(e.pointerId);}catch(_){}
      hold(el,name,token);
    });
    for(const type of ["pointerup","pointercancel","lostpointercapture"])el.addEventListener(type,e=>{
      e.preventDefault();
      const token=pointers.get(e.pointerId);if(!token)return;
      pointers.delete(e.pointerId);
      if(type==="pointerup")releaseTap(token);else release(token);
    });
    // Minimum tap duration prevents the engine missing quick mobile taps.
    el.addEventListener("click",e=>{
      if(e.detail===0&&phase==="playing"){
        const token="button:"+(++pressSequence);hold(el,name,token);releaseTap(token);
      }
    });
  });
  $("runToggle").addEventListener("click",()=>{
    if(phase!=="playing")return;running=!running;
    $("runToggle").classList.toggle("on",running);send(running?"keydown":"keyup","Shift");updateLanguage();
    canvas.focus({preventScroll:true});
  });
  window.addEventListener("blur",releaseAll);
  document.addEventListener("visibilitychange",()=>{if(document.hidden){releaseAll();persistSaves();}});
  window.addEventListener("pagehide",()=>{persistSaves();releaseAll();});
  canvas.addEventListener("contextmenu",e=>e.preventDefault());

  // The engine uses MEMFS. Mirror save slots into localStorage and restore them
  // before main() so a reload does not discard games saved via the game menu.
  const safeName=name=>/^doomsav[0-9]+\.dsg$/i.test(name);
  function toBase64(bytes){
    let bin=""; for(let i=0;i<bytes.length;i+=16384)bin+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(bin);
  }
  function fromBase64(value){
    const raw=atob(value);return Uint8Array.from(raw,c=>c.charCodeAt(0));
  }
  function restoreSaves(FS){
    try{
      const raw=localStorage.getItem(saveKey);if(!raw){setSaveState("saveReady");return;}
      const slots=JSON.parse(raw);
      for(const [name,data] of Object.entries(slots)){
        if(!safeName(name)||typeof data!=="string"||data.length>6000000)continue;
        FS.writeFile("/savefiles/"+name,fromBase64(data));
      }
      saveSnapshot=raw;setSaveState("saveReady");
    }catch(e){log("Save restore: "+e.message);setSaveState("saveError");}
  }
  function persistSaves(){
    if(!fsReady||!window.Module?.FS)return;
    try{
      const slots={};const FS=window.Module.FS;
      for(const name of FS.readdir("/savefiles").filter(safeName).sort())slots[name]=toBase64(FS.readFile("/savefiles/"+name));
      const next=JSON.stringify(slots);
      if(next!==saveSnapshot){
        if(!Object.keys(slots).length&&!saveSnapshot)return;
        localStorage.setItem(saveKey,next);saveSnapshot=next;setSaveState("saved");
      }
    }catch(e){if(saveState!=="saveError")log("Save write: "+e.message);setSaveState("saveError");}
  }

  async function downloadWad(){
    const total=28795076;
    const data=new Uint8Array(total);
    let offset=0;
    function append(chunk){
      if(offset+chunk.byteLength>total)throw Error("WAD size exceeds expected length");
      data.set(chunk,offset);offset+=chunk.byteLength;
      progressPct=Math.min(100,Math.floor(offset*100/total));
      progress.value=progressPct;updateLanguage();
    }
    for(let i=0;i<4;i++){
      const name="freedoom1.part-"+String(i).padStart(2,"0");
      const response=await fetch(name,{cache:"default"});
      if(!response.ok)throw Error(name+" HTTP "+response.status);
      const expected=Math.min(7200000,total-i*7200000),start=offset;
      if(!response.body?.getReader){append(new Uint8Array(await response.arrayBuffer()));}
      else{
        const reader=response.body.getReader();
        for(;;){
          const {value,done}=await reader.read();if(done)break;
          append(value);
        }
      }
      if(offset-start!==expected)throw Error(name+" has an invalid length");
    }
    if(offset!==total)throw Error("WAD incomplete");
    return data;
  }
  function loadEngine(){
    return new Promise((resolve,reject)=>{
      let completed=false;
      const timer=setTimeout(()=>reject(Error("Engine startup timed out")),60000);
      window.Module={
        canvas,noInitialRun:true,noExitRuntime:true,
        print:line=>log(line),printErr:line=>log(line),
        setStatus:line=>{if(line)log(line);},
        preRun(){
          const FS=window.Module.FS;
          try{FS.mkdir("/savefiles");}catch(_){}
          FS.writeFile("/freedoom1.wad",wadBytes);
          FS.writeFile("/default.cfg",configBytes);
          wadBytes=null;configBytes=null;restoreSaves(FS);fsReady=true;
        },
        onRuntimeInitialized(){completed=true;clearTimeout(timer);resolve();},
        onAbort(reason){clearTimeout(timer);const e=Error("Engine aborted: "+reason);if(completed)fail(e);else reject(e);},
        onExit(status){log("Engine exited: "+status);persistSaves();if(phase==="playing")fail(Error("Game exited"));}
      };
      const script=document.createElement("script");script.src="websockets-doom.js";
      script.onerror=()=>{clearTimeout(timer);reject(Error("Failed to load engine script"));};
      document.body.appendChild(script);
    });
  }
  async function load(){
    if(location.protocol==="file:"){fail(SiteLang.t("fileError"));return;}
    if(typeof WebAssembly==="undefined"){fail(Error("WebAssembly unavailable"));return;}
    setPhase("loading");progress.hidden=false;progress.value=0;
    try{
      const [wad,cfg]=await Promise.all([downloadWad(),fetch("default.cfg?v=20261226-02").then(r=>{if(!r.ok)throw Error("Config HTTP "+r.status);return r.arrayBuffer();})]);
      if(wad.length!==28795076||String.fromCharCode(...wad.subarray(0,4))!=="IWAD")throw Error("Freedoom IWAD is invalid or incomplete");
      wadBytes=wad;configBytes=new Uint8Array(cfg);
      progress.removeAttribute("value");setPhase("engine");
      await loadEngine();
      progress.hidden=true;setPhase("ready");
    }catch(e){fail(e);}
  }
  function start(){
    setPhase("starting");canvas.focus({preventScroll:true});
    const args=["-iwad","freedoom1.wad","-window","-nogui","-nomusicpacks","-config","default.cfg","-savedir","/savefiles"];
    prepareAudio();
    try{
      if(typeof callMain==="function")callMain(args);
      else if(typeof window.Module.callMain==="function")window.Module.callMain(args);
      else throw Error("Engine entry point unavailable");
      boot.hidden=true;setPhase("playing");applyTouch();
      watchAudio(currentContext());resumeAudio();updateSoundControl();
      log("Web Audio: "+(currentContext()?.state||"unavailable")+", SDL output: "+Boolean(audioBackend()?.audio?.scriptProcessorNode));
      canvas.focus({preventScroll:true});saveTimer=setInterval(persistSaves,1800);
    }catch(e){fail(e);}
  }
  bootBtn.addEventListener("click",()=>{
    if(phase==="initial")load();
    else if(phase==="ready")start();
    else if(phase==="failed")location.reload();
  });
  window.addEventListener("unhandledrejection",e=>{if(["loading","engine","starting","playing"].includes(phase))fail(e.reason);});
  window.addEventListener("error",e=>{if(["engine","starting","playing"].includes(phase))log(e.message||"Runtime error");});
})();
