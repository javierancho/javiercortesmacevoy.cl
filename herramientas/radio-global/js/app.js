"use strict";

/* Radio Global: búsqueda, estado y reproducción. */
let currentStations = [];
let searchGeneration = 0;
let searchPending = false;
let activeSearch = null;
let genreGeneration = 0;

document.addEventListener("DOMContentLoaded", initApp);

function initApp() {
    RadioUI.init();
    RadioUI.restoreSettings();
    RadioPlayer.init(document.getElementById("radioAudio"), playerStateChanged);
    refreshLanguage();
    bindEvents();
    loadCountries();
    refreshGenres();
    refreshSavedStations();
}

async function loadCountries() {
    const select = document.getElementById("countrySelect");
    try {
        const countries = await RadioAPI.getCountries();
        const existing = new Set(Array.from(select.options, option => option.value));
        countries.sort((a, b) => a.name.localeCompare(b.name)).forEach(country => {
            if (country.iso_3166_1 && !existing.has(country.iso_3166_1)) {
                const option = document.createElement("option");
                option.value = country.iso_3166_1;
                option.dataset.sourceName = country.name;
                option.textContent = RadioI18n.countryName(option.value, country.name);
                existing.add(option.value);
                select.appendChild(option);
            }
        });
        RadioUI.localizeCountries();
    } catch (error) {
        console.warn("No fue posible cargar países:", error);
    }
}

async function refreshSavedStations() {
    const ids = [...RadioStorage.getFavorites(), ...RadioStorage.getHistory()]
        .map(s => s.stationuuid).filter(Boolean);
    if (!ids.length) return;
    try {
        const stations = await RadioAPI.getStationsByIds(ids);
        RadioStorage.updateStations(ids, stations);
        RadioUI.renderFavorites();
        RadioUI.renderHistory();
    } catch (error) {
        // No borrar ni deshabilitar favoritos por un fallo del directorio.
        console.warn("No fue posible actualizar las emisoras guardadas:", error);
    }
}

async function refreshGenres() {
    const ui = RadioUI.getElements();
    const id = ++genreGeneration;
    const country = ui.countrySelect.value;
    const selected = ui.tagSelect.value;
    const searchAtStart = searchGeneration;
    RadioUI.setGenreLoading();
    try {
        const data = await RadioAPI.getGenreOptions(country);
        if (id !== genreGeneration || ui.countrySelect.value !== country) return;
        // Si el usuario buscó mientras cargaba el selector, no aplicar a sus
        // resultados un género que todavía no había seleccionado.
        RadioUI.renderGenres(data, searchGeneration === searchAtStart ? selected : "");
    } catch {
        if (id === genreGeneration && ui.countrySelect.value === country) RadioUI.setGenreError();
    }
}

function bindEvents() {
    const ui = RadioUI.getElements();
    document.getElementById("langEs").addEventListener("click", () => changeLanguage("es"));
    document.getElementById("langEn").addEventListener("click", () => changeLanguage("en"));
    ui.searchBtn.addEventListener("click", searchStations);
    ui.chileBtn.addEventListener("click", loadChileStations);
    ui.loadMoreBtn.addEventListener("click", loadMoreStations);
    ui.countrySelect.addEventListener("change", refreshGenres);
    ui.genreRetryBtn.addEventListener("click", refreshGenres);
    ui.genreSearch.addEventListener("input", RadioUI.filterGenres);
    ui.searchInput.addEventListener("keydown", event => {
        if (event.key === "Enter") searchStations();
    });
    ui.lowPowerBtn.addEventListener("click", RadioUI.toggleLowPower);
    document.getElementById("playBtn").addEventListener("click", () => {
        const playback = RadioPlayer.getStatus();
        if (playback.state === "unavailable" && playback.station) {
            RadioPlayer.playStation(resolveStation(playback.station.stationuuid) || playback.station);
        } else {
            RadioPlayer.play();
        }
    });
    document.getElementById("pauseBtn").addEventListener("click", RadioPlayer.pause);
    document.getElementById("stopBtn").addEventListener("click", RadioPlayer.stop);
    const volumeRange = document.getElementById("volumeRange");
    volumeRange.addEventListener("input", e => {
        const level = RadioPlayer.volumeFromSlider(e.target.value);
        RadioPlayer.setVolume(level);
        updateVolumeLabel();
    });
    for (const container of [ui.resultsList, ui.favoritesList, ui.historyList]) {
        container.addEventListener("click", stationAction);
    }
}

function updateVolumeLabel() {
    const volumeRange = document.getElementById("volumeRange");
    const level = RadioPlayer.volumeFromSlider(volumeRange.value);
    const percentage = (level * 100).toLocaleString(RadioI18n.locale(), { maximumFractionDigits: 3 });
    volumeRange.setAttribute("aria-valuetext", level === 0 ? RadioI18n.t("Silencio") : percentage + " %");
}

function refreshLanguage() {
    RadioUI.refreshLanguage();
    const playback = RadioPlayer.getStatus();
    RadioUI.updatePlayer(playback.station, playback);
    updateVolumeLabel();
    renderLists();
}

