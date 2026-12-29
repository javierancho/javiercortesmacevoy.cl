"use strict";

/* Radio Browser: catálogo y estado reportado; no se abren streams en la búsqueda. */
const RadioAPI = (() => {
    let preferredBase = CONFIG.API_BASE;
    let discovered = null;
    const genreCache = new Map();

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

    function normalizeCriteria(criteria = {}) {
        return {
            name: String(criteria.name || "").trim(),
            countrycode: String(criteria.countrycode || "").trim().toUpperCase(),
            tag: String(criteria.tag || "").trim().toLowerCase(),
            quality: String(criteria.quality || "")
        };
    }

    function normalizeText(value) {
        return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    }

    function stationTags(station) {
        return [...new Set((typeof station.tags === "string" ? station.tags : "").split(",")
            .map(tag => tag.trim().toLowerCase()).filter(Boolean))];
    }

    function matchesCriteria(station, criteria) {
        if (criteria.countrycode &&
            String(station.countrycode || "").toUpperCase() !== criteria.countrycode) return false;
        const tags = stationTags(station);
        if (criteria.tag === CONFIG.GENERIC_TAG) {
            if (tags.length) return false;
        } else if (criteria.tag && !tags.includes(criteria.tag)) return false;
        if (criteria.name && !normalizeText(station.name).includes(normalizeText(criteria.name))) return false;
        return true;
    }

    async function searchPage(criteria = {}, offset = 0) {
        const filters = normalizeCriteria(criteria);
        const start = Math.max(0, Math.trunc(Number(offset) || 0));
        if (filters.tag === CONFIG.GENERIC_TAG) return searchGenericPage(filters, start);
        // Se solicita una emisora adicional para saber si hay una página siguiente.
        const query = new URLSearchParams({
            hidebroken: "false", order: "votes", reverse: "true",
            limit: String(CONFIG.PAGE_SIZE + 1), offset: String(start)
        });
        if (filters.name) query.set("name", filters.name);
        if (filters.countrycode) query.set("countrycode", filters.countrycode);
        if (filters.tag) {
            query.set("tag", filters.tag);
            query.set("tagExact", "true");
        }
        const bounds = { ultra: [1, 32], low: [33, 64], medium: [65, 128], high: [129, 0] };
        if (bounds[filters.quality]) {
            const [min, max] = bounds[filters.quality];
            query.set("bitrateMin", String(min));
            if (max) query.set("bitrateMax", String(max));
        }
        const raw = await request("/stations/search?" + query);
        const page = raw.slice(0, CONFIG.PAGE_SIZE);
        return {
            stations: cleanStations(page.filter(s => s && matchesCriteria(s, filters)), filters.quality),
            // Avanzar por los registros devueltos por la API, no por los resultados visibles.
            nextOffset: start + page.length,
            hasMore: raw.length > CONFIG.PAGE_SIZE
        };
    }

    function genreScope(countrycode) {
        const code = String(countrycode || "").trim().toUpperCase();
        if (!code) return "ALL";
        if (!/^[A-Z]{2}$/.test(code)) throw new Error("Código de país inválido");
        return code;
    }

    async function fetchGenreJSON(path) {
        const now = Date.now();
        const cached = genreCache.get(path);
        if (cached && now - cached.time < CONFIG.GENRE_INDEX_CACHE_TTL) return cached.promise;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT);
        const promise = fetch("./data/genres/" + path, {
            signal: controller.signal, cache: "no-cache", headers: { Accept: "application/json" }
        }).then(response => {
            if (!response.ok) throw new Error("Índice de géneros no disponible");
            return response.json();
        }).catch(error => {
            genreCache.delete(path);
            throw error;
        }).finally(() => clearTimeout(timeout));
        genreCache.set(path, { time: now, promise });
        return promise;
    }

    async function getGenreOptions(countrycode) {
        const path = genreScope(countrycode) + ".json";
        const data = await fetchGenreJSON(path);
        if (!Array.isArray(data.tags) || !Number.isInteger(data.genericCount) || data.genericCount < 0) {
            genreCache.delete(path);
            throw new Error("Índice de géneros inválido");
        }
        return {
            tags: [...new Set(data.tags.filter(tag => typeof tag === "string" && tag.trim()).map(tag => tag.trim().toLowerCase()))],
            hasGeneric: data.genericCount > 0
        };
    }

    async function searchGenericPage(criteria, start) {
        const data = await fetchGenreJSON("generic/" + genreScope(criteria.countrycode) + ".json");
        if (!Array.isArray(data.rows)) throw new Error("Índice de emisoras sin género inválido");
        // El índice contiene solo identificador, nombre, bitrate, país y votos.
        // Se recuperan los metadatos vigentes de los UUID de esta página.
        const candidates = data.rows.filter(row => Array.isArray(row) && typeof row[0] === "string")
            .map(([stationuuid, name, bitrate, countrycode, votes]) =>
                ({ stationuuid, name, bitrate, countrycode, votes, tags: "" }))
            .filter(station => matchesCriteria(station, criteria));
        const filtered = filterByQuality(candidates, criteria.quality);
        const batch = filtered.slice(start, start + CONFIG.PAGE_SIZE);
        const raw = batch.length ? await getStationsByIds(batch.map(s => s.stationuuid)) : [];
        const current = raw.filter(s => s && matchesCriteria(s, criteria));
        return {
            stations: cleanStations(current, criteria.quality),
            nextOffset: start + batch.length,
            hasMore: start + batch.length < filtered.length
        };
    }

    // Combina páginas sin duplicar emisoras si cambia el orden del directorio.
    function mergeStations(previous, incoming) {
        const stations = new Map(previous.map(s => [s.stationuuid, s]));
        for (const station of incoming) stations.set(station.stationuuid, station);
        return Array.from(stations.values());
    }

    const getCountries = () => request("/countries");
    const getLanguages = () => request("/languages");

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
            .map(item => item.station);
    }

    return {
        getCountries, getLanguages, searchPage, normalizeCriteria, mergeStations, getGenreOptions, stationTags,
        getStationsByIds, streamUrl,
        availability, cleanStations, filterByQuality, estimateUsage: estimateDataUsage
    };
})();
