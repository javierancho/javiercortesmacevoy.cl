// Seguimiento compartido del sitio: Google Analytics 4, Microsoft Clarity y Cloudflare Web Analytics.
(function () {
  "use strict";

  // Evita registrar otra vista si el archivo se carga más de una vez.
  if (window.__JCMTrackingInitialized) return;
  window.__JCMTrackingInitialized = true;

  const GA_ID = "G-1M1TVZT13N";
  const CLARITY_ID = "y1c670qxg2";
  const CF_TOKEN = "c528a47d2da14aa78dcfe15bd8bbf6e5";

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

  // Instalación manual de Cloudflare: el dominio usa DNS only.
  const beacon = document.createElement("script");
  beacon.type = "module";
  beacon.async = true;
  beacon.src = "https://static.cloudflareinsights.com/beacon.min.js";
  beacon.setAttribute("data-cf-beacon", JSON.stringify({ token: CF_TOKEN }));
  document.head.appendChild(beacon);
})();
