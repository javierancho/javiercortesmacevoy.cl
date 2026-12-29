const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const js = path.resolve(__dirname, "../../herramientas/radio-global/js");
function fixture(fetch = async () => { throw new Error("Unexpected fetch"); }, document = null, stored = []) {
    const values = new Map(stored);
    const context = vm.createContext({
        console, URL, URLSearchParams, AbortController, fetch, setTimeout, clearTimeout, document,
        localStorage: {
            getItem: key => values.get(key) ?? null,
            setItem: (key, value) => values.set(key, value)
        }
    });
    for (const file of ["i18n", "config", "storage", "api", "player"]) {
        vm.runInContext(fs.readFileSync(path.join(js, file + ".js"), "utf8"), context);
    }
    return { ...vm.runInContext("({ CONFIG, RadioStorage, RadioAPI, RadioPlayer })", context), context };
}
function station(id, values = {}) {
    return {
        stationuuid: id, name: id, url_resolved: "https://example.test/" + id,
        lastcheckok: 1, lastchecktime_iso8601: new Date().toISOString(),
        votes: 1, bitrate: 48, ...values
    };
}
function response(data) { return { ok: true, json: async () => data }; }

test("directory freshness, failure, invalid links and local result are distinguished", () => {
    const { RadioAPI, RadioStorage } = fixture();
    const good = station("good");
    const stale = station("stale", { lastchecktime_iso8601: "2000-01-01T00:00:00Z" });
    const bad = station("bad", { lastcheckok: "0" });
    const invalid = station("invalid", { url_resolved: "javascript:void(0)" });
    assert.equal(RadioAPI.availability(good).state, "available");
    assert.equal(RadioAPI.availability(stale).state, "unknown");
    assert.equal(RadioAPI.availability(bad).state, "unavailable");
    assert.equal(RadioAPI.availability(invalid).state, "unavailable");
    RadioStorage.setAvailability(good, "unavailable", "local failure");
    assert.equal(RadioAPI.availability(good).reason, "local failure");
    assert.equal(RadioAPI.availability({ ...good, url_resolved: "https://example.test/new" }).state, "available");
    RadioStorage.setAvailability(bad, "available", "local playback confirmed");
    assert.equal(RadioAPI.availability(bad).state, "available");
});

test("result list preserves unavailable entries, deduplicates and prioritizes available; unknown bitrate is excluded from low-data mode", () => {
    const { RadioAPI } = fixture();
    const data = [
        station("bad", { lastcheckok: 0, votes: 99 }),
        station("good", { bitrate: 32, votes: 2 }),
        station("stale", { lastchecktime_iso8601: "", bitrate: 32 }),
        station("unknown-rate", { bitrate: 0 }),
        station("good")
    ];
    assert.equal(Array.from(RadioAPI.cleanStations(data), s => s.stationuuid).join(","), "good,unknown-rate,stale,bad");
    assert.equal(Array.from(RadioAPI.cleanStations(data, "ultra"), s => s.stationuuid).join(","), "good,stale");
});

test("API uses official alternate server after failure, then reuses it; status comes from metadata only", async () => {
    const calls = [];
    const { RadioAPI, CONFIG } = fixture(async url => {
        calls.push(url);
        if (url.startsWith("https://de1.api.radio-browser.info")) throw new Error("network");
        if (url === "https://all.api.radio-browser.info/json/servers") {
            return response([{ name: "de1.api.radio-browser.info" }, { name: "de2.api.radio-browser.info" }, { name: "untrusted.example" }]);
        }
        if (url.startsWith("https://de2.api.radio-browser.info")) return response([station("a", { countrycode: "CL", bitrate: 32 })]);
        throw new Error("unexpected URL");
    });
    const result = await RadioAPI.searchPage({ countrycode: "CL", quality: "ultra" });
    assert.equal(result.stations.length, 1);
    assert.match(calls[0], /hidebroken=false/);
    assert.match(calls[0], /bitrateMax=32/);
    assert.match(calls[0], /countrycode=CL/);
    await RadioAPI.getStationsByIds(["abc", "abc"]);
    assert.match(calls.at(-1), /^https:\/\/de2\.api\.radio-browser\.info\/json\/stations\/byuuid\?uuids=abc$/);
    assert.equal(calls.length, 4);
    assert.equal(CONFIG.PAGE_SIZE, 50);
});

