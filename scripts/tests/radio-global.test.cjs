const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const js = path.resolve(__dirname, "../../herramientas/radio-global/js");
function fixture(fetch = async () => { throw new Error("Unexpected fetch"); }, document = null) {
    const values = new Map();
    const context = vm.createContext({
        console, URL, URLSearchParams, AbortController, fetch, setTimeout, clearTimeout, document,
        localStorage: {
            getItem: key => values.get(key) ?? null,
            setItem: (key, value) => values.set(key, value)
        }
    });
    for (const file of ["config", "storage", "api", "player"]) {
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
        if (url.startsWith("https://de2.api.radio-browser.info")) return response([station("a")]);
        throw new Error("unexpected URL");
    });
    const result = await RadioAPI.searchByCountry("CL", "ultra");
    assert.equal(result.length, 1);
    assert.match(calls[0], /hidebroken=false/);
    assert.match(calls[0], /bitrateMax=32/);
    assert.match(calls[0], /countrycode=CL/);
    await RadioAPI.getStationsByIds(["abc", "abc"]);
    assert.match(calls.at(-1), /^https:\/\/de2\.api\.radio-browser\.info\/json\/stations\/byuuid\?uuids=abc$/);
    assert.equal(calls.length, 4);
    assert.equal(CONFIG.MAX_RESULTS, 50);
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
    assert.match(elements.get("resultsStatus").textContent, /4 emisoras encontradas · 2 no disponibles/);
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
