"use strict";
const strings={
  es:{title:"Zona de juegos",intro:"Juegos de código abierto seleccionados para jugar directamente en el navegador.",tools:"Herramientas",language:"Idioma",available:"Juegos disponibles",play:"Jugar"},
  en:{title:"Gaming Zone",intro:"Selected open-source games to play directly in your browser.",tools:"Tools",language:"Language",available:"Available games",play:"Play"}
};
function renderGames(lang){
  document.title=SiteLang.t("title")+" | Javier Cortés Mac Evoy";
  const grid=document.getElementById("gamesGrid"); grid.replaceChildren();
  const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text)node.textContent=text;return node;};
  for(const game of GAMES){
    const card=el("article","game-card"), cover=el("div","game-cover");
    const coverFallback=()=>{
      cover.classList.remove("has-cover-image");
      cover.style.removeProperty("aspect-ratio");
      cover.replaceChildren(el("strong","",game.name));
    };
    if(game.cover){
      const img=el("img",game.cover.pixelArt?"cover-pixel-art":"");
      img.alt=game.cover.alt[lang]||game.name;
      img.width=game.cover.width; img.height=game.cover.height;
      img.decoding="async";
      cover.classList.add("has-cover-image");
      if(game.cover.width>0&&game.cover.height>0)cover.style.aspectRatio=game.cover.width+" / "+game.cover.height;
      img.addEventListener("error",coverFallback,{once:true});
      cover.append(img);
      img.src=game.cover.src;
    }else coverFallback();
    const body=el("div","game-card-body");
    const play=el("a","button button-primary",SiteLang.t("play"));play.href=game.path;
    body.append(el("div","game-meta",game.category[lang]),el("h2","",game.name),el("p","",game.description[lang]),el("div","game-meta",game.devices[lang]),play);
    card.append(cover,body);grid.append(card);
  }
}
SiteLang.init(strings,renderGames);
