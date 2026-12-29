"use strict";
const translations = {
  es: {
    skip:"Ir al contenido",nav_label:"Navegación principal",language:"Idioma",
    nav_tools:"Herramientas",nav_about:"Sobre mí",nav_contact:"Contacto",
    hero_title:"Hola, soy Javier.",
    hero_summary:"Químico Farmacéutico, Ingeniero Civil Industrial, radioaficionado CA3SWT y papá de Catalina y Cristóbal.",
    hero_project:"Esta página nació como un proyecto personal, impulsado por la curiosidad de descubrir qué era capaz de construir con el apoyo de la inteligencia artificial. Lo que comenzó como una exploración se ha convertido en un camino de aprendizaje en el que cada pregunta, cada desafío y cada idea han sido una oportunidad para descubrir algo nuevo.",
    hero_tools:"Las herramientas que encontrarás aquí surgen de mis intereses tanto profesionales como personales y, a través de pruebas, errores y avances, he ido aprendiendo, paso a paso, a transformar ideas en soluciones funcionales y a comprender las posibilidades que ofrece la inteligencia artificial en distintos ámbitos.",
    hero_hosting:"Incluso la construcción de este sitio forma parte de ese recorrido, ya que está publicado a través de GitHub Pages, sin necesidad de contratar un servicio de hosting dedicado ni administrar un servidor propio.",
    hero_contact_intro:"Si alguna de estas herramientas despierta tu interés o tienes alguna idea que te gustaría desarrollar en conjunto, puedes contactarme a través de mi",
    hero_linkedin:"perfil de LinkedIn",
    hero_greeting:"Saludos desde Chile 🇨🇱",
    tools_heading:"Herramientas",tools_subheading:"Calculadoras, utilidades y juegos agrupados por área.",
    category_filter:"Filtrar por categoría",search_label:"Buscar herramienta",no_tools:"No se encontraron herramientas. Prueba con otro término.",
    footer_text:"© 2026 Javier Cortés Mac Evoy"
  },
  en: {
    skip:"Skip to content",nav_label:"Main navigation",language:"Language",
    nav_tools:"Tools",nav_about:"About me",nav_contact:"Contact",
    hero_title:"Hi, I’m Javier.",
    hero_summary:"Pharmacist, Industrial Civil Engineer, amateur radio operator CA3SWT and father of Catalina and Cristóbal.",
    hero_project:"This website began as a personal project, driven by curiosity about what I could build with the help of artificial intelligence. What started as an exploration has become a learning journey in which every question, every challenge and every idea has been an opportunity to discover something new.",
    hero_tools:"The tools you will find here stem from both my professional and personal interests and, through trial, error and progress, I have been learning step by step how to turn ideas into working solutions and understand the possibilities that artificial intelligence offers in different fields.",
    hero_hosting:"Even building this website has been part of that journey, as it is published through GitHub Pages without the need to pay for dedicated web hosting or manage my own server.",
    hero_contact_intro:"If any of these tools sparks your interest or you have an idea you would like to develop together, you can contact me through my",
    hero_linkedin:"LinkedIn profile",
    hero_greeting:"Greetings from Chile 🇨🇱",
    tools_heading:"Tools",tools_subheading:"Calculators, utilities and games organised by area.",
    category_filter:"Filter by category",search_label:"Search tools",no_tools:"No tools found. Try a different search.",
    footer_text:"© 2026 Javier Cortés Mac Evoy"
  }
};
let language = "es";
let activeCategory = "all";
function updateCatalogue() {
  renderFilters(language, activeCategory);
  renderTools(language, document.getElementById("toolSearch").value, activeCategory);
}
function setLanguage(value) {
  language = value === "en" ? "en" : "es";
  const strings = translations[language];
  document.documentElement.lang = language;
  try { localStorage.setItem("siteLanguage", language); } catch (_) {}
  document.querySelectorAll("[data-i18n]").forEach(e => {
    if (strings[e.dataset.i18n]) e.textContent = strings[e.dataset.i18n];
  });
  document.querySelectorAll("[data-i18n-aria]").forEach(e => {
    if (strings[e.dataset.i18nAria]) e.setAttribute("aria-label", strings[e.dataset.i18nAria]);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach(e => {
    if (strings[e.dataset.i18nPlaceholder]) e.placeholder = strings[e.dataset.i18nPlaceholder];
  });
  document.getElementById("langEs").setAttribute("aria-pressed", String(language === "es"));
  document.getElementById("langEn").setAttribute("aria-pressed", String(language === "en"));
  updateCatalogue();
}
document.getElementById("langEs").addEventListener("click", () => setLanguage("es"));
document.getElementById("langEn").addEventListener("click", () => setLanguage("en"));
document.getElementById("toolSearch").addEventListener("input", updateCatalogue);
document.getElementById("toolFilters").addEventListener("click", e => {
  const button = e.target.closest("button[data-category]");
  if (!button) return;
  activeCategory = button.dataset.category;
  updateCatalogue();
});
let initialLanguage = "es";
try { initialLanguage = localStorage.getItem("siteLanguage") || "es"; } catch (_) {}
setLanguage(initialLanguage);
