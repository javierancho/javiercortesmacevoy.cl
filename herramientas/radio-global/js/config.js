"use strict";

/*
==========================================================
 Radio Global
 Configuración general
==========================================================
*/

const CONFIG = {

    // Nombre de la aplicación
    APP_NAME: "Radio Global",

    // Versión
    VERSION: "0.2.0",

    // API Radio Browser
    API_BASE: "https://de1.api.radio-browser.info/json",

    // Directorio de servidores oficiales para recuperación cuando falla el principal
    API_SERVERS: "https://all.api.radio-browser.info/json/servers",

    // Tiempo máximo de espera para consultas (ms)
    REQUEST_TIMEOUT: 7000,

    PLAYBACK_TIMEOUT: 12000,
    CHECK_MAX_AGE: 24 * 60 * 60 * 1000,
    LOCAL_STATUS_TTL: 15 * 60 * 1000,

    // Cantidad de emisoras por página; sin límite total.
    PAGE_SIZE: 50,

    // Categoría reservada para emisoras cuya lista de etiquetas está vacía.
    GENERIC_TAG: "__radio_global_sin_etiqueta__",
    GENRE_INDEX_CACHE_TTL: 15 * 60 * 1000,

    // País inicial
    DEFAULT_COUNTRY: "CL",

    // Idioma inicial
    DEFAULT_LANGUAGE: "",

    // Calidad inicial
    DEFAULT_QUALITY: "",

    // Volumen inicial
    DEFAULT_VOLUME: 0.80,

    // Historial máximo
    MAX_HISTORY: 20,

    // Favoritos máximos
    MAX_FAVORITES: 100,

    // Países destacados
    FEATURED_COUNTRIES: [
        "CL",
        "AR",
        "PE",
        "BR",
        "UY",
        "US",
        "MX",
        "ES",
        "GB",
        "FR",
        "DE",
        "IT",
        "JP",
        "AU"
    ],

    // Categorías visibles
    CATEGORIES: [

        "news",
        "classical",
        "rock",
        "pop",
        "jazz",
        "blues",
        "country",
        "electronic",
        "ambient",
        "lofi",
        "children",
        "sports",
        "talk",
        "culture",
        "public",
        "emergency",
        "hamradio",
        "latin",
        "instrumental",
        "relax"

    ],

    // Clasificación por bitrate
    QUALITY: {

        ultra: {
            name: "Ultra bajo",
            maxBitrate: 32
        },

        low: {
            name: "Bajo",
            maxBitrate: 64
        },

        medium: {
            name: "Medio",
            maxBitrate: 128
        },

        high: {
            name: "Alto",
            minBitrate: 129
        }

    },

    // LocalStorage
    STORAGE: {

        FAVORITES: "rg_favorites",

        HISTORY: "rg_history",

        SETTINGS: "rg_settings",

        LAST_STATION: "rg_last_station",

        AVAILABILITY: "rg_availability_v1"

    }

};

/*
==========================================================
 Utilidades
==========================================================
*/

/**
 * Calcula consumo aproximado de datos.
 * Fórmula:
 * MB/h = bitrate × 0.45
 */
function estimateDataUsage(bitrate) {

    if (!bitrate || bitrate <= 0) {
        return null;
    }

    return Math.round(bitrate * 0.45);

}
