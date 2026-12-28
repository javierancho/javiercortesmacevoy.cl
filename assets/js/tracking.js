// Seguimiento compartido del sitio: Google Analytics 4 y Microsoft Clarity.
(function () {
  "use strict";

  // Evita registrar otra vista si el archivo se carga más de una vez.
  if (window.__JCMTrackingInitialized) return;
  window.__JCMTrackingInitialized = true;

  const GA_ID = "G-1M1TVZT13N";
  const CLARITY_ID = "y1c670qxg2";

  function loadAsync(src) {
    const script = document.createElement("script");
    script.async = true;
    script.src = src;
    document.head.appendChild(script);
  }

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", GA_ID, { send_page_view: true });
  loadAsync("https://www.googletagmanager.com/gtag/js?id=" + GA_ID);

  window.clarity = window.clarity || function () {
    (window.clarity.q = window.clarity.q || []).push(arguments);
  };
  loadAsync("https://www.clarity.ms/tag/" + CLARITY_ID);
})();
