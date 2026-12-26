"use strict";

/* Iconos de línea locales y consistentes, sin librerías externas.
   Sólo se usan elementos y trazados estáticos; ningún contenido HTML del usuario. */
const TOOL_ICONS = {
  antenna: [["path",{d:"M12 3v18M5 6l7 7 7-7M7 3l5 5 5-5M9 21h6"}]],
  activity:[["path",{d:"M3 12h4l3-8 4 16 3-8h4"}]],
  radio:[["rect",{x:3,y:9,width:18,height:12,rx:2}],["path",{d:"M5 9 19 3M8 14h.01M11 14h.01M15 14h3M15 17h3"}],["circle",{cx:8.5,cy:16.5,r:1.5}]],
  package:[["path",{d:"m12 3 9 5-9 5-9-5 9-5ZM3 8v8l9 5 9-5V8M12 13v8M7.5 5.5l9 5"}]],
  chart:[["path",{d:"M3 3v18h18M6 15l5-5 4 3 6-7M17 6h4v4"}]],
  calculator:[["rect",{x:5,y:2,width:14,height:20,rx:2}],["path",{d:"M8 6h8M8 10h2M14 10h2M8 14h2M14 14h2M8 18h2M14 18h2"}]],
  tag:[["path",{d:"M20.5 13.5 12 22 2 12V3h9l9.5 9.5a.7.7 0 0 1 0 1Z"}],["circle",{cx:7,cy:7,r:1.5}]],
  car:[["path",{d:"m5 11 2-5h10l2 5M5 18v2m14-2v2M4 14h3m10 0h3"}],["rect",{x:3,y:11,width:18,height:7,rx:2}]],
  qr:[["rect",{x:3,y:3,width:6,height:6,rx:1}],["rect",{x:15,y:3,width:6,height:6,rx:1}],["rect",{x:3,y:15,width:6,height:6,rx:1}],["path",{d:"M15 15h3v3h3v3h-6v-3m-3-15v3m0 3v3H9m6 0h6m-9 3v6"}]],
  lock:[["rect",{x:4,y:10,width:16,height:11,rx:2}],["path",{d:"M8 10V6a4 4 0 0 1 8 0v4m-4 4v3"}]],
  gamepad:[["rect",{x:2.5,y:7,width:19,height:10,rx:4}],["path",{d:"M6 12h5M8.5 9.5v5M15.5 10.5h.01M18 13.5h.01"}]],
  dice:[["rect",{x:3,y:3,width:18,height:18,rx:4}],["path",{d:"M7.5 7.5h.01m9 0h.01M12 12h.01m-4.5 4.5h.01m9 0h.01","stroke-width":3}]],
  arrow:[["path",{d:"M7 17 17 7M7 7h10v10"}]],
  default:[["rect",{x:3,y:3,width:7,height:7,rx:1}],["rect",{x:14,y:3,width:7,height:7,rx:1}],["rect",{x:3,y:14,width:7,height:7,rx:1}],["rect",{x:14,y:14,width:7,height:7,rx:1}]]
};

function catalogueIcon(name, className) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("fill","none");
  svg.setAttribute("stroke","currentColor");
  svg.setAttribute("stroke-width","1.7");
  svg.setAttribute("stroke-linecap","round");
  svg.setAttribute("stroke-linejoin","round");
  svg.setAttribute("aria-hidden","true");
  svg.setAttribute("focusable","false");
  if (className) svg.setAttribute("class",className);
  for (const [tag, attrs] of TOOL_ICONS[name] || TOOL_ICONS.default) {
    const node = document.createElementNS(ns,tag);
    Object.entries(attrs).forEach(([k,v]) => node.setAttribute(k,String(v)));
    svg.append(node);
  }
  return svg;
}

function catalogueText(obj, prop, lang) {
  return obj[prop + (lang === "en" ? "En" : "Es")] || "";
}

function renderFilters(lang="es", selected="all") {
  const container = document.getElementById("toolFilters");
  if (!container) return;
  const keys = [{id:"all",label:lang==="en"?"All":"Todas"},
    ...SITE_TOOLS.map(g=>({id:g.categoryKey,label:catalogueText(g,"category",lang)}))];
  if (container.children.length !== keys.length) {
    container.replaceChildren();
    for (const {id} of keys) {
      const button=document.createElement("button");
      button.type="button";
      button.className="category-filter";
      button.dataset.category=id;
      container.append(button);
    }
  }
  keys.forEach(({id,label},i)=>{
    const button=container.children[i];
    button.dataset.category=id;
    button.textContent=label;
    button.setAttribute("aria-pressed",String(selected===id));
  });
}

function renderTools(lang="es", query="", category="all") {
  const grid=document.getElementById("toolsGrid");
  if (!grid) return;
  grid.replaceChildren();
  const normalize = v=>String(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const tokens=normalize(query).trim().split(/\s+/).filter(Boolean);
  const text=(o,n)=>catalogueText(o,n,lang);
  const el=(tag,cls,value)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(value)node.textContent=value;
    return node;
  };
  let count=0;
  SITE_TOOLS.forEach(group=>{
    if(category!=="all"&&category!==group.categoryKey)return;
    group.tools.forEach(tool=>{
      const corpus=normalize([group.categoryEs,group.categoryEn,tool.titleEs,tool.titleEn,tool.descriptionEs||"",tool.descriptionEn||""].join(" "));
      if(!tokens.every(t=>corpus.includes(t)))return;
      count++;
      const card=el("a","tool-card "+group.iconClass);
      card.href=tool.url;
      card.dataset.toolKey=tool.key;
      if(tool.analyticsTool)card.dataset.analyticsTool=tool.analyticsTool;
      if(tool.analyticsEvent)card.dataset.analyticsEvent=tool.analyticsEvent;
      const top=el("div","app-top");
      const icon=el("span","app-icon");
      icon.append(catalogueIcon(tool.icon));
      const arrow=el("span","app-arrow");
      arrow.append(catalogueIcon("arrow"));
      top.append(icon,arrow);
      const categoryLabel=el("span","app-category",text(group,"category"));
      const title=el("h3","app-title",text(tool,"title"));
      const description=el("p","app-description",text(tool,"description"));
      card.append(top,categoryLabel,title,description);
      if(text(tool,"status"))card.append(el("span","app-status",text(tool,"status")));
      grid.append(card);
    });
  });
  document.getElementById("noTools").hidden=count!==0;
  document.getElementById("toolResults").textContent=lang==="en"
    ? `${count} ${count===1?"tool found":"tools found"}`
    : `${count} ${count===1?"herramienta encontrada":"herramientas encontradas"}`;
}