test("directory outage rejects instead of returning a misleading empty result", async () => {
    const { RadioAPI } = fixture();
    await assert.rejects(RadioAPI.getCountries(), /Radio Browser/);
});

test("saved stations update URL and preserve missing entries without deleting favorites or history", () => {
    const { RadioStorage, RadioAPI } = fixture();
    const original = station("original");
    const missing = station("missing");
    RadioStorage.toggleFavorite(original);
    RadioStorage.toggleFavorite(missing);
    RadioStorage.addToHistory(original);
    RadioStorage.setAvailability(original, "unavailable", "old link failed");
    const updated = { ...original, url_resolved: "https://example.test/new-stream" };
    RadioStorage.updateStations(["original", "missing"], [updated]);
    assert.equal(RadioStorage.getFavorites().length, 2);
    assert.equal(RadioStorage.getHistory()[0].url_resolved, updated.url_resolved);
    assert.equal(RadioStorage.getFavorites().find(s => s.stationuuid === "missing").directoryMissing, true);
    assert.equal(RadioAPI.availability(updated).state, "available");
});

class MockAudio {
    constructor() { this.listeners = new Map(); this.src = ""; this.behavior = () => Promise.resolve(); }
    addEventListener(name, callback) { this.listeners.set(name, callback); }
    fire(name) { this.listeners.get(name)?.(); }
    pause() {}
    load() {}
    removeAttribute() { this.src = ""; }
    getAttribute() { return this.src; }
    play() { return this.behavior(); }
}

test("playback marks success, runtime media error and permits a retry", async () => {
    const { RadioPlayer } = fixture();
    const audio = new MockAudio(), events = [];
    RadioPlayer.init(audio, e => events.push(e));
    const s = station("played");
    assert.equal(await RadioPlayer.playStation(s), true);
    assert.equal(events.at(-1).state, "playing");
    audio.error = { code: 2 };
    audio.fire("error");
    assert.equal(events.at(-1).state, "unavailable");
    assert.match(events.at(-1).reason, /red/);
    assert.equal(audio.src, "");
    assert.equal(await RadioPlayer.playStation(s), true);
    assert.equal(events.at(-1).state, "playing");
    RadioPlayer.stop();
    assert.equal(events.at(-1).state, "idle");
});

test("initial connection timeout stops audio and emits unavailable", async () => {
    const { RadioPlayer, CONFIG } = fixture();
    CONFIG.PLAYBACK_TIMEOUT = 15;
    const audio = new MockAudio(), events = [];
    audio.behavior = () => new Promise(() => {});
    RadioPlayer.init(audio, e => events.push(e));
    assert.equal(await RadioPlayer.playStation(station("timeout")), false);
    assert.equal(events.at(-1).state, "unavailable");
    assert.equal(audio.src, "");
});

test("user cancellation and autoplay restriction do not mark a station offline", async () => {
    const { RadioPlayer } = fixture();
    const audio = new MockAudio(), events = [];
    audio.behavior = () => new Promise(() => {});
    RadioPlayer.init(audio, e => events.push(e));
    const pending = RadioPlayer.playStation(station("old"));
    RadioPlayer.pause();
    assert.equal(await pending, false);
    assert.equal(events.at(-1).state, "paused");
    audio.behavior = () => Promise.reject({ name: "NotAllowedError" });
    assert.equal(await RadioPlayer.playStation(station("new")), false);
    assert.equal(events.at(-1).state, "paused");
    assert.equal(events.some(e => e.state === "unavailable"), false);
});

test("switching stations cancels the old attempt without changing the new player's state", async () => {
    const { RadioPlayer } = fixture();
    const audio = new MockAudio();
    let resolveOld;
    audio.behavior = () => new Promise(resolve => { resolveOld = resolve; });
    RadioPlayer.init(audio);
    const pending = RadioPlayer.playStation(station("first"));
    audio.behavior = () => Promise.resolve();
    assert.equal(await RadioPlayer.playStation(station("second")), true);
    resolveOld();
    assert.equal(await pending, false);
    assert.equal(RadioPlayer.getStatus().station.stationuuid, "second");
    assert.equal(RadioPlayer.getStatus().state, "playing");
});