function changeLanguage(language) {
    RadioI18n.setLanguage(language);
    refreshLanguage();
}

function readSearchCriteria() {
    const ui = RadioUI.getElements();
    return RadioAPI.normalizeCriteria({
        name: ui.searchInput.value,
        tag: ui.tagSelect.value,
        countrycode: ui.countrySelect.value,
        quality: ui.qualitySelect.value
    });
}

function searchStations() {
    const id = ++searchGeneration;
    activeSearch = { criteria: readSearchCriteria(), nextOffset: 0, hasMore: false };
    currentStations = [];
    RadioUI.renderStations(currentStations);
    return loadResults(id, false);
}

async function loadChileStations() {
    const select = RadioUI.getElements().countrySelect;
    if (select.value !== "CL") {
        select.value = "CL";
        await refreshGenres();
        if (select.value !== "CL") return;
    }
    return searchStations();
}

function loadMoreStations() {
    if (!activeSearch?.hasMore || searchPending) return;
    // Si se modificaron los controles desde la búsqueda original, iniciar una
    // consulta nueva en lugar de mezclar resultados de filtros diferentes.
    if (JSON.stringify(readSearchCriteria()) !== JSON.stringify(activeSearch.criteria)) {
        return searchStations();
    }
    return loadResults(searchGeneration, true);
}

async function loadResults(id, append) {
    const { criteria, nextOffset } = activeSearch;
    searchPending = true;
    RadioUI.setStatus(append ? "Cargando más emisoras…" : "Consultando el directorio de radios…");
    RadioUI.updateLoadMore(append, true);
    try {
        const page = await RadioAPI.searchPage(criteria, nextOffset);
        if (id !== searchGeneration) return;
        searchPending = false;
        activeSearch = { criteria, nextOffset: page.nextOffset, hasMore: page.hasMore };
        currentStations = RadioAPI.mergeStations(append ? currentStations : [], page.stations);
        // Si una emisora ya estaba guardada, usar su información actualizada.
        RadioStorage.updateStations(page.stations.map(s => s.stationuuid), page.stations);
        renderLists(false);
    } catch (error) {
        if (id !== searchGeneration) return;
        searchPending = false;
        RadioUI.setStatus(append
            ? "No se pudo cargar la página siguiente. Las emisoras anteriores se conservan; puedes reintentar."
            : "No se pudo consultar Radio Browser. Intenta de nuevo.");
        RadioUI.updateLoadMore(Boolean(activeSearch?.hasMore), false);
    }
}

function renderLists(preserveStatus = true) {
    const status = RadioUI.getStatusText();
    RadioUI.renderStations(currentStations, Boolean(activeSearch?.hasMore));
    if (preserveStatus && (searchPending || !currentStations.length || status.startsWith("No se pudo"))) {
        RadioUI.setStatus(status);
    }
    RadioUI.updateLoadMore(Boolean(activeSearch?.hasMore), searchPending);
    RadioUI.renderFavorites();
    RadioUI.renderHistory();
}

function resolveStation(stationId) {
    return currentStations.find(s => s.stationuuid === stationId) ||
        RadioStorage.getFavorites().find(s => s.stationuuid === stationId) ||
        RadioStorage.getHistory().find(s => s.stationuuid === stationId);
}

function stationAction(event) {
    const button = event.target.closest("button");
    if (!button || button.disabled || !button.dataset.stationId) return;
    const station = resolveStation(button.dataset.stationId);
    if (!station) return;
    if (button.dataset.action === "play" || button.dataset.action === "retry") {
        // El clic solicita realmente la reproducción: no abrir streams al buscar.
        RadioPlayer.playStation(station);
    } else if (button.dataset.action === "check") {
        RadioUI.setChecking(station.stationuuid, true);
        renderLists();
        refreshFailedStation(station).finally(() => {
            RadioUI.setChecking(station.stationuuid, false);
            renderLists();
        });
    } else if (button.dataset.action === "favorite") {
        RadioStorage.toggleFavorite(station);
        renderLists();
    }
}

function playerStateChanged(playback) {
    const station = playback.station;
    RadioUI.updatePlayer(station, playback);
    if (station && playback.state === "playing") {
        RadioStorage.setAvailability(station, "available", "Reproducción confirmada desde este dispositivo");
        RadioStorage.addToHistory(station);
        RadioStorage.saveLastStation(station);
    } else if (station && playback.state === "unavailable") {
        RadioStorage.setAvailability(station, "unavailable", playback.reason + " en este dispositivo");
        // Actualizar el enlace si el directorio contiene una versión nueva.
        // No reintentar audio de forma automática: iOS requiere interacción y consume datos.
        refreshFailedStation(station);
    }
    renderLists();
}

async function refreshFailedStation(station) {
    try {
        const results = await RadioAPI.getStationsByIds([station.stationuuid]);
        RadioStorage.updateStations([station.stationuuid], results);
        const latest = results.find(s => s.stationuuid === station.stationuuid);
        if (latest) {
            currentStations = currentStations.map(s => s.stationuuid === latest.stationuuid ? latest : s);
            renderLists();
        }
    } catch { /* conservar el diagnóstico local y permitir reintentar */ }
}
