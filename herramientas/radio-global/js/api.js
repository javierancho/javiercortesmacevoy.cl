"use strict";

/* Radio Browser: catálogo y estado reportado; no se abren streams en la búsqueda. */
const RadioAPI = (() => {
    let preferredBase = CONFIG.API_BASE;
    let discovered = null;

    async function fetchJSON(url) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT);
        try {
            const response = await fetch(url, {
                signal: controller.signal, cache: "no-store",
                headers: { Accept: "application/json" }
            });
            if (!response.ok) throw new Error("HTTP " + response.status);
            const data = await response.json();
            if (!Array.isArray(data)) throw new Error("Respuesta inesperada del directorio");
            return data;
        } finally {
            clearTimeout(timeout);
        }
    }

    async function fallbackServers() {
        if (!discovered) {
            discovered = fetchJSON(CONFIG.API_SERVERS).then(list =>
                [...new Set(list.map(s => s.name)
                    .filter(name => typeof name === "string" &&
                        /^[a-z0-9-]+\.api\.radio-browser\.info$/i.test(name))
                    .map(name => "https://" + name + "/json"))]
            ).catch(error => {
                discovered = null;
                throw error;
            });
        }
        return discovered;
    }

    async function request(endpoint) {
        const first = preferredBase;
        try {
            return await fetchJSON(first + endpoint);
        } catch (initialError) {
            let alternatives = [CONFIG.API_BASE];
            try {
                alternatives.push(...await fallbackServers());
            } catch {
                // El catálogo oficial de servidores también puede estar temporalmente caído.
            }
            for (const base of [...new Set(alternatives)].filter(b => b !== first).slice(0, 2)) {
                try {
                    const result = await fetchJSON(base + endpoint);
                    preferredBase = base;
                    return result;
                } catch { /* probar el siguiente servidor oficial */ }
            }
            throw new Error("No se pudo conectar con Radio Browser.", { cause: initialError });
        }
    }

    function search(filters, quality) {
        const query = new URLSearchParams({
            ...filters, hidebroken: "false", order: "votes", reverse: "true",
            limit: String(CONFIG.API_RESULT_LIMIT)
        });
        const bounds = { ultra: [1, 32], low: [33, 64], medium: [65, 128], high: [129, 0] };
        if (bounds[quality]) {
            const [min, max] = bounds[quality];
            query.set("bitrateMin", String(min));
            if (max) query.set("bitrateMax", String(max));
        }
        return request("/stations/search?" + query);
    }

    const getCountries = () => request("/countries");
    const getLanguages = () => request("/languages");
    const searchByName = (name, quality) => name ? search({ name }, quality) : Promise.resolve([]);
    const searchByCountry = (countrycode, quality) => countrycode ? search({ countrycode }, quality) : Promise.resolve([]);
    const searchByTag = (tag, quality) => tag ? search({ tag, tagExact: "true" }, quality) : Promise.resolve([]);
    const searchByLanguage = (language, quality) => language ? search({ language, languageExact: "true" }, quality) : Promise.resolve([]);
    const getChileStations = quality => searchByCountry("CL", quality);

    async function getStationsByIds(ids) {
        const unique = [...new Set(ids.filter(Boolean))];
        const result = [];
        for (let i = 0; i < unique.length; i += 40) {
            const query = new URLSearchParams({ uuids: unique.slice(i, i + 40).join(",") });
            result.push(...await request("/stations/byuuid?" + query));
        }
        return result;
    }

    function streamUrl(station) {
        try {
            const url = new URL(station.url_resolved);
            return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password
                ? url.href : "";
        } catch { return ""; }
    }

    function checkTime(station) {
        const value = station.lastchecktime_iso8601 ||
            (station.lastchecktime ? station.lastchecktime.replace(" ", "T") + "Z" : "");
        return Date.parse(value);
    }

    function availability(station, now = Date.now()) {
        if (!streamUrl(station)) return { state: "unavailable", reason: "Sin enlace de audio válido" };
        const local = RadioStorage.getAvailability(station);
        if (local) return { state: local.state, reason: local.reason, time: local.time };
        const time = checkTime(station);
        if (station.directoryMissing) {
            return { state: "unknown", reason: "No encontrada en el catálogo; enlace guardado sin verificar" };
        }
        if (Number(station.lastcheckok) === 0 && station.lastcheckok !== undefined &&
                station.lastcheckok !== null && station.lastcheckok !== "") {
            return { state: "unavailable", reason: "Sin conexión según Radio Browser", time };
        }
        if (Number(station.lastcheckok) === 1 && Number.isFinite(time) &&
                now - time >= 0 && now - time <= CONFIG.CHECK_MAX_AGE) {
            return { state: "available", reason: "Verificada por Radio Browser", time };
        }
        return { state: "unknown", reason: "Disponibilidad sin confirmar recientemente", time };
    }

    function filterByQuality(stations, quality) {
        if (!quality) return stations;
        return stations.filter(station => {
            const bitrate = Number(station.bitrate);
            if (!Number.isFinite(bitrate) || bitrate <= 0) return false;
            if (quality === "ultra") return bitrate <= 32;
            if (quality === "low") return bitrate > 32 && bitrate <= 64;
            if (quality === "medium") return bitrate > 64 && bitrate <= 128;
            if (quality === "high") return bitrate > 128;
            return true;
        });
    }

    function cleanStations(stations, quality) {
        const seen = new Set();
        return filterByQuality(stations, quality)
            .filter(s => s && s.stationuuid && !seen.has(s.stationuuid) && seen.add(s.stationuuid))
            .map(station => ({ station, rank: { available: 0, unknown: 1, unavailable: 2 }[availability(station).state] }))
            .sort((a, b) => a.rank - b.rank || Number(b.station.votes || 0) - Number(a.station.votes || 0))
            .slice(0, CONFIG.MAX_RESULTS)
            .map(item => item.station);
    }

    return {
        getCountries, getLanguages, searchByName, searchByCountry, searchByTag,
        searchByLanguage, getChileStations, getStationsByIds, streamUrl,
        availability, cleanStations, filterByQuality, estimateUsage: estimateDataUsage
    };
})();