class Element {
    constructor(tag = "div") {
        this.tagName = tag; this.children = []; this.dataset = {};
        this.textContent = ""; this.disabled = false; this.className = "";
    }
    appendChild(child) { this.children.push(child); return child; }
    set innerHTML(_) { this.children = []; }
}
function buttons(root) {
    return [...(root.tagName === "button" ? [root] : []), ...root.children.flatMap(buttons)];
}
test("result, favorite and history cards reflect availability and expose a retry", () => {
    const elements = new Map();
    const document = {
        getElementById: id => {
            if (!elements.has(id)) elements.set(id, new Element());
            return elements.get(id);
        },
        createElement: tag => new Element(tag)
    };
    const { context, RadioStorage, RadioPlayer } = fixture(undefined, document);
    vm.runInContext(fs.readFileSync(path.join(js, "ui.js"), "utf8"), context);
    const ui = vm.runInContext("RadioUI", context);
    ui.init();
    const active = station("active"), bad = station("bad", { lastcheckok: 0 });
    const unknown = station("unknown", { lastchecktime_iso8601: "2000-01-01T00:00:00Z" });
    const noUrl = station("no-url", { url_resolved: "" });
    ui.renderStations([active, bad, unknown, noUrl]);
    const actions = buttons(elements.get("resultsList"));
    const button = (id, action) => actions.find(b => b.dataset.stationId === id && b.dataset.action === action);
    assert.equal(button("active","play").textContent, "Escuchar");
    assert.equal(button("bad","play").disabled, true);
    assert.equal(button("bad","play").textContent, "No disponible");
    assert.equal(button("bad","retry").textContent, "Reintentar");
    assert.equal(button("unknown","play").textContent, "Verificar");
    assert.equal(button("no-url","check").textContent, "Actualizar estado");
    assert.match(elements.get("resultsStatus").textContent, /4 emisoras mostradas · 2 no disponibles/);
    RadioStorage.toggleFavorite(bad);
    RadioStorage.addToHistory(bad);
    ui.renderFavorites();
    ui.renderHistory();
    assert.equal(buttons(elements.get("favoritesList"))[0].disabled, true);
    assert.equal(buttons(elements.get("historyList"))[0].disabled, true);
    RadioStorage.setAvailability(active, "unavailable", "error local");
    ui.renderStations([active]);
    assert.equal(buttons(elements.get("resultsList"))[0].disabled, true);
    ui.updatePlayer(active, { state: "unavailable", reason: "error local" });
    assert.equal(elements.get("playerStateLabel").textContent, "No disponible");
    assert.match(elements.get("stationMeta").textContent, /error local/);
    ui.updatePlayer(null);
    assert.equal(elements.get("playerStateLabel").textContent, "Reproductor");
});

test("volume slider provides progressively finer low-volume adjustment and complete mute", () => {
    const { RadioPlayer } = fixture();
    const audio = new MockAudio();
    RadioPlayer.init(audio);
    assert.equal(audio.volume, 0.8);
    const positions = [0, 0.005, 0.01, 0.05, 0.1, 0.2, 0.5, 1];
    const levels = positions.map(p => RadioPlayer.volumeFromSlider(p));
    assert.equal(levels[0], 0);
    assert.equal(levels.at(-1), 1);
    assert(levels[1] > 0 && levels[1] < 0.001);
    assert(Math.abs(levels[4] - 0.01) < 1e-9);
    assert(Math.abs(levels[5] - 0.04) < 1e-9);
    assert(levels.every((level, i) => i === 0 || level > levels[i-1]));
    RadioPlayer.setVolume(levels[1]);
    assert.equal(audio.muted, false);
    assert.equal(audio.volume, levels[1]);
    RadioPlayer.setVolume(0);
    assert.equal(audio.volume, 0);
    assert.equal(audio.muted, true);
    RadioPlayer.setVolume(levels[2]);
    assert.equal(audio.muted, false);
    assert.equal(audio.volume, levels[2]);
});

