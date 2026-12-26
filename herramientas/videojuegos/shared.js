"use strict";
const SiteLang = (() => {
  let language = "es";
  try { language = localStorage.getItem("siteLanguage") === "en" ? "en" : "es"; } catch (_) {}
  const callbacks = [];
  let dictionary = {};
  function t(key) { return dictionary[language]?.[key] ?? dictionary.es?.[key] ?? key; }
  function apply(next) {
    language = next === "en" ? "en" : "es";
    document.documentElement.lang = language;
    try { localStorage.setItem("siteLanguage", language); } catch (_) {}
    document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent=t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label",t(el.dataset.i18nAria)); });
    document.querySelectorAll("[data-lang]").forEach(el => { el.setAttribute("aria-pressed",String(el.dataset.lang===language)); });
    callbacks.forEach(fn=>fn(language));
  }
  function init(strings, onChange) {
    dictionary = strings;
    if (onChange) callbacks.push(onChange);
    document.querySelectorAll("[data-lang]").forEach(el=>el.addEventListener("click",()=>apply(el.dataset.lang)));
    apply(language);
  }
  return {init,t,get current(){return language;}};
})();
