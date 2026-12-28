/**
 * Promtale — Huzurlu Arka Plan Sesleri (Web Audio API)
 * Sert ve tiz frekanslardan arındırılmış, yumuşak, dingin ortam sesleri:
 * - Huzurlu Ambient Piyano (pentatonik yumuşak notalar + sıcak eko)
 * - Sakin Deniz Dalgaları (yavaş nefes alan derin dalga)
 * - Meditasyon & Sıcak Harmoni (saf sinüs akorları)
 * - Pencere Ardından Yağmur (yumuşak, boğuk yağmur uğultusu)
 * - Kullanıcının kendi ses dosyası (.mp3/.wav)
 */

window.AmbientAudio = (() => {
  let ctx = null;
  let masterGain = null;
  let mixDest = null;
  let activeNodes = [];
  let activeTimers = [];
  let customAudioEl = null;
  let customSourceNode = null;
  let customObjectUrl = null;

  const state = {
    enabled: false,
    preset: "piano", // "piano" | "ocean" | "meditation" | "rain" | "custom"
    volume: 0.25,
    voiceEffect: "normal" // "normal" | "radio" | "deep" | "bright" | "echo" | "robot"
  };

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = state.enabled ? state.volume : 0;
      masterGain.connect(ctx.destination);
      if (typeof ctx.createMediaStreamDestination === "function") {
        mixDest = ctx.createMediaStreamDestination();
        masterGain.connect(mixDest);
      }
    }
    if (ctx.state === "suspended") {
      ctx.resume();
    }
  }

  function clearActive() {
    activeTimers.forEach((id) => clearInterval(id));
    activeTimers = [];
    activeNodes.forEach((node) => {
      try {
        if (typeof node.stop === "function") node.stop();
      } catch {}
      try {
        node.disconnect();
      } catch {}
    });
    activeNodes = [];
    if (customAudioEl) {
      customAudioEl.pause();
    }
  }

  // Çok yumuşak kahverengi gürültü (tiz cızırtı yok)
  function createWarmNoiseBuffer(seconds = 6) {
    const bufferSize = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.018 * white) / 1.018;
      data[i] = lastOut * 2.2;
    }
    return buffer;
  }

  // 1. Huzurlu Ambient Piyano (Pentatonik notalar + sıcak eko)
  function startPeacefulPiano() {
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 950;

    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.42;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.34;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = 700;

    const outGain = ctx.createGain();
    outGain.gain.value = 0.42;

    lowpass.connect(outGain);
    lowpass.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(feedback);
    feedback.connect(delay);
    delayFilter.connect(outGain);
    outGain.connect(masterGain);

    activeNodes.push(lowpass, delay, feedback, delayFilter, outGain);

    // Sıcak Do Majör / La Minör pentatonik notalar
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    let step = 0;

    const playNote = () => {
      if (!ctx || !state.enabled || state.preset !== "piano") return;
      const now = ctx.currentTime;
      const freq = scale[(step + Math.floor(Math.random() * 2)) % scale.length];
      step++;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const noteGain = ctx.createGain();

      osc1.type = "sine";
      osc1.frequency.setValueAtTime(freq, now);

      osc2.type = "sine";
      osc2.frequency.setValueAtTime(freq * 2, now);

      const harmonicGain = ctx.createGain();
      harmonicGain.gain.value = 0.1;

      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.linearRampToValueAtTime(0.28, now + 0.18);
      noteGain.gain.exponentialRampToValueAtTime(0.0008, now + 4.4);

      osc1.connect(noteGain);
      osc2.connect(harmonicGain);
      harmonicGain.connect(noteGain);
      noteGain.connect(lowpass);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 4.6);
      osc2.stop(now + 4.6);
    };

    playNote();
    const timer = setInterval(playNote, 2400);
    activeTimers.push(timer);
  }

  // 2. Sakin Deniz Dalgaları (Yavaş nefes ritminde derin dalga)
  function startOcean() {
    const src = ctx.createBufferSource();
    src.buffer = createWarmNoiseBuffer(6);
    src.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 260;
    lowpass.Q.value = 0.7;

    const waveGain = ctx.createGain();
    waveGain.gain.value = 0.35;

    // 11 saniyelik yavaş dalga gel-giti
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.09;

    const freqMod = ctx.createGain();
    freqMod.gain.value = 140;
    lfo.connect(freqMod);
    freqMod.connect(lowpass.frequency);

    const ampMod = ctx.createGain();
    ampMod.gain.value = 0.22;
    lfo.connect(ampMod);
    ampMod.connect(waveGain.gain);

    src.connect(lowpass);
    lowpass.connect(waveGain);
    waveGain.connect(masterGain);

    src.start();
    lfo.start();
    activeNodes.push(src, lowpass, waveGain, lfo, freqMod, ampMod);
  }

  // 3. Meditasyon & Sıcak Harmoni (Saf sinüs akorları)
  function startMeditation() {
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 480;

    const padGain = ctx.createGain();
    padGain.gain.value = 0.2;

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.06;
    lfo.connect(lfoGain);
    lfoGain.connect(padGain.gain);

    lowpass.connect(padGain);
    padGain.connect(masterGain);
    lfo.start();
    activeNodes.push(lowpass, padGain, lfo, lfoGain);

    // Sıcak Fmaj9 akoru (saf sinüs, sıfır sertlik)
    const freqs = [174.61, 220.0, 261.63, 329.63];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      osc.detune.value = (idx - 1.5) * 3;
      osc.connect(lowpass);
      osc.start();
      activeNodes.push(osc);
    });
  }

  // 4. Pencere Ardından Yumuşak Yağmur (Boğuk, tizsiz huzurlu yağmur)
  function startSoftRain() {
    const src = ctx.createBufferSource();
    src.buffer = createWarmNoiseBuffer(6);
    src.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 420;
    lowpass.Q.value = 0.5;

    const gain = ctx.createGain();
    gain.gain.value = 0.48;

    src.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(masterGain);
    src.start();
    activeNodes.push(src, lowpass, gain);
  }

  function startCustom() {
    if (!customAudioEl) return;
    if (!customSourceNode) {
      customSourceNode = ctx.createMediaElementSource(customAudioEl);
      customSourceNode.connect(masterGain);
    }
    customAudioEl.loop = true;
    customAudioEl.play().catch(() => {});
  }

  function applyPreset() {
    clearActive();
    if (!state.enabled) return;
    ensureContext();
    masterGain.gain.setTargetAtTime(state.volume, ctx.currentTime, 0.12);

    if (state.preset === "piano") startPeacefulPiano();
    else if (state.preset === "ocean") startOcean();
    else if (state.preset === "meditation") startMeditation();
    else if (state.preset === "rain") startSoftRain();
    else if (state.preset === "custom") startCustom();
  }

  function setEnabled(enabled) {
    state.enabled = Boolean(enabled);
    if (state.enabled) {
      applyPreset();
    } else {
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      }
      clearActive();
    }
    return state.enabled;
  }

  function setPreset(preset) {
    state.preset = preset;
    if (state.enabled) {
      applyPreset();
    }
  }

  function setVolume(vol01) {
    state.volume = Math.max(0, Math.min(1, vol01));
    if (masterGain && ctx && state.enabled) {
      masterGain.gain.setTargetAtTime(state.volume, ctx.currentTime, 0.06);
    }
  }

  function loadCustomFile(file) {
    if (!file) return;
    ensureContext();
    if (customObjectUrl) URL.revokeObjectURL(customObjectUrl);
    customObjectUrl = URL.createObjectURL(file);

    if (!customAudioEl) {
      customAudioEl = new Audio();
      customAudioEl.crossOrigin = "anonymous";
    }
    customAudioEl.src = customObjectUrl;
    state.preset = "custom";
    state.enabled = true;
    applyPreset();
  }

  function setVoiceEffect(effect) {
    state.voiceEffect = effect || "normal";
  }

  /**
   * Mikrofon sesine seçili ses değiştirici efektini uygular.
   */
  function buildVoiceChain(sourceNode, destinationNode) {
    const effect = state.voiceEffect;
    const cleanupNodes = [];

    if (effect === "normal") {
      sourceNode.connect(destinationNode);
      return () => {};
    }

    if (effect === "radio") {
      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = "lowshelf";
      lowShelf.frequency.value = 180;
      lowShelf.gain.value = 6;

      const presence = ctx.createBiquadFilter();
      presence.type = "peaking";
      presence.frequency.value = 3200;
      presence.Q.value = 1.1;
      presence.gain.value = 4;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -22;
      comp.ratio.value = 4;

      sourceNode.connect(lowShelf);
      lowShelf.connect(presence);
      presence.connect(comp);
      comp.connect(destinationNode);
      cleanupNodes.push(lowShelf, presence, comp);
    } else if (effect === "echo") {
      const dry = ctx.createGain();
      dry.gain.value = 0.85;
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.28;
      const fb = ctx.createGain();
      fb.gain.value = 0.34;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1800;
      const wet = ctx.createGain();
      wet.gain.value = 0.35;

      sourceNode.connect(dry);
      dry.connect(destinationNode);
      sourceNode.connect(delay);
      delay.connect(lp);
      lp.connect(fb);
      fb.connect(delay);
      lp.connect(wet);
      wet.connect(destinationNode);
      cleanupNodes.push(dry, delay, fb, lp, wet);
    } else if (effect === "deep" || effect === "bright") {
      // Gerçek zamanlı perde kaydırma (Delay + LFO modülasyonu) + ton şekillendirme
      const delay = ctx.createDelay(0.2);
      delay.delayTime.value = 0.035;
      const lfo = ctx.createOscillator();
      lfo.type = "sawtooth";
      lfo.frequency.value = effect === "deep" ? 5.5 : 8.0;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = effect === "deep" ? 0.012 : -0.009;
      lfo.connect(lfoGain);
      lfoGain.connect(delay.delayTime);
      lfo.start();

      const tone = ctx.createBiquadFilter();
      if (effect === "deep") {
        tone.type = "lowpass";
        tone.frequency.value = 1900;
      } else {
        tone.type = "highshelf";
        tone.frequency.value = 1400;
        tone.gain.value = 5;
      }

      sourceNode.connect(delay);
      delay.connect(tone);
      tone.connect(destinationNode);
      cleanupNodes.push(delay, lfo, lfoGain, tone);
    } else if (effect === "robot") {
      const carrier = ctx.createOscillator();
      carrier.type = "sine";
      carrier.frequency.value = 55;
      const modGain = ctx.createGain();
      modGain.gain.value = 0;
      const carrierAmp = ctx.createGain();
      carrierAmp.gain.value = 0.9;

      sourceNode.connect(modGain);
      carrier.connect(carrierAmp);
      carrierAmp.connect(modGain.gain);
      modGain.connect(destinationNode);
      carrier.start();
      cleanupNodes.push(carrier, modGain, carrierAmp);
    } else {
      sourceNode.connect(destinationNode);
    }

    return () => {
      cleanupNodes.forEach((n) => {
        try {
          if (typeof n.stop === "function") n.stop();
        } catch {}
        try {
          n.disconnect();
        } catch {}
      });
    };
  }

  let monitorCleanup = null;

  function startVoiceMonitor(micStream) {
    stopVoiceMonitor();
    if (!micStream || micStream.getAudioTracks().length === 0) return false;
    ensureContext();
    const micSource = ctx.createMediaStreamSource(new MediaStream(micStream.getAudioTracks()));
    const chainCleanup = buildVoiceChain(micSource, ctx.destination);
    monitorCleanup = () => {
      chainCleanup();
      try {
        micSource.disconnect();
      } catch {}
    };
    return true;
  }

  function stopVoiceMonitor() {
    if (monitorCleanup) {
      monitorCleanup();
      monitorCleanup = null;
    }
  }

  function createMixedRecordingStream(micStream) {
    const micTracks = micStream ? micStream.getAudioTracks() : [];
    const needsProcessing = state.enabled || state.voiceEffect !== "normal" || Boolean(ctx);
    if (!needsProcessing) {
      return { tracks: micTracks, cleanup: () => {} };
    }
    try {
      ensureContext();
      const mixedOut = ctx.createMediaStreamDestination();
      let micSource = null;
      let chainCleanup = () => {};
      if (micTracks.length > 0) {
        micSource = ctx.createMediaStreamSource(new MediaStream(micTracks));
        chainCleanup = buildVoiceChain(micSource, mixedOut);
      }
      masterGain.connect(mixedOut);
      return {
        tracks: mixedOut.stream.getAudioTracks(),
        cleanup: () => {
          try {
            chainCleanup();
            if (micSource) micSource.disconnect();
            masterGain.disconnect(mixedOut);
          } catch {}
        }
      };
    } catch {
      return { tracks: micTracks, cleanup: () => {} };
    }
  }

  return {
    setEnabled,
    setPreset,
    setVolume,
    setVoiceEffect,
    startVoiceMonitor,
    stopVoiceMonitor,
    loadCustomFile,
    createMixedRecordingStream,
    getState: () => ({ ...state })
  };
})();