test("paginated API combines all four filters, uses a lookahead and preserves every matching station", async () => {
    const calls = [];
    const matching = Array.from({ length: 127 }, (_, i) =>
        station("s" + i, { name: "Jazz " + i, countrycode: "CL", tags: "jazz,news", bitrate: 32, votes: 140 - i }));
    const { RadioAPI } = fixture(async url => {
        const query = new URL(url).searchParams;
        calls.push(Object.fromEntries(query));
        const start = Number(query.get("offset"));
        return response(matching.slice(start, start + Number(query.get("limit"))));
    });
    const criteria = { name: "Jazz", countrycode: "CL", tag: "jazz", quality: "ultra" };
    const first = await RadioAPI.searchPage(criteria);
    assert.equal(first.stations.length, 50);
    assert.equal(first.hasMore, true);
    assert.equal(first.nextOffset, 50);
    const second = await RadioAPI.searchPage(criteria, first.nextOffset);
    assert.equal(second.stations.length, 50);
    assert.equal(second.hasMore, true);
    assert.equal(second.nextOffset, 100);
    const third = await RadioAPI.searchPage(criteria, second.nextOffset);
    assert.equal(third.stations.length, 27);
    assert.equal(third.nextOffset, 127);
    assert.equal(third.hasMore, false);
    const all = RadioAPI.mergeStations(RadioAPI.mergeStations(first.stations, second.stations), third.stations);
    assert.equal(all.length, 127);
    assert.equal(new Set(all.map(s => s.stationuuid)).size, 127);
    for (const q of calls) {
        assert.equal(q.name, "Jazz");
        assert.equal(q.countrycode, "CL");
        assert.equal(q.tag, "jazz");
        assert.equal(q.tagExact, "true");
        assert.equal(q.bitrateMin, "1");
        assert.equal(q.bitrateMax, "32");
        assert.equal(q.limit, "51");
    }
    assert.deepEqual(calls.map(q => q.offset), ["0", "50", "100"]);
    assert.equal(RadioAPI.cleanStations(matching).length, 127);
});

test("client protects combined filters and advances by raw results; duplicates across pages are removed", async () => {
    const raw = [
        station("wrong-country", { name: "Jazz World", countrycode: "US", tags: "jazz", bitrate: 32 }),
        station("wrong-tag", { name: "Jazz Chile", countrycode: "CL", tags: "rock", bitrate: 32 }),
        station("wrong-name", { name: "Radio", countrycode: "CL", tags: "jazz", bitrate: 32 }),
        station("wrong-quality", { name: "Jazz Chile", countrycode: "CL", tags: "jazz", bitrate: 128 }),
        station("good", { name: "Jazz Chile", countrycode: "CL", tags: "Jazz, news", bitrate: 28 })
    ];
    const { RadioAPI } = fixture(async () => response(raw));
    const result = await RadioAPI.searchPage({ name: "jazz", countrycode: "CL", tag: "jazz", quality: "ultra" });
    assert.equal(Array.from(result.stations, s => s.stationuuid).join(","), "good");
    assert.equal(result.nextOffset, 5);
    assert.equal(result.hasMore, false);
    const merged = RadioAPI.mergeStations(result.stations, [{ ...raw[4], name: "Jazz actualizada" }, raw[0]]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].name, "Jazz actualizada");
});

test("all countries is a legitimate paginated search without a country parameter", async () => {
    let query;
    const { RadioAPI } = fixture(async url => {
        query = new URL(url).searchParams;
        return response([station("world", { countrycode: "US" })]);
    });
    const page = await RadioAPI.searchPage({});
    assert.equal(page.stations.length, 1);
    assert.equal(query.has("countrycode"), false);
    assert.equal(query.has("tag"), false);
    assert.equal(query.get("limit"), "51");
});

