"use strict";
(() => {
  const strings={
    es:{catalogue:"Zona de juegos",language:"Idioma",back:"Volver a juegos",subtitle:"Acción retro en primera persona, con el motor Chocolate Doom.",load:"Cargar juego",loading:"Cargando recursos",engine:"Inicializando motor",ready:"Listo para jugar",play:"Jugar",starting:"Iniciando partida",playing:"En juego",initial:"Listo para cargar",failed:"No se pudo iniciar. Recarga e intenta nuevamente.",retry:"Recargar",loadHint:"Carga inicial aproximada de 35 MB. El juego se ejecuta en tu propio navegador.",readyHint:"Pulsa Jugar para iniciar.",details:"Detalles técnicos",touch:"Controles táctiles",fullscreen:"Pantalla completa",exitFullscreen:"Salir de pantalla completa",left:"Girar a la izquierda",right:"Girar a la derecha",up:"Avanzar",down:"Retroceder",strafeL:"Lateral I",strafeR:"Lateral D",fire:"Disparar",use:"Usar",run:"Correr",enter:"Entrar",menu:"Menú",controls:"Controles",movement:"Mover / girar",strafe:"Desplazar lateralmente",weapons:"Cambiar arma",touchHint:"En teléfono o tablet, activa los controles táctiles. Puedes guardar desde el menú del juego.",credits:"Créditos y licencias",about:"Freedoom utiliza contenido original de libre distribución. No incluye los recursos comerciales de Doom. El motor Chocolate Doom se publica bajo GPLv2 y el contenido Freedoom bajo BSD de 3 cláusulas.",port:"Port web original",engineSource:"Código fuente del motor",authors:"Autores de Freedoom",saveReady:"Las partidas guardadas desde el menú se conservan en este navegador.",saved:"Partida guardada en este navegador.",saveError:"No se pudo guardar localmente: comprueba el almacenamiento del navegador.",fileError:"Abre el juego desde un servidor HTTP(S), no como archivo local."},
    en:{catalogue:"Gaming Zone",language:"Language",back:"Back to games",subtitle:"Retro first-person action powered by Chocolate Doom.",load:"Load game",loading:"Loading assets",engine:"Initializing engine",ready:"Ready to play",play:"Play",starting:"Starting game",playing:"Playing",initial:"Ready to load",failed:"Unable to start. Reload and try again.",retry:"Reload",loadHint:"The initial download is about 35 MB. The game runs on your own browser.",readyHint:"Press Play to start.",details:"Technical details",touch:"Touch controls",fullscreen:"Fullscreen",exitFullscreen:"Exit fullscreen",left:"Turn left",right:"Turn right",up:"Move forward",down:"Move backward",strafeL:"Strafe L",strafeR:"Strafe R",fire:"Fire",use:"Use",run:"Run",enter:"Enter",menu:"Menu",controls:"Controls",movement:"Move / turn",strafe:"Strafe",weapons:"Change weapon",touchHint:"On phones and tablets, enable touch controls. Save from the game menu.",credits:"Credits and licenses",about:"Freedoom uses its own freely distributed content and does not include commercial Doom assets. Chocolate Doom is licensed under GPLv2 and Freedoom content under the 3-clause BSD license.",port:"Original web port",engineSource:"Engine source code",authors:"Freedoom authors",saveReady:"Games saved from the menu are stored in this browser.",saved:"Game saved in this browser.",saveError:"Could not save locally: check browser storage.",fileError:"Open the game via HTTP(S), not as a local file."}
  };
  const $=id=>document.getElementById(id);
  const canvas=$("canvas"), player=$("player"), boot=$("boot"), bootBtn=$("bootBtn"), pad=$("pad"), progress=$("progress");
  const saveKey="jcm.freedoom.v1.saves", held=new Map();
  let phase="initial", saveState="", progressPct=null, touchEnabled=matchMedia("(pointer:coarse)").matches, running=false, logCount=0;
  let wadBytes=null, configBytes=null, saveSnapshot="", saveTimer=null;
  let nativeFullscreen=false, theater=false, fsReady=false;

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
  }
  function setPhase(next){phase=next;updateLanguage();}
  function setSaveState(next){saveState=next;updateLanguage();}
  function fail(err){
    log(err?.message||err);
    if(phase==="playing")persistSaves();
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
    held.set(id,{el,name});el.classList.add("on");
    if(!already)send("keydown",name);
  }
  function release(id){
    const item=held.get(id);if(!item)return;held.delete(id);
    if(![...held.values()].some(v=>v.el===item.el))item.el.classList.remove("on");
    if(![...held.values()].some(v=>v.name===item.name))send("keyup",item.name);
  }
  function releaseAll(){
    for(const id of [...held.keys()])release(id);
    if(running){send("keyup","Shift");running=false;$("runToggle").classList.remove("on");}
    updateLanguage();
  }
  document.querySelectorAll(".pad-btn[data-key]").forEach(el=>{
    const name=el.dataset.key;
    el.addEventListener("pointerdown",e=>{
      if(phase!=="playing")return;e.preventDefault();canvas.focus({preventScroll:true});
      try{el.setPointerCapture(e.pointerId);}catch(_){}
      hold(el,name,e.pointerId);
    });
    for(const type of ["pointerup","pointercancel","lostpointercapture"])el.addEventListener(type,e=>{e.preventDefault();release(e.pointerId);});
    // Keyboard-activated buttons also send a short press.
    el.addEventListener("click",e=>{if(e.detail===0&&phase==="playing"){send("keydown",name);setTimeout(()=>send("keyup",name),110);}});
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
      const [wad,cfg]=await Promise.all([downloadWad(),fetch("default.cfg").then(r=>{if(!r.ok)throw Error("Config HTTP "+r.status);return r.arrayBuffer();})]);
      if(wad.length!==28795076||String.fromCharCode(...wad.subarray(0,4))!=="IWAD")throw Error("Freedoom IWAD is invalid or incomplete");
      wadBytes=wad;configBytes=new Uint8Array(cfg);
      progress.removeAttribute("value");setPhase("engine");
      await loadEngine();
      progress.hidden=true;setPhase("ready");
    }catch(e){fail(e);}
  }
  function start(){
    setPhase("starting");canvas.focus({preventScroll:true});
    const args=["-iwad","freedoom1.wad","-window","-nogui","-nomusic","-config","default.cfg","-savedir","/savefiles"];
    try{
      if(typeof callMain==="function")callMain(args);
      else if(typeof window.Module.callMain==="function")window.Module.callMain(args);
      else throw Error("Engine entry point unavailable");
      boot.hidden=true;setPhase("playing");applyTouch();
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
