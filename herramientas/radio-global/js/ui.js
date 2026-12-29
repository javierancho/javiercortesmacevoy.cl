"use strict";

/*
==========================================================
 Radio Global
 Interfaz de usuario
==========================================================
*/

const RadioUI = (() => {

    const elements = {};

    function init() {
        elements.searchInput = document.getElementById("searchInput");
        elements.countrySelect = document.getElementById("countrySelect");
        elements.tagSelect = document.getElementById("tagSelect");
        elements.qualitySelect = document.getElementById("qualitySelect");

        elements.searchBtn = document.getElementById("searchBtn");
        elements.chileBtn = document.getElementById("chileBtn");
        elements.emergencyBtn = document.getElementById("emergencyBtn");
        elements.lowPowerBtn = document.getElementById("lowPowerBtn");

        elements.resultsList = document.getElementById("resultsList");
        elements.loadMoreBtn = document.getElementById("loadMoreBtn");
        elements.resultsStatus = document.getElementById("resultsStatus");

        elements.favoritesList = document.getElementById("favoritesList");
        elements.historyList = document.getElementById("historyList");

        elements.playerStateLabel = document.getElementById("playerStateLabel");
        elements.nowPlaying = document.getElementById("nowPlaying");
        elements.stationMeta = document.getElementById("stationMeta");
        elements.dataEstimate = document.getElementById("dataEstimate");
    }

    function setStatus(message) {
        elements.resultsStatus.textContent = message;
    }

    function getQualityLabel(station) {
        const bitrate = Number(station.bitrate || 0);

        if (!bitrate) return "Calidad no informada";
        if (bitrate <= 32) return "Ultra bajo";
        if (bitrate <= 64) return "Bajo";
        if (bitrate <= 128) return "Medio";
        return "Alto";
    }

    function getDataText(station) {
        const bitrate = Number(station.bitrate || 0);
        const usage = estimateDataUsage(bitrate);

        if (!usage) return "Consumo no disponible";

        return `${bitrate} kbps · aprox. ${usage} MB/h`;
    }

    function stationMetaText(station) {
        const parts = [];

        if (station.country) parts.push(station.country);
        if (station.language) parts.push(station.language);
        if (station.codec) parts.push(station.codec);
        if (station.bitrate) parts.push(`${station.bitrate} kbps`);

        return parts.join(" · ") || "Información no disponible";
    }

    function playbackAvailability(station) {
        const playback = RadioPlayer.getStatus();
        if (playback.station?.stationuuid === station.stationuuid &&
            ["loading", "playing", "buffering"].includes(playback.state)) {
            return { state: playback.state, reason: playback.reason };
        }
        return RadioAPI.availability(station);
    }

    function stationStatus(station) {
        const status = playbackAvailability(station);
        const line = document.createElement("p");
        line.className = "station-status status-" + status.state;
        const labels = {
            available: "Disponible", unknown: "Sin verificar", unavailable: "No disponible",
            loading: "Conectando", playing: "Reproduciendo", buffering: "Esperando señal"
        };
        let text = labels[status.state] + (status.reason ? " · " + status.reason : "");
        if (Number.isFinite(status.time)) {
            text += " · " + new Date(status.time).toLocaleString("es-CL", {
                day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"
            });
        }
        line.textContent = text;
        return line;
    }

    function createPlayActions(station, actions) {
        const status = playbackAvailability(station);
        const labels = {
            available: "Escuchar", unknown: "Verificar", unavailable: "No disponible",
            loading: "Conectando…", playing: "Reproduciendo", buffering: "Esperando señal…"
        };
        const button = document.createElement("button");
        button.type = "button";
        button.className = "play-station status-" + status.state;
        button.textContent = labels[status.state];
        button.dataset.action = "play";
        button.dataset.stationId = station.stationuuid;
        button.disabled = ["unavailable", "loading", "playing", "buffering"].includes(status.state);
        actions.appendChild(button);
        if (status.state === "unavailable") {
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "ghost";
            const canPlay = Boolean(RadioAPI.streamUrl(station));
            retry.dataset.action = canPlay ? "retry" : "check";
            retry.dataset.stationId = station.stationuuid;
            retry.textContent = canPlay ? "Reintentar" : "Actualizar estado";
            actions.appendChild(retry);
        }
    }

    function createStationCard(station) {
        const card = document.createElement("article");
        card.className = "station-card";

        const title = document.createElement("h3");
        title.textContent = station.name || "Emisora sin nombre";

        const meta = document.createElement("p");
        meta.className = "station-meta";
        meta.textContent = stationMetaText(station);

        const usage = document.createElement("p");
        usage.className = "station-meta";
        usage.textContent = `${getQualityLabel(station)} · ${getDataText(station)}`;

        const actions = document.createElement("div");
        actions.className = "station-actions";

        createPlayActions(station, actions);

        const favBtn = document.createElement("button");
        favBtn.type = "button";
        favBtn.className = "ghost";
        favBtn.textContent = RadioStorage.isFavorite(station.stationuuid)
            ? "Quitar favorito"
            : "Favorito";
        favBtn.dataset.action = "favorite";
        favBtn.dataset.stationId = station.stationuuid;

        actions.appendChild(favBtn);

        card.appendChild(title);
        card.appendChild(meta);
        card.appendChild(usage);
        card.appendChild(stationStatus(station));
        card.appendChild(actions);

        return card;
    }

    function updateLoadMore(hasMore, loading = false) {
        elements.loadMoreBtn.hidden = !hasMore;
        elements.loadMoreBtn.disabled = loading;
        elements.loadMoreBtn.textContent = loading ? "Cargando…" : `Mostrar ${CONFIG.PAGE_SIZE} emisoras más`;
    }

    function renderStations(stations, hasMore = false) {
        elements.resultsList.innerHTML = "";

        if (!stations.length) {
            setStatus(hasMore ? "No hay emisoras visibles en este bloque. Puedes cargar más resultados." : "No se encontraron emisoras.");
            return;
        }

        const unavailable = stations.filter(s => playbackAvailability(s).state === "unavailable").length;
        setStatus(`${stations.length} emisoras mostradas · ${unavailable} no disponibles${hasMore ? " · Hay más resultados." : "."}`);

        stations.forEach(station => {
            elements.resultsList.appendChild(createStationCard(station));
        });
    }

    function renderCompactList(container, stations, emptyText) {
        container.innerHTML = "";

        if (!stations.length) {
            container.textContent = emptyText;
            return;
        }

        stations.forEach(station => {
            const item = document.createElement("div");
            item.className = "compact-item";

            const title = document.createElement("h3");
            title.textContent = station.name || "Emisora sin nombre";

            const meta = document.createElement("p");
            meta.className = "station-meta";
            meta.textContent = stationMetaText(station);

            const actions = document.createElement("div");
            actions.className = "station-actions";
            createPlayActions(station, actions);

            item.appendChild(title);
            item.appendChild(meta);
            item.appendChild(stationStatus(station));
            item.appendChild(actions);

            container.appendChild(item);
        });
    }

    function renderFavorites() {
        renderCompactList(
            elements.favoritesList,
            RadioStorage.getFavorites(),
            "No hay favoritos guardados."
        );
    }

    function renderHistory() {
        renderCompactList(
            elements.historyList,
            RadioStorage.getHistory(),
            "No hay historial todavía."
        );
    }

    function updatePlayer(station, playback = { state: "idle" }) {
        const labels = {
            idle: "Reproductor", loading: "Conectando", playing: "Reproduciendo",
            paused: "En pausa", buffering: "Esperando señal", unavailable: "No disponible"
        };
        elements.playerStateLabel.textContent = labels[playback.state] || "Reproductor";
        if (!station) {
            elements.nowPlaying.textContent = "Ninguna emisora seleccionada";
            elements.stationMeta.textContent = "Selecciona una radio para iniciar la reproducción.";
            elements.dataEstimate.textContent = "Consumo estimado: no disponible.";
            return;
        }
        elements.nowPlaying.textContent = station.name || "Emisora sin nombre";
        elements.stationMeta.textContent = [stationMetaText(station), playback.reason].filter(Boolean).join(" · ");
        elements.dataEstimate.textContent = `Consumo estimado: ${getDataText(station)}`;
    }

    function toggleLowPower() {
        document.body.classList.toggle("low-power");

        const settings = RadioStorage.getSettings();
        settings.lowPower = document.body.classList.contains("low-power");
        RadioStorage.saveSettings(settings);
    }

    function restoreSettings() {
        const settings = RadioStorage.getSettings();

        if (settings.lowPower) {
            document.body.classList.add("low-power");
        }
    }

    function getElements() {
        return elements;
    }

    return {
        init,
        setStatus,
        renderStations,
        updateLoadMore,
        renderFavorites,
        renderHistory,
        updatePlayer,
        toggleLowPower,
        restoreSettings,
        getElements
    };

})();