test("app loads more until the end, preserves selected genre and resets results when filters change", async () => {
    const elements = new Map();
    const document = {
        getElementById: id => {
            if (!elements.has(id)) elements.set(id, new Element());
            return elements.get(id);
        },
        createElement: tag => new Element(tag),
        addEventListener() {}
    };
    const calls = [];
    const dataset = [
        ...Array.from({length: 112}, (_,i) => station("cl"+i, {name:"Jazz Chile "+i,countrycode:"CL",tags:"jazz",bitrate:32})),
        ...Array.from({length: 5}, (_,i) => station("us"+i, {name:"Jazz USA "+i,countrycode:"US",tags:"jazz",bitrate:32})),
        station("rock",{name:"Rock Chile",countrycode:"CL",tags:"rock",bitrate:32})
    ];
    const { context } = fixture(async url => {
        if (url === "./data/genres/CL.json") return response({ tags: ["jazz", "rock"], genericCount: 0 });
        if (url === "./data/genres/US.json") return response({ tags: ["jazz"], genericCount: 0 });
        const q = new URL(url).searchParams;
        calls.push(Object.fromEntries(q));
        const filtered = dataset.filter(s =>
            (!q.get("countrycode") || q.get("countrycode") === s.countrycode) &&
            (!q.get("tag") || q.get("tag") === s.tags) &&
            (!q.get("name") || s.name.includes(q.get("name"))));
        const offset = Number(q.get("offset"));
        return response(filtered.slice(offset, offset + Number(q.get("limit"))));
    }, document);
    for (const filename of ["ui", "app"]) {
        vm.runInContext(fs.readFileSync(path.join(js, filename + ".js"), "utf8"), context);
    }
    vm.runInContext("RadioUI.init()",context);
    const get = id => document.getElementById(id);
    get("searchInput").value = "";
    get("countrySelect").value = "CL";
    get("tagSelect").value = "jazz";
    get("qualitySelect").value = "ultra";
    await vm.runInContext("searchStations()", context);
    assert.equal(get("resultsList").children.length, 50);
    assert.equal(get("loadMoreBtn").hidden, false);
    await vm.runInContext("loadMoreStations()", context);
    assert.equal(get("resultsList").children.length, 100);
    await vm.runInContext("loadMoreStations()", context);
    assert.equal(get("resultsList").children.length, 112);
    assert.equal(get("loadMoreBtn").hidden, true);
    assert.deepEqual(calls.slice(0,3).map(q => q.offset), ["0", "50", "100"]);
    get("countrySelect").value = "US";
    await vm.runInContext("searchStations()", context);
    assert.equal(get("resultsList").children.length, 5);
    assert.equal(calls.at(-1).countrycode, "US");
    assert.equal(calls.at(-1).tag, "jazz");
    await vm.runInContext("loadChileStations()", context);
    assert.equal(get("countrySelect").value, "CL");
    assert.equal(get("tagSelect").value, "jazz");
    assert.equal(get("resultsList").children.length, 50);
    get("tagSelect").value = "rock";
    await vm.runInContext("loadMoreStations()", context);
    assert.equal(get("resultsList").children.length, 1);
    assert.equal(calls.at(-1).tag, "rock");
    assert.equal(calls.at(-1).offset, "0");
    assert.equal(get("loadMoreBtn").hidden, true);
});

test("genre options are scoped by country, include Generic only if present, and cache metadata", async () => {
    const calls = [];
    const { RadioAPI } = fixture(async url => {
        calls.push(url);
        if (url === "./data/genres/CL.json") return response({ tags: ["rock", "noticias", "rock"], genericCount: 3 });
        if (url === "./data/genres/US.json") return response({ tags: ["jazz"], genericCount: 0 });
        if (url === "./data/genres/ALL.json") return response({ tags: ["rock", "noticias", "jazz"], genericCount: 7 });
        throw new Error("Unexpected URL");
    });
    const chile = await RadioAPI.getGenreOptions("CL");
    const usa = await RadioAPI.getGenreOptions("US");
    const world = await RadioAPI.getGenreOptions("");
    assert.equal(Array.from(chile.tags).join(","), "rock,noticias");
    assert.equal(chile.hasGeneric, true);
    assert.equal(Array.from(usa.tags).join(","), "jazz");
    assert.equal(usa.hasGeneric, false);
    assert.equal(Array.from(world.tags).join(","), "rock,noticias,jazz");
    assert.equal(world.hasGeneric, true);
    await RadioAPI.getGenreOptions("CL");
    assert.equal(calls.length, 3);
});

