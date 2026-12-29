"use strict";

/* La preferencia siteLanguage es la misma que utiliza la portada de JCM. */
const RadioI18n = (() => {
    const KEY = "siteLanguage";
    let language = "es";
    try { if (localStorage.getItem(KEY) === "en") language = "en"; } catch {}

    // Las frases en español también son los mensajes canónicos de la lógica
    // de disponibilidad; así los diagnósticos ya guardados siguen siendo válidos.
    const english = {
        "Idioma": "Language",
        "Inicio": "Home",
        "Herramientas": "Tools",
        "Herramienta web": "Web tool",
        "Directorio liviano de emisoras de radio por Internet. Permite buscar, escuchar y guardar radios favoritas sin cuentas, sin backend y sin publicidad propia.": "Lightweight Internet radio directory. Search, listen to and save your favorite stations without accounts, a backend or ads of our own.",
        "Buscar emisora": "Search stations",
        "Ej: Cooperativa, BBC, jazz, noticias": "E.g. Cooperativa, BBC, jazz, news",
        "País": "Country",
        "Todos los países": "All countries",
        "Género / categoría": "Genre / category",
        "Buscar género...": "Search genres...",
        "Buscar en los géneros disponibles": "Search available genres",
        "Todos": "All",
        "Genérico": "Generic",
        "Reintentar géneros": "Retry genres",
        "Consumo de datos": "Data usage",
        "Cualquier calidad": "Any quality",
        "Ultra bajo, hasta 32 kbps": "Ultra low, up to 32 kbps",
        "Bajo, hasta 64 kbps": "Low, up to 64 kbps",
        "Medio, hasta 128 kbps": "Medium, up to 128 kbps",
        "Alto, sobre 128 kbps": "High, above 128 kbps",
        "Buscar radios": "Search stations",
        "Radios de Chile": "Chilean stations",
        "Emergencia": "Emergency",
        "Ultra bajo consumo": "Ultra-low power mode",
        "Reproductor": "Player",
        "Ninguna emisora seleccionada": "No station selected",
        "Selecciona una radio para iniciar la reproducción.": "Select a station to start playback.",
        "Reproducir": "Play",
        "Pausa": "Pause",
        "Detener": "Stop",
        "Volumen": "Volume",
        "Silencio": "Muted",
        "Consumo estimado: no disponible.": "Estimated data usage: unavailable.",
        "Consumo estimado:": "Estimated data usage:",
        "Resultados": "Results",
        "Busca una emisora o carga radios de Chile.": "Search for a station or load Chilean stations.",
        "Favoritos": "Favorites",
        "Historial": "History",
        "Uso de fuentes": "Use of sources",
        "Radio Global no aloja ni retransmite audio. El reproductor utiliza streams públicos servidos directamente por cada emisora. Los derechos sobre la programación pertenecen a sus respectivos titulares.": "Radio Global does not host or retransmit audio. The player uses public streams served directly by each station. Programming rights belong to their respective holders.",
        "Radio Global: reproductor liviano de emisoras de radio por Internet, con búsqueda por país, género, favoritos, historial y modo ultra bajo consumo.": "Radio Global: lightweight Internet radio player with country and genre search, favorites, history and ultra-low power mode.",
        "Cargando géneros disponibles…": "Loading available genres…",
        "No se pudieron cargar los géneros. Puedes buscar todas las emisoras.": "Could not load genres. You can still search all stations.",
        "Calidad no informada": "Quality not reported",
        "Ultra bajo": "Ultra low",
        "Bajo": "Low",
        "Medio": "Medium",
        "Alto": "High",
        "Consumo no disponible": "Data usage unavailable",
        "aprox.": "approx.",
        "Género: Genérico": "Genre: Generic",
        "Información no disponible": "Information unavailable",
        "Disponible": "Available",
        "Sin verificar": "Unverified",
        "No disponible": "Unavailable",
        "Conectando": "Connecting",
        "Reproduciendo": "Playing",
        "Esperando señal": "Waiting for signal",
        "Escuchar": "Listen",
        "Verificar": "Check",
        "Conectando…": "Connecting…",
        "Esperando señal…": "Waiting for signal…",
        "Reintentar": "Retry",
        "Actualizar estado": "Refresh status",
        "Actualizando…": "Refreshing…",
        "Emisora sin nombre": "Unnamed station",
        "Quitar favorito": "Remove favorite",
        "Favorito": "Favorite",
        "Cargando…": "Loading…",
        "No hay emisoras visibles en este bloque. Puedes cargar más resultados.": "No stations in this batch. You can load more results.",
        "No se encontraron emisoras.": "No stations found.",
        "No hay favoritos guardados.": "No favorites saved.",
        "No hay historial todavía.": "No listening history yet.",
        "En pausa": "Paused",
        "Cargando más emisoras…": "Loading more stations…",
        "Consultando el directorio de radios…": "Searching the radio directory…",
        "No se pudo cargar la página siguiente. Las emisoras anteriores se conservan; puedes reintentar.": "Could not load the next page. Previous stations are preserved; you can retry.",
        "No se pudo consultar Radio Browser. Intenta de nuevo.": "Could not reach Radio Browser. Try again.",
        "Reproducción confirmada desde este dispositivo": "Playback confirmed on this device",
        "Sin enlace de audio válido": "No valid audio link",
        "No encontrada en el catálogo; enlace guardado sin verificar": "Not found in the directory; saved link unverified",
        "Sin conexión según Radio Browser": "Offline according to Radio Browser",
        "Verificada por Radio Browser": "Verified by Radio Browser",
        "Disponibilidad sin confirmar recientemente": "Availability not confirmed recently",
        "Error de red o servidor de audio": "Network or audio server error",
        "El navegador no puede decodificar la transmisión": "The browser cannot decode the stream",
        "Formato, enlace o transmisión incompatible": "Incompatible format, link or stream",
        "No se pudo establecer la conexión de audio": "Could not establish an audio connection",
        "Esperando señal de audio": "Waiting for audio signal",
        "La señal dejó de responder": "The stream stopped responding",
        "Conectando a la emisora…": "Connecting to the station…",
        "La emisora no respondió en 12 segundos": "The station did not respond within 12 seconds",
        "La reproducción requiere otra pulsación": "Playback requires another tap",
        "Formato o enlace incompatible con el navegador": "Format or link incompatible with the browser",
        "Noticias": "News", "Música clásica": "Classical music", "Rock": "Rock", "Pop": "Pop",
        "Jazz": "Jazz", "Blues": "Blues", "Country": "Country", "Electrónica": "Electronic",
        "Ambient": "Ambient", "Lo-fi": "Lo-fi", "Infantil": "Children", "Deportes": "Sports",
        "Conversación": "Talk", "Cultura": "Culture", "Radio pública": "Public radio",
        "Emergencias": "Emergencies", "Radioafición": "Amateur radio", "Música latina": "Latin music",
        "Instrumental": "Instrumental", "Relajación": "Relaxation"
    };

    function t(message, lang = language) {
        if (lang !== "en" || !message) return message;
        if (Object.hasOwn(english, message)) return english[message];
        const summary = /^(\d+) emisoras mostradas · (\d+) no disponibles( · Hay más resultados)?\.$/.exec(message);
        if (summary) return `${summary[1]} stations shown · ${summary[2]} unavailable${summary[3] ? " · More results available" : ""}.`;
        const more = /^Mostrar (\d+) emisoras más$/.exec(message);
        if (more) return `Show ${more[1]} more stations`;
        const suffix = " en este dispositivo";
        if (message.endsWith(suffix)) {
            return t(message.slice(0, -suffix.length), lang) + " on this device";
        }
        return message;
    }

    function setLanguage(next) {
        if (next !== "es" && next !== "en") return;
        language = next;
        try { localStorage.setItem(KEY, language); } catch {}
    }

    function applyStatic() {
        document.documentElement.lang = language;
        for (const element of document.querySelectorAll("[data-i18n]")) {
            element.textContent = t(element.dataset.i18n);
        }
        for (const [data, attribute] of [
            ["i18nAria", "aria-label"], ["i18nPlaceholder", "placeholder"], ["i18nContent", "content"]
        ]) {
            const selector = "[data-" + data.replace(/[A-Z]/g, letter => "-" + letter.toLowerCase()) + "]";
            for (const element of document.querySelectorAll(selector)) {
                element.setAttribute(attribute, t(element.dataset[data]));
            }
        }
        document.getElementById("langEs").setAttribute("aria-pressed", String(language === "es"));
        document.getElementById("langEn").setAttribute("aria-pressed", String(language === "en"));
    }

    // Los códigos de país siguen siendo los del directorio; solo cambia su presentación.
    const regionNames = {};
    function countryName(code, fallback) {
        if (!code) return fallback;
        try {
            regionNames[language] ||= new Intl.DisplayNames([language], { type: "region", fallback: "none" });
            return regionNames[language].of(code) || fallback;
        } catch { return fallback; }
    }

    return { t, setLanguage, applyStatic, countryName, language: () => language,
        locale: () => language === "en" ? "en-US" : "es-CL" };
})();
