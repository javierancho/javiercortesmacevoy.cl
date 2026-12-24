"use strict";
const translations = {
  es: {
    skip:"Ir al contenido",nav_label:"Navegación principal",language:"Idioma",
    nav_tools:"Herramientas",nav_about:"Sobre mí",nav_projects:"Proyectos",nav_contact:"Contacto",
    hero_eyebrow:"Página personal",hero_title:"Hola, soy Javier.",
    hero_subtitle:"Comparto herramientas, proyectos y tecnología aplicada para resolver problemas cotidianos.",
    hero_summary:"Químico Farmacéutico, Ingeniero Civil Industrial y radioaficionado CA3SWT. Papá de Catalina y Cristóbal.",
    hero_tools:"Explorar herramientas",hero_projects:"Ver proyectos ↗",
    tools_heading:"Herramientas",tools_subheading:"Calculadoras y utilidades agrupadas por área.",
    category_filter:"Filtrar por categoría",search_label:"Buscar herramienta",no_tools:"No se encontraron herramientas. Prueba con otro término.",
    about_title:"Sobre mí",about_p1:"Combino mi experiencia profesional en compras y abastecimiento con la curiosidad por los datos, la tecnología y el aprendizaje continuo. Este sitio reúne proyectos que desarrollo por interés personal.",
    contact_title:"Contacto",contact_text:"Encuentra mi perfil profesional en LinkedIn.",
    footer_text:"© 2026 Javier Cortés Mac Evoy"
  },
  en: {
    skip:"Skip to content",nav_label:"Main navigation",language:"Language",
    nav_tools:"Tools",nav_about:"About me",nav_projects:"Projects",nav_contact:"Contact",
    hero_eyebrow:"Personal website",hero_title:"Hi, I’m Javier.",
    hero_subtitle:"I share tools, projects and applied technology to solve everyday problems.",
    hero_summary:"Pharmacist, Industrial Civil Engineer and amateur radio operator CA3SWT. Father of Catalina and Cristóbal.",
    hero_tools:"Explore tools",hero_projects:"View projects ↗",
    tools_heading:"Tools",tools_subheading:"Calculators and utilities organised by area.",
    category_filter:"Filter by category",search_label:"Search tools",no_tools:"No tools found. Try a different search.",
    about_title:"About me",about_p1:"I combine my professional experience in procurement and supply chain with curiosity about data, technology and continuous learning. This website brings together my personal projects.",
    contact_title:"Contact",contact_text:"Find my professional profile on LinkedIn.",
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