test("Generic paginates actual UUIDs and excludes stations which acquired a genre, respects country/name/quality", async () => {
    const rows = Array.from({length: 122}, (_,i) =>
        ["s"+i, "Radio " + i, 32, "CL", 1000-i]);
    rows.push(["wrong-country","Radio USA",32,"US",100],["wrong-bitrate","Radio CL",128,"CL",100],
        ["wrong-name","Jazz",32,"CL",100]);
    const { RadioAPI, CONFIG } = fixture(async url => {
        if (url === "./data/genres/generic/CL.json") return response({rows});
        const parsed = new URL(url);
        assert.match(parsed.pathname, /stations\/byuuid$/);
        const ids = parsed.searchParams.get("uuids").split(",");
        return response(ids.map(id => {
            const row = rows.find(item => item[0] === id);
            return station(id, { name: row[1], bitrate: row[2], countrycode: row[3],
                tags: id === "s1" ? "rock" : id === "s2" ? " ,  " : "" });
        }));
    });
    const criteria = { countrycode: "CL", name: "Radio", tag: CONFIG.GENERIC_TAG, quality: "ultra" };
    const first = await RadioAPI.searchPage(criteria);
    assert.equal(first.stations.length,49);
    assert.equal(first.nextOffset,50);
    assert.equal(first.hasMore,true);
    const second = await RadioAPI.searchPage(criteria,first.nextOffset);
    assert.equal(second.stations.length,50);
    const third = await RadioAPI.searchPage(criteria,second.nextOffset);
    assert.equal(third.stations.length,22);
    assert.equal(third.hasMore,false);
    const all = RadioAPI.mergeStations(RadioAPI.mergeStations(first.stations,second.stations),third.stations);
    assert.equal(all.length,121);
    assert(all.every(s => s.countrycode === "CL" && RadioAPI.stationTags(s).length === 0));
    assert(!all.some(s => s.stationuuid === "s1"));
    assert(all.some(s => s.stationuuid === "s2"));
});

test("genre selector shows actual tags, distinguishes translated collisions and Generic, preserves only valid selection", () => {
    const elements = new Map();
    const document = {
        getElementById: id => {
            if (!elements.has(id)) elements.set(id, new Element());
            return elements.get(id);
        },
        createElement: tag => new Element(tag)
    };
    const {context, CONFIG} = fixture(undefined,document);
    vm.runInContext(fs.readFileSync(path.join(js,"ui.js"),"utf8"),context);
    const ui = vm.runInContext("RadioUI",context);
    ui.init();
    ui.renderGenres({tags:["rock","news","noticias","constructor"],hasGeneric:true},"rock");
    const select = elements.get("tagSelect");
    assert.equal(select.value,"rock");
    assert(select.children.some(o=>o.textContent==="Genérico"&&o.value===CONFIG.GENERIC_TAG));
    assert(select.children.some(o=>o.textContent==="Noticias (news)"));
    assert(select.children.some(o=>o.textContent==="Noticias (noticias)"));
    assert(select.children.some(o=>o.textContent==="Constructor"));
    ui.renderGenres({tags:["jazz"],hasGeneric:false},"rock");
    assert.equal(select.value,"");
    assert.equal(select.children.map(o=>o.value).join(","),",jazz");
    ui.renderGenres({tags:["jazz","rock"],hasGeneric:true},CONFIG.GENERIC_TAG);
    assert.equal(select.value,CONFIG.GENERIC_TAG);
    elements.get("genreSearch").value="jazz";
    ui.filterGenres();
    assert(select.children.some(o=>o.value==="jazz"));
    assert(select.children.some(o=>o.value===CONFIG.GENERIC_TAG)); // preservar selección
    assert(!select.children.some(o=>o.value==="rock"));
});

