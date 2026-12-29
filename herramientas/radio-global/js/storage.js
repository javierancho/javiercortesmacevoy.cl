"use strict";

/*
==========================================================
 Radio Global
 LocalStorage
==========================================================
*/

const RadioStorage = (() => {

    function read(key, fallback) {
        try {
            const value = localStorage.getItem(key);
            return value ? JSON.parse(value) : fallback;
        } catch {
            return fallback;
        }
    }

    function write(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch {
            console.warn("No fue posible guardar en LocalStorage.");
        }
    }

    function getFavorites() {
        return read(CONFIG.STORAGE.FAVORITES, []);
    }

    function saveFavorites(favorites) {
        write(CONFIG.STORAGE.FAVORITES, favorites.slice(0, CONFIG.MAX_FAVORITES));
    }

    function isFavorite(stationId) {
        return getFavorites().some(station => station.stationuuid === stationId);
    }

    function toggleFavorite(station) {
        if (!station || !station.stationuuid) return getFavorites();

        let favorites = getFavorites();

        if (isFavorite(station.stationuuid)) {
            favorites = favorites.filter(item => item.stationuuid !== station.stationuuid);
        } else {
            favorites.unshift(station);
        }

        saveFavorites(favorites);
        return favorites;
    }

    function getHistory() {
        return read(CONFIG.STORAGE.HISTORY, []);
    }

    function addToHistory(station) {
        if (!station || !station.stationuuid) return getHistory();

        let history = getHistory()
            .filter(item => item.stationuuid !== station.stationuuid);

        history.unshift(station);
        history = history.slice(0, CONFIG.MAX_HISTORY);

        write(CONFIG.STORAGE.HISTORY, history);
        return history;
    }

    // Actualiza metadatos y enlaces conservando favoritos e historial.
    function updateStations(ids, stations) {
        const requested = new Set(ids);
        const updates = new Map(stations.map(s => [s.stationuuid, s]));
        const refresh = station => {
            if (!station || !requested.has(station.stationuuid)) return station;
            const latest = updates.get(station.stationuuid);
            return latest || { ...station, directoryMissing: true };
        };
        saveFavorites(getFavorites().map(refresh));
        write(CONFIG.STORAGE.HISTORY, getHistory().map(refresh));
        const last = getLastStation();
        if (last) saveLastStation(refresh(last));
    }

    function getAvailability(station) {
        const entries = read(CONFIG.STORAGE.AVAILABILITY, {});
        const entry = entries[station.stationuuid];
        if (!entry || entry.url !== station.url_resolved ||
            Date.now() - entry.time >= CONFIG.LOCAL_STATUS_TTL) return null;
        return entry;
    }

    function setAvailability(station, state, reason) {
        if (!station || !station.stationuuid || !station.url_resolved) return;
        const entries = read(CONFIG.STORAGE.AVAILABILITY, {});
        entries[station.stationuuid] = {
            url: station.url_resolved, state, reason, time: Date.now()
        };
        const recent = Object.entries(entries)
            .filter(([, entry]) => Date.now() - entry.time < CONFIG.LOCAL_STATUS_TTL)
            .sort((a, b) => b[1].time - a[1].time).slice(0, 200);
        write(CONFIG.STORAGE.AVAILABILITY, Object.fromEntries(recent));
    }

    function saveSettings(settings) {
        write(CONFIG.STORAGE.SETTINGS, settings);
    }

    function getSettings() {
        return read(CONFIG.STORAGE.SETTINGS, {
            volume: CONFIG.DEFAULT_VOLUME,
            lowPower: false
        });
    }

    function saveLastStation(station) {
        write(CONFIG.STORAGE.LAST_STATION, station);
    }

    function getLastStation() {
        return read(CONFIG.STORAGE.LAST_STATION, null);
    }

    return {
        getFavorites,
        saveFavorites,
        isFavorite,
        toggleFavorite,
        getHistory,
        addToHistory,
        updateStations,
        getAvailability,
        setAvailability,
        saveSettings,
        getSettings,
        saveLastStation,
        getLastStation
    };

})();
