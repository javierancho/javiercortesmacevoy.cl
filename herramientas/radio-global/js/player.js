"use strict";

/* Solo se conecta al stream elegido expresamente por el usuario. */
const RadioPlayer = (() => {
    let audio = null;
    let currentStation = null;
    let state = "idle";
    let reason = "";
    let notify = () => {};
    let generation = 0;
    let timeout = null;
    let cancelPending = null;

    function getStatus() {
        return { state, reason, isPlaying: state === "playing", hasStation: Boolean(currentStation), station: currentStation };
    }

    function publish(next, message = "") {
        state = next;
        reason = message;
        notify(getStatus());
    }

    function invalidate() {
        generation++;
        clearTimeout(timeout);
        timeout = null;
        if (cancelPending) cancelPending();
        cancelPending = null;
    }

    function clearSource() {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
    }

    function mediaReason() {
        if (audio.error?.code === 2) return "Error de red o servidor de audio";
        if (audio.error?.code === 3) return "El navegador no puede decodificar la transmisión";
        if (audio.error?.code === 4) return "Formato, enlace o transmisión incompatible";
        return "No se pudo establecer la conexión de audio";
    }

    function fail(message) {
        invalidate();
        // Ignore events triggered while clearing the failed media source.
        state = "unavailable";
        clearSource();
        publish("unavailable", message);
    }

    function init(audioElement, listener) {
        audio = audioElement;
        notify = typeof listener === "function" ? listener : () => {};
        if (!audio) return;
        audio.volume = CONFIG.DEFAULT_VOLUME;
        audio.preload = "none";
        audio.addEventListener("error", () => {
            if (currentStation && ["loading", "playing", "buffering"].includes(state)) {
                fail(mediaReason());
            }
        });
        const started = () => {
            if (state === "buffering") {
                clearTimeout(timeout);
                timeout = null;
                publish("playing");
            }
        };
        audio.addEventListener("playing", started);
        const buffering = () => {
            if (state !== "playing") return;
            const id = generation;
            publish("buffering", "Esperando señal de audio");
            timeout = setTimeout(() => {
                if (generation === id && state === "buffering") fail("La señal dejó de responder");
            }, CONFIG.PLAYBACK_TIMEOUT);
        };
        audio.addEventListener("waiting", buffering);
        audio.addEventListener("stalled", buffering);
    }

    async function start(station, replace) {
        if (!audio || !station) return false;
        const url = RadioAPI.streamUrl(station);
        if (!url) return false;
        invalidate();
        const id = generation;
        if (replace) {
            state = "idle";
            clearSource();
            currentStation = station;
            audio.src = url;
        }
        publish("loading", "Conectando a la emisora…");
        try {
            // No se consulta la red antes de play(): conserva el gesto de usuario en iOS.
            const playback = audio.play();
            const interruption = new Promise(resolve => { cancelPending = () => resolve(false); });
            const deadline = new Promise(resolve => {
                timeout = setTimeout(() => {
                    if (generation === id) fail("La emisora no respondió en 12 segundos");
                    resolve(false);
                }, CONFIG.PLAYBACK_TIMEOUT);
            });
            const result = await Promise.race([Promise.resolve(playback).then(() => true), interruption, deadline]);
            if (id !== generation || !result) return false;
            clearTimeout(timeout);
            timeout = null;
            cancelPending = null;
            publish("playing");
            return true;
        } catch (error) {
            if (id !== generation) return false;
            if (error?.name === "NotAllowedError" || error?.name === "AbortError") {
                invalidate();
                publish("paused", "La reproducción requiere otra pulsación");
            } else {
                fail(error?.name === "NotSupportedError" ? "Formato o enlace incompatible con el navegador" : mediaReason());
            }
            return false;
        }
    }

    const playStation = station => start(station, true);
    function play() {
        if (!currentStation) return Promise.resolve(false);
        return start(currentStation, !audio.getAttribute("src"));
    }
    function pause() {
        if (!audio || !currentStation) return;
        invalidate();
        state = "paused";
        audio.pause();
        publish("paused");
    }
    function stop() {
        if (!audio) return;
        invalidate();
        state = "idle";
        currentStation = null;
        clearSource();
        publish("idle");
    }
    // Curva cuadrática: amplía el recorrido disponible para ajustes de fondo.
    function volumeFromSlider(position) {
        const value = Number(position);
        if (!Number.isFinite(value)) return NaN;
        const level = Math.min(1, Math.max(0, value));
        return level * level;
    }
    function setVolume(value) {
        if (!audio || !Number.isFinite(Number(value))) return;
        const level = Math.min(1, Math.max(0, Number(value)));
        audio.volume = level;
        audio.muted = level === 0;
    }
    return {
        init, playStation, play, pause, stop, setVolume, volumeFromSlider,
        getCurrentStation: () => currentStation, getStatus
    };
})();
