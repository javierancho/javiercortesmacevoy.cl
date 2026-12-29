"use strict";

/* Radio Global: búsqueda, estado y reproducción. */
let currentStations = [];
let searchGeneration = 0;
let searchPending = false;

document.addEventListener("DOMContentLoaded", initApp);

function initApp() {
    RadioUI.init();
    RadioUI.restoreSettings();
    RadioPlayer.init(document.getElementById("radioAudio"), playerStateChanged);
    RadioUI.renderFavorites();
    RadioUI.renderHistory();
    bindEvents();
    loadCountries();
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
                option.textContent = country.name;
                existing.add(option.value);
                select.appendChild(option);
            }
        });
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

function bindEvents() {
    const ui = RadioUI.getElements();
    ui.searchBtn.addEventListener("click", searchStations);
    ui.chileBtn.addEventListener("click", loadChileStations);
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
        const percentage = (level * 100).toLocaleString("es-CL", { maximumFractionDigits: 3 });
        volumeRange.setAttribute("aria-valuetext", level === 0 ? "Silencio" : percentage + " %");
    });
    for (const container of [ui.resultsList, ui.favoritesList, ui.historyList]) {
        container.addEventListener("click", stationAction);
    }
}

async function loadResults(loader) {
    const id = ++searchGeneration;
    searchPending = true;
    RadioUI.setStatus("Consultando el directorio de radios…");
    const quality = RadioUI.getElements().qualitySelect.value;
    try {
        const stations = await loader(quality);
        if (id !== searchGeneration) return;
        searchPending = false;
        currentStations = RadioAPI.cleanStations(stations, quality);
        // Si una emisora ya estaba guardada, usar su información actualizada.
        RadioStorage.updateStations(stations.map(s => s.stationuuid), stations);
        renderLists(false);
    } catch (error) {
        if (id !== searchGeneration) return;
        searchPending = false;
        RadioUI.setStatus("No se pudo consultar Radio Browser. Intenta de nuevo; tus resultados anteriores se conservan.");
    }
}

const loadChileStations = () => loadResults(quality => RadioAPI.getChileStations(quality));

function searchStations() {
    const ui = RadioUI.getElements();
    const name = ui.searchInput.value.trim();
    const tag = ui.tagSelect.value;
    const country = ui.countrySelect.value;
    if (name) return loadResults(q => RadioAPI.searchByName(name, q));
    if (tag) return loadResults(q => RadioAPI.searchByTag(tag, q));
    if (country) return loadResults(q => RadioAPI.searchByCountry(country, q));
    RadioUI.setStatus("Selecciona un país, una categoría o escribe el nombre de una emisora.");
}

function renderLists(preserveStatus = true) {
    const status = RadioUI.getElements().resultsStatus.textContent;
    RadioUI.renderStations(currentStations);
    if (preserveStatus && (searchPending || !currentStations.length || status.startsWith("No se pudo consultar"))) {
        RadioUI.setStatus(status);
    }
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
        button.disabled = true;
        button.textContent = "Actualizando…";
        refreshFailedStation(station).finally(() => {
            if (button.isConnected) {
                button.disabled = false;
                button.textContent = "Actualizar estado";
            }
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
