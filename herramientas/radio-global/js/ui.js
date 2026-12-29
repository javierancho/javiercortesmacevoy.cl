"use strict";

/*
==========================================================
 Radio Global
 Interfaz de usuario
==========================================================
*/

const RadioUI = (() => {

    const elements = {};
    const t = RadioI18n.t;
    let statusText = "Busca una emisora o carga radios de Chile.";
    let genreMode = "initial";
    const pendingChecks = new Set();

    function init() {
        elements.searchInput = document.getElementById("searchInput");
        elements.countrySelect = document.getElementById("countrySelect");
        elements.tagSelect = document.getElementById("tagSelect");
        elements.genreSearch = document.getElementById("genreSearch");
        elements.genreStatus = document.getElementById("genreStatus");
        elements.genreRetryBtn = document.getElementById("genreRetryBtn");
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

    const GENRE_NAMES = {
        news: "Noticias", classical: "Música clásica", rock: "Rock", pop: "Pop",
        jazz: "Jazz", blues: "Blues", country: "Country", electronic: "Electrónica",
        ambient: "Ambient", lofi: "Lo-fi", children: "Infantil", sports: "Deportes",
        talk: "Conversación", culture: "Cultura", public: "Radio pública",
        emergency: "Emergencias", hamradio: "Radioafición", latin: "Música latina",
        instrumental: "Instrumental", relax: "Relajación"
    };

    function genreLabel(tag, language = RadioI18n.language()) {
        if (tag === CONFIG.GENERIC_TAG) return t("Genérico", language);
        if (Object.hasOwn(GENRE_NAMES, tag)) return t(GENRE_NAMES[tag], language);
        const known = Object.values(GENRE_NAMES).find(name => name.toLowerCase() === tag.toLowerCase());
        return known ? t(known, language) : tag.charAt(0).toLocaleUpperCase(language) + tag.slice(1);
    }

    function genreOption(value, label) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        return option;
    }

    let genreData = { tags: [], hasGeneric: false };
    let genreOptions = [];

    function normalizeGenreSearch(text) {
        return String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    }

    function populateGenres(selected = "") {
        const select = elements.tagSelect;
        const query = normalizeGenreSearch(elements.genreSearch.value).trim();
        select.innerHTML = "";
        select.appendChild(genreOption("", t("Todos")));
        const showGeneric = genreData.hasGeneric && (!query || selected === CONFIG.GENERIC_TAG ||
            ["Genérico", "Generic"].some(label => normalizeGenreSearch(label).includes(query)));
        if (showGeneric) select.appendChild(genreOption(CONFIG.GENERIC_TAG, t("Genérico")));
        for (const option of genreOptions) {
            if (!query || option.value === selected ||
                normalizeGenreSearch(option.label).includes(query) || normalizeGenreSearch(option.value).includes(query) ||
                ["es", "en"].some(lang => normalizeGenreSearch(genreLabel(option.value, lang)).includes(query))) {
                select.appendChild(genreOption(option.value, option.label));
            }
        }
        const valid = selected === CONFIG.GENERIC_TAG ? genreData.hasGeneric : genreData.tags.includes(selected);
        select.value = valid ? selected : "";
    }

    function filterGenres() {
        populateGenres(elements.tagSelect.value);
    }

    function renderGenres(data, selected = "") {
        genreMode = "ready";
        genreData = data;
        elements.genreSearch.value = "";
        const options = data.tags.filter(tag => tag && tag !== CONFIG.GENERIC_TAG)
            .map(tag => ({ value: tag, label: genreLabel(tag) }));
        const labels = new Map();
        for (const option of options) {
            const key = option.label.toLocaleLowerCase(RadioI18n.locale());
            labels.set(key, (labels.get(key) || 0) + 1);
        }
        const collator = new Intl.Collator(RadioI18n.locale(), { sensitivity: "base" });
        genreOptions = options.map(option => {
            const duplicate = labels.get(option.label.toLocaleLowerCase(RadioI18n.locale())) > 1 ||
                (data.hasGeneric && option.label.toLocaleLowerCase(RadioI18n.locale()) === t("Genérico").toLocaleLowerCase(RadioI18n.locale()));
            return { value: option.value, label: duplicate
                ? option.label + " (" + option.value + ")" : option.label };
        }).sort((a, b) => collator.compare(a.label, b.label) || collator.compare(a.value, b.value));
        elements.genreSearch.hidden = genreOptions.length <= 100;
        populateGenres(selected);
        elements.tagSelect.disabled = false;
        elements.genreStatus.hidden = true;
        elements.genreRetryBtn.hidden = true;
    }

    function setGenreLoading() {
        renderGenres({ tags: [], hasGeneric: false });
        genreMode = "loading";
        elements.tagSelect.disabled = true;
        elements.genreStatus.textContent = t("Cargando géneros disponibles…");
        elements.genreStatus.hidden = false;
    }

    function setGenreError() {
        renderGenres({ tags: [], hasGeneric: false });
        genreMode = "error";
        elements.genreStatus.textContent = t("No se pudieron cargar los géneros. Puedes buscar todas las emisoras.");
        elements.genreStatus.hidden = false;
        elements.genreRetryBtn.hidden = false;
    }

    function setStatus(message) {
        statusText = message;
        elements.resultsStatus.textContent = t(message);
    }

    function localizeCountries() {
        const select = elements.countrySelect;
        const selected = select.value;
        const countries = Array.from(select.options || []).filter(option => option.value);
        for (const option of countries) {
            option.dataset.sourceName ||= option.textContent;
            option.textContent = RadioI18n.countryName(option.value, option.dataset.sourceName);
        }
        const collator = new Intl.Collator(RadioI18n.locale(), { sensitivity: "base" });
        countries.sort((a, b) => collator.compare(a.textContent, b.textContent));
        for (const option of countries) select.appendChild(option);
        select.value = selected;
    }

    function refreshLanguage() {
        RadioI18n.applyStatic();
        localizeCountries();
        // Actualizar etiquetas, no los datos del filtro ni su consulta pendiente.
        if (genreMode === "ready") {
            const query = elements.genreSearch.value;
            const selected = elements.tagSelect.value;
            renderGenres(genreData, selected);
            elements.genreSearch.value = query;
            populateGenres(selected);
        } else if (genreMode === "loading") {
            elements.tagSelect.options[0].textContent = t("Todos");
            elements.genreStatus.textContent = t("Cargando géneros disponibles…");
        } else if (genreMode === "error") {
            elements.tagSelect.options[0].textContent = t("Todos");
            elements.genreStatus.textContent = t("No se pudieron cargar los géneros. Puedes buscar todas las emisoras.");
        }
        setStatus(statusText);
    }

    function setChecking(stationId, checking) {
        if (checking) pendingChecks.add(stationId);
        else pendingChecks.delete(stationId);
    }

    function getQualityLabel(station) {
        const bitrate = Number(station.bitrate || 0);

        if (!bitrate) return t("Calidad no informada");
        if (bitrate <= 32) return t("Ultra bajo");
        if (bitrate <= 64) return t("Bajo");
        if (bitrate <= 128) return t("Medio");
        return t("Alto");
    }

    function getDataText(station) {
        const bitrate = Number(station.bitrate || 0);
        const usage = estimateDataUsage(bitrate);

        if (!usage) return t("Consumo no disponible");

        return `${bitrate} kbps · ${t("aprox.")} ${usage.toLocaleString(RadioI18n.locale())} MB/h`;
    }

    function stationMetaText(station) {
        const parts = [];

        if (station.country) parts.push(RadioI18n.countryName(station.countrycode, station.country));
        if (station.language) parts.push(station.language);
        if (station.codec) parts.push(station.codec);
        if (station.bitrate) parts.push(`${station.bitrate} kbps`);
        if (!RadioAPI.stationTags(station).length) parts.push(t("Género: Genérico"));

        return parts.join(" · ") || t("Información no disponible");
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
        let text = t(labels[status.state]) + (status.reason ? " · " + t(status.reason) : "");
        if (Number.isFinite(status.time)) {
            text += " · " + new Date(status.time).toLocaleString(RadioI18n.locale(), {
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
        button.textContent = t(labels[status.state]);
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
            retry.disabled = !canPlay && pendingChecks.has(station.stationuuid);
            retry.textContent = t(canPlay ? "Reintentar" : retry.disabled ? "Actualizando…" : "Actualizar estado");
            actions.appendChild(retry);
        }
    }

    function createStationCard(station) {
        const card = document.createElement("article");
        card.className = "station-card";

        const title = document.createElement("h3");
        title.textContent = station.name || t("Emisora sin nombre");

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
        favBtn.textContent = t(RadioStorage.isFavorite(station.stationuuid)
            ? "Quitar favorito"
            : "Favorito");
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
        elements.loadMoreBtn.textContent = t(loading ? "Cargando…" : `Mostrar ${CONFIG.PAGE_SIZE} emisoras más`);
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
            container.textContent = t(emptyText);
            return;
        }

        stations.forEach(station => {
            const item = document.createElement("div");
            item.className = "compact-item";

            const title = document.createElement("h3");
            title.textContent = station.name || t("Emisora sin nombre");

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
        elements.playerStateLabel.textContent = t(labels[playback.state] || "Reproductor");
        if (!station) {
            elements.nowPlaying.textContent = t("Ninguna emisora seleccionada");
            elements.stationMeta.textContent = t("Selecciona una radio para iniciar la reproducción.");
            elements.dataEstimate.textContent = t("Consumo estimado: no disponible.");
            return;
        }
        elements.nowPlaying.textContent = station.name || t("Emisora sin nombre");
        elements.stationMeta.textContent = [stationMetaText(station), t(playback.reason)].filter(Boolean).join(" · ");
        elements.dataEstimate.textContent = `${t("Consumo estimado:")} ${getDataText(station)}`;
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
        getStatusText: () => statusText,
        localizeCountries,
        refreshLanguage,
        setChecking,
        renderGenres,
        filterGenres,
        setGenreLoading,
        setGenreError,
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