test("a delayed country response cannot overwrite the current country genre options", async () => {
    const elements = new Map();
    const document = {
        getElementById: id => {
            if (!elements.has(id)) elements.set(id, new Element());
            return elements.get(id);
        },
        createElement: tag => new Element(tag),
        addEventListener(){}
    };
    let resolveCL;
    const {context} = fixture(async url => {
        if (url === "./data/genres/CL.json") return new Promise(resolve => { resolveCL = resolve; });
        if (url === "./data/genres/US.json") return response({tags:["jazz"],genericCount:0});
        if (url === "./data/genres/ALL.json") return response({tags:["rock","jazz"],genericCount:2});
        throw new Error("Unexpected URL " + url);
    },document);
    for (const filename of ["ui","app"]) vm.runInContext(fs.readFileSync(path.join(js,filename+".js"),"utf8"),context);
    vm.runInContext("RadioUI.init()",context);
    const country = document.getElementById("countrySelect");
    const select = document.getElementById("tagSelect");
    country.value = "CL";
    const older = vm.runInContext("refreshGenres()",context);
    country.value = "US";
    await vm.runInContext("refreshGenres()",context);
    assert.equal(select.children.map(o=>o.value).join(","),",jazz");
    resolveCL(response({tags:["rock"],genericCount:2}));
    await older;
    assert.equal(select.children.map(o=>o.value).join(","),",jazz");
    country.value = "";
    await vm.runInContext("refreshGenres()",context);
    assert(select.children.some(o=>o.value==="rock"));
    assert(select.children.some(o=>o.textContent==="Genérico"));
});

test("Radio Global uses the home language preference and translates all static text", () => {
    const { context } = fixture(undefined, null, [["siteLanguage", "en"]]);
    const i18n = vm.runInContext("RadioI18n", context);
    assert.equal(i18n.language(), "en");
    const html = fs.readFileSync(path.join(js, "../index.html"), "utf8");
    for (const [, phrase] of html.matchAll(/data-i18n(?:-aria|-placeholder|-content)?="([^"]+)"/g)) {
        if (["Play", "Stop"].includes(phrase)) continue;
        assert.notEqual(i18n.t(phrase), phrase, "Missing translation: " + phrase);
    }
    assert.equal(i18n.t("Error de red o servidor de audio en este dispositivo"), "Network or audio server error on this device");
    assert.equal(i18n.countryName("DE", "Germany"), "Germany");
    i18n.setLanguage("es");
    assert.equal(i18n.countryName("DE", "Germany"), "Alemania");
    assert.equal(vm.runInContext('localStorage.getItem("siteLanguage")', context), "es");
    i18n.setLanguage("invalid");
    assert.equal(i18n.language(), "es");
});

function languageDocument() {
    const elements = new Map();
    class LanguageElement extends Element {
        constructor(tag) { super(tag); this.value = ""; this.attrs = {}; }
        setAttribute(name, val) { this.attrs[name] = val; }
        get options() { return this.children; }
        appendChild(child) { this.children = this.children.filter(el => el !== child); return super.appendChild(child); }
    }
    const document = {
        documentElement: { lang: "es" },
        getElementById: id => {
            if (!elements.has(id)) elements.set(id, new LanguageElement());
            return elements.get(id);
        },
        createElement: tag => new LanguageElement(tag),
        addEventListener() {},
        querySelectorAll() { return []; }
    };
    return document;
}

test("switching languages retains filtered pages, genre selection, saved stations and playing audio", async () => {
    const document = languageDocument(), get = id => document.getElementById(id);
    let requests = 0;
    const data = Array.from({ length: 53 }, (_,i) => station("s" + i, {
        country: "Germany", countrycode: "DE", tags: "news", bitrate: 32
    }));
    const { context, RadioPlayer, RadioStorage } = fixture(async url => {
        requests++;
        if (url === "./data/genres/DE.json") return response({ tags: ["news", "rock"], genericCount: 1 });
        const q = new URL(url).searchParams;
        assert.equal(q.get("countrycode"), "DE");
        assert.equal(q.get("tag"), "news");
        assert.equal(q.get("bitrateMax"), "32");
        return response(data.slice(Number(q.get("offset")), Number(q.get("offset")) + Number(q.get("limit"))));
    }, document);
    for (const filename of ["ui", "app"]) vm.runInContext(fs.readFileSync(path.join(js, filename + ".js"), "utf8"), context);
    vm.runInContext("RadioUI.init()", context);
    get("countrySelect").value = "DE";
    get("qualitySelect").value = "ultra";
    get("volumeRange").value = "0.2";
    await vm.runInContext("refreshGenres()", context);
    get("tagSelect").value = "news";
    get("genreSearch").value = "noticias";
    await vm.runInContext("searchStations()", context);
    const audio = new MockAudio();
    let plays = 0;
    audio.behavior = () => { plays++; return Promise.resolve(); };
    RadioPlayer.init(audio);
    RadioPlayer.setVolume(0.04);
    RadioStorage.toggleFavorite(data[0]);
    RadioStorage.addToHistory(data[0]);
    await RadioPlayer.playStation(data[0]);
    const requestCount = requests;
    vm.runInContext('changeLanguage("en")', context);
    assert.equal(get("langEn").attrs["aria-pressed"], "true");
    assert.equal(document.documentElement.lang, "en");
    assert.equal(get("countrySelect").value, "DE");
    assert.equal(get("tagSelect").value, "news");
    assert.equal(get("qualitySelect").value, "ultra");
    assert.equal(get("genreSearch").value, "noticias");
    assert(get("tagSelect").children.some(o => o.value === "news" && o.textContent === "News"));
    assert.equal(get("resultsList").children.length, 50);
    assert.equal(get("resultsStatus").textContent, "50 stations shown · 0 unavailable · More results available.");
    assert.equal(get("loadMoreBtn").textContent, "Show 50 more stations");
    assert.match(get("resultsList").children[0].children[1].textContent, /Germany/);
    assert.equal(get("playerStateLabel").textContent, "Playing");
    assert.equal(RadioPlayer.getStatus().state, "playing");
    assert.equal(audio.src, data[0].url_resolved);
    assert.equal(audio.volume, 0.04);
    assert.equal(plays, 1);
    assert.equal(requests, requestCount);
    assert.equal(get("favoritesList").children.length, 1);
    assert.equal(get("historyList").children.length, 1);
    await vm.runInContext("loadMoreStations()", context);
    assert.equal(get("resultsList").children.length, 53);
    vm.runInContext('changeLanguage("es")', context);
    assert.equal(get("resultsStatus").textContent, "53 emisoras mostradas · 0 no disponibles.");
    assert.equal(get("playerStateLabel").textContent, "Reproduciendo");
    assert.equal(get("tagSelect").value, "news");
    assert.equal(plays, 1);
    RadioPlayer.stop();
});

test("changing language while loading or failing genres preserves the true filter state", () => {
    const document = languageDocument(), get = id => document.getElementById(id);
    const { context } = fixture(undefined, document);
    vm.runInContext(fs.readFileSync(path.join(js, "ui.js"), "utf8"), context);
    vm.runInContext("RadioUI.init(); RadioUI.setGenreLoading(); RadioUI.setStatus('Consultando el directorio de radios…');", context);
    vm.runInContext('RadioI18n.setLanguage("en"); RadioUI.refreshLanguage()', context);
    assert.equal(get("tagSelect").disabled, true);
    assert.equal(get("genreStatus").textContent, "Loading available genres…");
    assert.equal(get("resultsStatus").textContent, "Searching the radio directory…");
    assert.equal(get("genreStatus").hidden, false);
    vm.runInContext("RadioUI.setGenreError()", context);
    assert.equal(get("genreRetryBtn").hidden, false);
    vm.runInContext('RadioI18n.setLanguage("es"); RadioUI.refreshLanguage()', context);
    assert.equal(get("tagSelect").disabled, false);
    assert.equal(get("genreRetryBtn").hidden, false);
    assert.equal(get("genreStatus").textContent, "No se pudieron cargar los géneros. Puedes buscar todas las emisoras.");
    assert.equal(get("resultsStatus").textContent, "Consultando el directorio de radios…");
});
