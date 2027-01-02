// 18 — 3D VRM Tour Guide for Korea & Japan 3D Trip Map
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";

(function () {
  "use strict";
  if (window.__kjTourGuide) return;

  const STORAGE_KEY = "kj_tour_guide_v1";
  const VRM_URL = "assets/guide/18.vrm";
  const GREETING = "Hey babe, it's 18. Tap a pin... I'll tell you everything. Don't make me wait.";
  const POUT = "Hello? You forgot about me already?";

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          visible: parsed.visible !== false,
          muted: !!parsed.muted,
          minimized: !!parsed.minimized
        };
      }
    } catch {}
    return { visible: true, muted: false, minimized: false };
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }

  const state = loadSettings();

  // Inject CSS
  const style = document.createElement("style");
  style.textContent = `
    .kjg-wrap {
      position: absolute;
      left: 10px;
      bottom: 60px;
      z-index: 34;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 6px;
      pointer-events: none;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #EEF4FF;
    }
    .kjg-wrap.kjg-hidden { display: none !important; }
    .kjg-bubble {
      pointer-events: auto;
      max-width: 245px;
      padding: 8px 11px;
      border-radius: 14px 14px 14px 4px;
      background: rgba(7, 11, 26, 0.94);
      border: 1px solid rgba(255, 122, 229, 0.58);
      box-shadow: 0 8px 26px rgba(0, 0, 0, 0.58), 0 0 18px rgba(255, 122, 229, 0.16);
      font-size: 12px;
      line-height: 1.4;
      color: #F5F7FF;
      opacity: 0;
      transform: translateY(6px);
      transition: opacity 0.22s ease, transform 0.22s ease;
      display: none;
    }
    .kjg-bubble.on {
      display: block;
      opacity: 1;
      transform: translateY(0);
    }
    .kjg-bubble-hdr {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 10.5px;
      font-weight: 700;
      color: #FF8CEB;
      margin-bottom: 3px;
      letter-spacing: 0.02em;
    }
    .kjg-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #FF7AE5;
      box-shadow: 0 0 8px #FF7AE5;
      display: inline-block;
      animation: kjgPulse 1s infinite ease-in-out;
    }
    @keyframes kjgPulse {
      0%, 100% { transform: scale(0.85); opacity: 0.65; }
      50% { transform: scale(1.2); opacity: 1; }
    }
    .kjg-card {
      pointer-events: auto;
      width: 268px;
      height: 368px;
      border-radius: 16px;
      background: radial-gradient(circle at 50% 35%, rgba(40, 24, 68, 0.86), rgba(7, 10, 24, 0.92));
      border: 1.5px solid rgba(255, 122, 229, 0.52);
      box-shadow: 0 12px 34px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.12);
      overflow: hidden;
      position: relative;
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      touch-action: manipulation;
    }
    .kjg-card.kjg-min {
      width: auto;
      height: auto;
      border-radius: 999px;
      background: rgba(7, 11, 26, 0.94);
    }
    .kjg-topbar {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      z-index: 4;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 8px;
      background: linear-gradient(180deg, rgba(6, 9, 22, 0.82) 0%, rgba(6, 9, 22, 0) 100%);
      gap: 6px;
    }
    .kjg-card.kjg-min .kjg-topbar {
      position: static;
      background: none;
      padding: 5px 8px 5px 11px;
    }
    .kjg-title {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: 11.5px;
      font-weight: 800;
      color: #FFD6F7;
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.7);
      white-space: nowrap;
      user-select: none;
    }
    .kjg-badge {
      font-size: 9.5px;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 999px;
      background: rgba(255, 122, 229, 0.22);
      border: 1px solid rgba(255, 122, 229, 0.5);
      color: #FFB8F3;
    }
    .kjg-btns {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .kjg-icon-btn {
      width: 26px;
      height: 26px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(9, 14, 32, 0.85);
      color: #EEF4FF;
      font-size: 12px;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      touch-action: manipulation;
    }
    .kjg-icon-btn:hover {
      border-color: rgba(255, 122, 229, 0.75);
      color: #FFB8F3;
    }
    .kjg-icon-btn.muted {
      border-color: rgba(255, 107, 107, 0.65);
      color: #FF8E8E;
    }
    .kjg-stage {
      width: 100%;
      height: 100%;
      position: relative;
      cursor: pointer;
    }
    .kjg-card.kjg-min .kjg-stage {
      display: none;
    }
    .kjg-stage canvas {
      width: 100% !important;
      height: 100% !important;
      display: block;
    }
    .kjg-status {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      font-size: 11.5px;
      color: rgba(235, 225, 255, 0.86);
      background: rgba(8, 10, 24, 0.55);
      pointer-events: none;
      text-align: center;
      padding: 12px;
    }
    .kjg-status.done { display: none; }
    .kjg-spinner {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      border: 2.5px solid rgba(255, 122, 229, 0.25);
      border-top-color: #FF7AE5;
      animation: kjgSpin 0.85s linear infinite;
    }
    @keyframes kjgSpin { to { transform: rotate(360deg); } }

    @media (max-width: 720px) {
      .kjg-wrap {
        left: 8px;
        bottom: 102px;
      }
      .kjg-card {
        width: 118px;
        height: 162px;
        border-radius: 14px;
      }
      .kjg-bubble {
        max-width: 210px;
        font-size: 11px;
        padding: 7px 9px;
      }
      .kjg-badge { display: none; }
      .kjg-icon-btn {
        width: 24px;
        height: 24px;
        font-size: 11px;
      }
    }
  `;
  document.head.appendChild(style);

  // Build stylized Walther PPK + thigh holster in three.js
  function createPpkHolster() {
    const group = new THREE.Group();
    group.name = "WaltherPPKHolster";

    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x18161d,
      roughness: 0.72,
      metalness: 0.12
    });
    const buckleMat = new THREE.MeshStandardMaterial({
      color: 0xb8b2c4,
      roughness: 0.3,
      metalness: 0.85
    });
    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: 0x3b404e,
      roughness: 0.34,
      metalness: 0.82
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x15171d,
      roughness: 0.45,
      metalness: 0.75
    });
    const gripMat = new THREE.MeshStandardMaterial({
      color: 0x5c3724,
      roughness: 0.65,
      metalness: 0.08
    });

    // Thigh strap wrapping around the upper thigh
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.086, 0.011, 8, 28),
      leatherMat
    );
    strap.rotation.x = Math.PI / 2;
    strap.scale.set(1.0, 1.0, 0.55);
    group.add(strap);

    // Second lower garter strap for sleek tactical look
    const strap2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.083, 0.006, 6, 24),
      leatherMat
    );
    strap2.rotation.x = Math.PI / 2;
    strap2.position.y = -0.032;
    strap2.scale.set(1.0, 1.0, 0.5);
    group.add(strap2);

    // Holster assembly on outer side of right thigh (-X in VRM 0.0 raw or +X depending on bone)
    const holster = new THREE.Group();
    holster.position.set(0.094, -0.01, -0.012);
    holster.rotation.set(0.12, -0.22, -0.08);
    holster.scale.setScalar(1.18);
    group.add(holster);

    // Holster pouch
    const pouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.088, 0.044),
      leatherMat
    );
    pouch.position.set(0, -0.01, 0);
    holster.add(pouch);

    // Retention strap + silver snap buckle
    const retStrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.013, 0.048),
      leatherMat
    );
    retStrap.position.set(0, 0.022, 0.002);
    holster.add(retStrap);

    const snap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 12),
      buckleMat
    );
    snap.rotation.z = Math.PI / 2;
    snap.position.set(0.015, 0.022, -0.008);
    holster.add(snap);

    // Walther PPK pistol nested in the holster (barrel down, grip protruding cleanly)
    const ppk = new THREE.Group();
    ppk.position.set(0.004, 0.018, -0.002);
    holster.add(ppk);

    // Slide (sleek compact PPK profile)
    const slide = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.092, 0.025),
      gunmetalMat
    );
    slide.position.set(0, -0.008, 0.002);
    ppk.add(slide);

    // Rounded top of slide
    const slideTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.09, 10),
      gunmetalMat
    );
    slideTop.position.set(0, -0.008, 0.012);
    ppk.add(slideTop);

    // Short muzzle/barrel tip
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.018, 10),
      darkMetalMat
    );
    barrel.position.set(0, -0.056, 0.006);
    ppk.add(barrel);

    // Angled compact PPK grip sticking out above holster
    const grip = new THREE.Mesh(
      new THREE.BoxGeometry(0.017, 0.058, 0.028),
      gripMat
    );
    grip.position.set(0, 0.044, -0.02);
    grip.rotation.x = 0.34;
    ppk.add(grip);

    // Magazine pinky-rest extension (classic PPK signature!)
    const magRest = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.012, 0.032),
      darkMetalMat
    );
    magRest.position.set(0, 0.072, -0.031);
    magRest.rotation.x = 0.34;
    ppk.add(magRest);

    // Trigger guard
    const guard = new THREE.Mesh(
      new THREE.TorusGeometry(0.011, 0.0024, 6, 12),
      darkMetalMat
    );
    guard.rotation.y = Math.PI / 2;
    guard.position.set(0, 0.014, -0.014);
    ppk.add(guard);

    group.userData.ppk = ppk;
    return group;
  }

  function createPpkPistol() {
    const gunmetalMat = new THREE.MeshStandardMaterial({ color: 0x3b404e, roughness: 0.32, metalness: 0.85 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x15171d, roughness: 0.45, metalness: 0.78 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x5c3724, roughness: 0.62, metalness: 0.1 });
    const ppk = new THREE.Group();
    ppk.name = "WaltherPPKHand";
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.092, 0.025), gunmetalMat);
    slide.position.set(0, -0.008, 0.002);
    ppk.add(slide);
    const slideTop = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.09, 10), gunmetalMat);
    slideTop.position.set(0, -0.008, 0.012);
    ppk.add(slideTop);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.018, 10), darkMetalMat);
    barrel.position.set(0, -0.056, 0.006);
    ppk.add(barrel);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.058, 0.028), gripMat);
    grip.position.set(0, 0.044, -0.02);
    grip.rotation.x = 0.34;
    ppk.add(grip);
    const magRest = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.012, 0.032), darkMetalMat);
    magRest.position.set(0, 0.072, -0.031);
    magRest.rotation.x = 0.34;
    ppk.add(magRest);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0024, 6, 12), darkMetalMat);
    guard.rotation.y = Math.PI / 2;
    guard.position.set(0, 0.014, -0.014);
    ppk.add(guard);
    ppk.scale.setScalar(1.15);
    return ppk;
  }

  // Speech & Lip-sync controller.
  // Primary: pre-recorded Kokoro neural-voice clips (assets/guide/voice/*.mp3, see manifest.json),
  // played through Web Audio with real-time amplitude lip-sync.
  // Fallback: browser speechSynthesis, only if a clip is missing or cannot be decoded.
  const VOICE_BASE = "assets/guide/voice/";

  const speech = {
    unlocked: false,
    speaking: false,
    voice: null,
    targetVowel: "aa",
    vowelStrength: 0,
    nextFlapAt: 0,
    fallbackEndTimer: null,
    bubbleHideTimer: null,
    pendingGreeting: false,
    lastSpokenText: "",
    speakCount: 0,
    // recorded-audio state
    token: 0,
    mode: null,            // "clip" | "tts" | null
    ctx: null,
    analyser: null,
    gain: null,
    sources: [],
    manifest: null,
    manifestPromise: null,
    buffers: new Map(),
    level: 0,
    clipsPlayed: 0,
    lastClips: [],
    pending: null          // queued utterance while audio is locked (before first gesture)
  };

  function pickVoice() {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    const enUS = voices.filter((x) => /^en[-_]US/i.test(x.lang));
    const enAll = voices.filter((x) => /^en/i.test(x.lang));
    const checks = [
      (list) => list.find((x) => /samantha.*(enhanced|premium)/i.test(x.name)),
      (list) => list.find((x) => /samantha/i.test(x.name)),
      (list) => list.find((x) => /(ava|zoe|allison|nicky|susan|victoria).*(enhanced|premium)/i.test(x.name)),
      (list) => list.find((x) => /microsoft aria online \(natural\)/i.test(x.name)),
      (list) => list.find((x) => /microsoft jenny online \(natural\)/i.test(x.name)),
      (list) => list.find((x) => /google us english/i.test(x.name)),
      (list) => list.find((x) => /(aria|jenny|zira|ava|zoe|victoria|karen|moira|female)/i.test(x.name))
    ];
    for (const fn of checks) {
      const hit = fn(enUS) || fn(enAll);
      if (hit) return hit;
    }
    return enUS[0] || enAll[0] || voices[0];
  }

  if ("speechSynthesis" in window) {
    speech.voice = pickVoice();
    window.speechSynthesis.onvoiceschanged = () => {
      speech.voice = pickVoice();
    };
  }

  function vowelForWord(word) {
    const w = (word || "").toLowerCase();
    if (/[ou]/.test(w) && /oo|ou|oh|ow/.test(w)) return "ou";
    if (/a/.test(w)) return "aa";
    if (/o/.test(w)) return "oh";
    if (/e/.test(w)) return "ee";
    if (/i|y/.test(w)) return "ih";
    if (/u/.test(w)) return "ou";
    return "aa";
  }

  function showBubble(text, autoHideMs) {
    if (!ui.bubble || !ui.bubbleText) return;
    clearTimeout(speech.bubbleHideTimer);
    ui.bubbleText.textContent = text;
    ui.bubble.classList.add("on");
    if (autoHideMs) {
      speech.bubbleHideTimer = setTimeout(() => {
        if (!speech.speaking) ui.bubble.classList.remove("on");
      }, autoHideMs);
    }
  }

  function hideBubbleLater(ms) {
    clearTimeout(speech.bubbleHideTimer);
    speech.bubbleHideTimer = setTimeout(() => {
      if (!speech.speaking && ui.bubble) ui.bubble.classList.remove("on");
    }, ms);
  }

  // ---- recorded clips -------------------------------------------------
  function ensureAudioCtx() {
    if (speech.ctx) return speech.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      const ctx = new AC();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.35;
      const gain = ctx.createGain();
      gain.gain.value = state.muted ? 0 : 1;
      analyser.connect(gain);
      gain.connect(ctx.destination);
      speech.ctx = ctx;
      speech.analyser = analyser;
      speech.gain = gain;
      speech.timeData = new Uint8Array(analyser.fftSize);
    } catch {
      return null;
    }
    return speech.ctx;
  }

  function loadManifest() {
    if (speech.manifestPromise) return speech.manifestPromise;
    speech.manifestPromise = fetch(VOICE_BASE + "manifest.json", { cache: "force-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => { speech.manifest = m; return m; })
      .catch(() => null);
    return speech.manifestPromise;
  }

  function loadClip(file) {
    if (speech.buffers.has(file)) return speech.buffers.get(file);
    const ctx = ensureAudioCtx();
    const p = fetch(VOICE_BASE + file)
      .then((r) => { if (!r.ok) throw new Error("clip " + r.status); return r.arrayBuffer(); })
      .then((ab) => new Promise((resolve, reject) => {
        const ret = ctx.decodeAudioData(ab, resolve, reject);
        if (ret && ret.then) ret.then(resolve, reject);
      }))
      .catch((e) => { speech.buffers.delete(file); throw e; });
    speech.buffers.set(file, p);
    return p;
  }

  function stopClips() {
    for (const src of speech.sources) {
      try { src.onended = null; src.stop(); } catch {}
      try { src.disconnect(); } catch {}
    }
    speech.sources = [];
    speech.level = 0;
  }

  function stopSpeaking(keepBubble) {
    speech.token++;
    clearTimeout(speech.fallbackEndTimer);
    stopClips();
    speech.speaking = false;
    speech.mode = null;
    speech.vowelStrength = 0;
    speech.pending = null;
    try {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    } catch {}
    if (!keepBubble && ui.bubble) hideBubbleLater(2400);
  }

  function finishSpeech(token) {
    if (token !== speech.token) return;
    const wasPin = speech.currentKind === "pin";
    speech.currentKind = null;
    clearTimeout(speech.fallbackEndTimer);
    stopClips();
    speech.speaking = false;
    speech.mode = null;
    speech.vowelStrength = 0;
    hideBubbleLater(3200);
    if (wasPin && state.visible && !state.minimized && gl.loaded) {
      anim.pinsFinished++;
      if (anim.reaction === "foodCheer") {
        // keep the food jump/clap
      } else if (anim.pinsFinished % 3 === 0) {
        triggerBlowKiss(2.5);
      } else if (anim.pinsFinished % 2 === 0) {
        triggerPpkTwirl();
      }
    }
  }

  // keys: manifest clip keys to play in order, e.g. ["lead2", "pin:marque"]
  async function playClips(keys, token, fallbackText) {
    const manifest = await loadManifest();
    if (token !== speech.token) return;
    const ctx = ensureAudioCtx();
    if (!manifest || !ctx) return speakTTS(fallbackText, token);
    const files = [];
    for (const k of keys) {
      const key = manifest.pins && manifest.pins[k] ? manifest.pins[k] : k;
      const clip = manifest.clips && manifest.clips[key];
      if (!clip) {
        if (String(k).indexOf("lead") === 0) continue; // lead-in optional
        return speakTTS(fallbackText, token);
      }
      files.push(clip.file);
    }
    if (!files.length) return speakTTS(fallbackText, token);
    let buffers;
    try {
      buffers = await Promise.all(files.map(loadClip));
    } catch {
      if (token === speech.token) speakTTS(fallbackText, token);
      return;
    }
    if (token !== speech.token) return;
    if (ctx.state !== "running") {
      try { await ctx.resume(); } catch {}
    }
    if (token !== speech.token) return;
    if (ctx.state !== "running") {
      // Still locked (no user gesture yet): keep caption + gentle mouth motion, play on first gesture.
      speech.pending = { keys, fallbackText, token };
      const estMs = buffers.reduce((a, b) => a + b.duration, 0) * 1000 + 400;
      clearTimeout(speech.fallbackEndTimer);
      speech.fallbackEndTimer = setTimeout(() => finishSpeech(token), estMs);
      return;
    }
    clearTimeout(speech.fallbackEndTimer);
    speech.mode = "clip";
    speech.lastClips = files.slice();
    let when = ctx.currentTime + 0.03;
    buffers.forEach((buf, i) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(speech.analyser);
      if (i === buffers.length - 1) src.onended = () => finishSpeech(token);
      src.start(when);
      when += buf.duration + 0.18;
      speech.sources.push(src);
      speech.clipsPlayed++;
    });
  }

  // opts: { wave, clips: [manifest keys] }
  function speak(text, opts = {}) {
    if (!text) return;
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return;
    speech.lastSpokenText = clean;
    speech.speakCount++;

    stopSpeaking(true);
    const token = speech.token;

    const caption = clean.length > 210 ? clean.slice(0, 207) + "\u2026" : clean;
    showBubble(caption, 0);
    if (opts.kiss) triggerBlowKiss(2.6);
    else if (opts.wave) triggerWave(2.6);

    speech.speaking = true;
    speech.currentKind = opts.kind || null;
    speech.targetVowel = "aa";
    anim.lastInteractionAt = Date.now();
    speech.vowelStrength = 0.5;

    if (opts.clips && opts.clips.length) {
      speech.mode = "clip";
      playClips(opts.clips, token, clean);
      return;
    }
    speakTTS(clean, token);
  }

  function speakTTS(clean, token) {
    if (token !== speech.token) return;
    speech.mode = "tts";
    const estMs = Math.max(2200, Math.min(14000, clean.length * 64));
    clearTimeout(speech.fallbackEndTimer);
    speech.fallbackEndTimer = setTimeout(() => finishSpeech(token), estMs);
    if (state.muted || !("speechSynthesis" in window)) return;
    try {
      const utt = new SpeechSynthesisUtterance(clean);
      const voice = speech.voice || pickVoice();
      if (voice) utt.voice = voice;
      utt.lang = "en-US";
      utt.rate = 0.92;
      utt.pitch = 0.9;
      utt.onboundary = (ev) => {
        if (!speech.speaking) return;
        const slice = clean.slice(ev.charIndex || 0, (ev.charIndex || 0) + (ev.charLength || 8));
        speech.targetVowel = vowelForWord(slice);
        speech.vowelStrength = 0.65 + Math.random() * 0.3;
      };
      utt.onend = () => finishSpeech(token);
      window.speechSynthesis.speak(utt);
    } catch {}
  }

  // Unlock audio on first user interaction (required by iOS Safari)
  function unlockSpeech() {
    const ctx = ensureAudioCtx();
    if (ctx && ctx.state !== "running") {
      try {
        ctx.resume();
        // iOS: play a silent buffer inside the gesture to fully unlock
        const b = ctx.createBuffer(1, 1, 22050);
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
      } catch {}
    }
    if (speech.unlocked) return;
    speech.unlocked = true;
    try {
      if ("speechSynthesis" in window) {
        const u = new SpeechSynthesisUtterance("");
        u.volume = 0;
        window.speechSynthesis.speak(u);
      }
    } catch {}
    if (speech.pending && speech.pending.token === speech.token && state.visible) {
      const p = speech.pending;
      speech.pending = null;
      playClips(p.keys, p.token, p.fallbackText);
    }
  }
  ["pointerdown", "touchstart", "touchend", "click", "keydown"].forEach((evt) => {
    window.addEventListener(evt, unlockSpeech, { passive: true, capture: true });
  });

  // UI refs
  const ui = {
    wrap: null,
    bubble: null,
    bubbleText: null,
    card: null,
    stage: null,
    status: null,
    muteBtn: null,
    minBtn: null,
    chipBtn: null
  };

  // Three.js / VRM state
  const gl = {
    initialized: false,
    loading: false,
    loaded: false,
    error: null,
    renderer: null,
    scene: null,
    camera: null,
    vrm: null,
    clock: new THREE.Clock(),
    rafId: null,
    waveTimer: 0,
    greeted: false,
    blinkTimer: 2.2,
    blinkPhase: 0,
    blinking: false,
    holster: null,
    mouthValues: { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 },
    frameCount: 0
  };

  function triggerWave(duration = 2.6) {
    gl.waveTimer = Math.max(gl.waveTimer, duration);
  }

  function triggerBlowKiss(duration = 2.6) {
    gl.waveTimer = 0;
    startReaction("blowKiss", duration);
  }

  function triggerDance(duration = 5.2) {
    gl.waveTimer = 0;
    startReaction("dance", duration);
  }

  function applyVisibilityAndState() {
    if (ui.wrap) {
      ui.wrap.classList.toggle("kjg-hidden", !state.visible);
    }
    if (ui.card) {
      ui.card.classList.toggle("kjg-min", state.minimized);
    }
    if (ui.muteBtn) {
      ui.muteBtn.textContent = state.muted ? "🔇" : "🔊";
      ui.muteBtn.title = state.muted ? "Unmute 18" : "Mute 18";
      ui.muteBtn.setAttribute("aria-label", state.muted ? "Unmute tour guide" : "Mute tour guide");
      ui.muteBtn.classList.toggle("muted", state.muted);
    }
    if (ui.minBtn) {
      ui.minBtn.textContent = state.minimized ? "+" : "–";
      ui.minBtn.title = state.minimized ? "Expand 18" : "Minimize 18";
      ui.minBtn.setAttribute("aria-label", state.minimized ? "Expand tour guide" : "Minimize tour guide");
    }
    if (ui.chipBtn) {
      ui.chipBtn.setAttribute("aria-pressed", String(state.visible));
      styleFilterChip(ui.chipBtn, state.visible);
    }
    if (!state.visible) {
      stopSpeaking(false);
    } else if (!state.minimized) {
      if (!gl.initialized && !gl.loading) startLazyLoad();
      resizeRenderer();
      ensureLoop();
    }
    saveSettings();
  }

  function styleFilterChip(btn, active) {
    const color = "#FF7AE5";
    btn.style.cssText = [
      "padding:6px 11px",
      "border-radius:999px",
      "font-size:12px",
      "font-weight:700",
      "cursor:pointer",
      "white-space:nowrap",
      "flex-shrink:0",
      "transition:all 0.15s ease",
      "touch-action:pan-x",
      active
        ? `border:1px solid ${color};background:rgba(255,122,229,0.22);color:#FFF0FC;box-shadow:0 0 12px rgba(255,122,229,0.32)`
        : "border:1px solid rgba(255,255,255,0.18);background:rgba(13,18,38,0.75);color:rgba(218,228,255,0.72);box-shadow:none"
    ].join(";");
  }

  function injectFilterChip() {
    const row = document.querySelector('[data-hscroll-row="filters"]');
    if (!row) return;
    let btn = row.querySelector('[data-tour-guide-chip="true"]');
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-tour-guide-chip", "true");
      btn.textContent = "✨ Tour Guide";
      btn.addEventListener("click", () => {
        state.visible = !state.visible;
        if (state.visible && state.minimized) state.minimized = false;
        applyVisibilityAndState();
      });
      row.appendChild(btn);
    }
    ui.chipBtn = btn;
    btn.setAttribute("aria-pressed", String(state.visible));
    styleFilterChip(btn, state.visible);
  }

  function mountUI(vp) {
    if (ui.wrap && ui.wrap.isConnected) return;

    const wrap = document.createElement("div");
    wrap.className = "kjg-wrap";
    wrap.setAttribute("data-tour-guide", "true");

    // Stop map drag/zoom when interacting with guide
    ["pointerdown", "wheel", "touchstart"].forEach((ev) => {
      wrap.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    });

    const bubble = document.createElement("div");
    bubble.className = "kjg-bubble";
    bubble.setAttribute("data-tour-guide-bubble", "true");
    bubble.innerHTML = '<div class="kjg-bubble-hdr"><span class="kjg-dot"></span><span>18 · Tour Guide</span></div><div class="kjg-bubble-text"></div>';
    wrap.appendChild(bubble);

    const card = document.createElement("div");
    card.className = "kjg-card";
    wrap.appendChild(card);

    const topbar = document.createElement("div");
    topbar.className = "kjg-topbar";
    card.appendChild(topbar);

    const title = document.createElement("div");
    title.className = "kjg-title";
    title.innerHTML = '<span>✨ 18</span><span class="kjg-badge">Guide</span>';
    topbar.appendChild(title);

    const btns = document.createElement("div");
    btns.className = "kjg-btns";
    topbar.appendChild(btns);

    const muteBtn = document.createElement("button");
    muteBtn.type = "button";
    muteBtn.className = "kjg-icon-btn";
    muteBtn.setAttribute("data-tour-guide-mute", "true");
    muteBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.muted = !state.muted;
      if (speech.gain) speech.gain.gain.value = state.muted ? 0 : 1;
      if (state.muted) { try { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); } catch {} }
      applyVisibilityAndState();
    });
    btns.appendChild(muteBtn);

    const minBtn = document.createElement("button");
    minBtn.type = "button";
    minBtn.className = "kjg-icon-btn";
    minBtn.setAttribute("data-tour-guide-min", "true");
    minBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.minimized = !state.minimized;
      applyVisibilityAndState();
    });
    btns.appendChild(minBtn);

    const stage = document.createElement("div");
    stage.className = "kjg-stage";
    stage.title = "Tap 18 to say hi";
    stage.addEventListener("click", () => {
      if (gl.loaded) reactToTap();
    });
    card.appendChild(stage);

    const status = document.createElement("div");
    status.className = "kjg-status";
    status.innerHTML = '<div class="kjg-spinner"></div><div>Summoning 18…</div>';
    stage.appendChild(status);

    vp.appendChild(wrap);

    ui.wrap = wrap;
    ui.bubble = bubble;
    ui.bubbleText = bubble.querySelector(".kjg-bubble-text");
    ui.card = card;
    ui.stage = stage;
    ui.status = status;
    ui.muteBtn = muteBtn;
    ui.minBtn = minBtn;

    applyVisibilityAndState();
  }

  function resizeRenderer() {
    if (!gl.renderer || !gl.camera || !ui.stage) return;
    const w = ui.stage.clientWidth || 212;
    const h = ui.stage.clientHeight || 292;
    gl.camera.aspect = w / h;
    gl.camera.updateProjectionMatrix();
    gl.renderer.setSize(w, h, false);
  }

  function initThreeAndLoadVRM() {
    if (gl.initialized || gl.loading || !ui.stage) return;
    gl.loading = true;

    try {
      const w = ui.stage.clientWidth || 212;
      const h = ui.stage.clientHeight || 292;

      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
      const isMobile = window.innerWidth <= 720;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
      renderer.setSize(w, h, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      ui.stage.appendChild(renderer.domElement);

      const scene = new THREE.Scene();

      const camera = new THREE.PerspectiveCamera(27, w / h, 0.1, 20);
      camera.position.set(0, 1.18, 2.35);
      camera.lookAt(0, 1.08, 0);

      // Soft studio lighting + subtle pink/cyan rim lights matching map palette
      const hemi = new THREE.HemisphereLight(0xfff5ff, 0x262040, 1.15);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
      keyLight.position.set(1.2, 2.2, 2.4);
      scene.add(keyLight);

      const rimPink = new THREE.DirectionalLight(0xff7ae5, 0.55);
      rimPink.position.set(-1.6, 1.6, -1.2);
      scene.add(rimPink);

      const rimCyan = new THREE.DirectionalLight(0x5ae8ff, 0.4);
      rimCyan.position.set(1.5, 1.0, -1.4);
      scene.add(rimCyan);

      gl.renderer = renderer;
      gl.scene = scene;
      gl.camera = camera;
      gl.initialized = true;

      const loader = new GLTFLoader();
      loader.register((parser) => new VRMLoaderPlugin(parser));

      loader.load(
        VRM_URL,
        (gltf) => {
          const vrm = gltf.userData.vrm;
          if (!vrm) {
            gl.error = "VRM data missing";
            if (ui.status) ui.status.innerHTML = "<div>Couldn't load 18</div>";
            return;
          }

          VRMUtils.removeUnnecessaryVertices(gltf.scene);
          VRMUtils.combineSkeletons(gltf.scene);
          VRMUtils.rotateVRM0(vrm);

          vrm.scene.traverse((obj) => {
            if (obj.isMesh) obj.frustumCulled = false;
          });

          scene.add(vrm.scene);
          gl.vrm = vrm;
          gl.loaded = true;
          gl.loading = false;

          // Frame camera dynamically based on actual avatar head & right upper leg so both face and PPK holster are visible
          vrm.scene.updateMatrixWorld(true);
          const headNode = vrm.humanoid?.getNormalizedBoneNode("head");
          const thighNode = vrm.humanoid?.getRawBoneNode("rightUpperLeg");
          const hipsNode = vrm.humanoid?.getNormalizedBoneNode("hips");

          if (headNode && hipsNode) {
            const headPos = new THREE.Vector3();
            const hipPos = new THREE.Vector3();
            headNode.getWorldPosition(headPos);
            hipsNode.getWorldPosition(hipPos);
            const topY = headPos.y + 0.28;
            const botY = hipPos.y - 0.38;
            const midY = (topY + botY) * 0.5;
            const span = Math.max(0.92, topY - botY);
            const fovRad = THREE.MathUtils.degToRad(camera.fov);
            const dist = (span * 0.56) / Math.tan(fovRad / 2);
            camera.position.set(0.04, midY + 0.03, dist);
            camera.lookAt(0, midY, 0);
          }

          // Look at camera
          if (vrm.lookAt) {
            vrm.lookAt.target = camera;
          }

          if (hipsNode) {
            gl.baseHipY = hipsNode.position.y;
          }

          // Attach Walther PPK in thigh holster to right upper leg bone
          if (thighNode) {
            const holster = createPpkHolster();
            holster.position.set(0.0, -0.11, 0.0);
            thighNode.add(holster);
            gl.holster = holster;
            gl.holsteredPpk = holster.userData.ppk || null;
          }

          // Attach matching PPK prop to right hand (hidden until PPK twirl flourish)
          const rHandRaw = vrm.humanoid?.getRawBoneNode("rightHand");
          if (rHandRaw) {
            const handPpk = createPpkPistol();
            handPpk.position.set(-0.055, -0.015, 0.02);
            handPpk.rotation.set(0.2, 0.3, Math.PI / 2);
            handPpk.visible = false;
            rHandRaw.add(handPpk);
            gl.handPpk = handPpk;
          }

          // Confirm VRM spring bones (hair + bust) are active, then loosen them so jiggle reads in the small card
          gl.springBoneCount = vrm.springBoneManager ? vrm.springBoneManager.joints.size : 0;
          gl.springTune = tuneSpringBones(vrm);

          if (ui.status) ui.status.classList.add("done");

          // Initial relaxed pose + wave + greeting
          applyPose(0, 0.016);
          vrm.update(0.016);

          if (!gl.greeted) {
            gl.greeted = true;
            triggerBlowKiss(2.8);
            if (speech.unlocked) {
              speak(GREETING, { kiss: true, clips: ["greeting"] });
            } else {
              // Show greeting bubble & animate mouth immediately; also queue voice if user taps soon
              speak(GREETING, { kiss: true, clips: ["greeting"] });
              speech.pendingGreeting = false;
            }
          }

          ensureLoop();
        },
        undefined,
        (err) => {
          gl.loading = false;
          gl.error = String(err && err.message || err);
          if (ui.status) ui.status.innerHTML = "<div>Couldn't load 18</div>";
        }
      );
    } catch (e) {
      gl.loading = false;
      gl.error = String(e && e.message || e);
      if (ui.status) ui.status.innerHTML = "<div>WebGL unavailable</div>";
    }
  }

  function startLazyLoad() {
    if (gl.initialized || gl.loading) return;
    const go = () => {
      if (state.visible && !state.minimized) initThreeAndLoadVRM();
    };
    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(go, { timeout: 900 });
    } else {
      setTimeout(go, 450);
    }
  }


  function tuneSpringBones(vrm) {
    const mgr = vrm && vrm.springBoneManager;
    if (!mgr) return { bust: 0, hair: 0 };
    const before = [];
    let bust = 0, hair = 0;
    for (const joint of mgr.joints) {
      const name = joint.bone && joint.bone.name || "";
      const st = joint.settings;
      if (!st) continue;
      before.push({ name, stiffness: st.stiffness, dragForce: st.dragForce, gravityPower: st.gravityPower });
      if (name.includes("Bust")) {
        st.stiffness = 0.16;
        st.dragForce = 0.018;
        st.gravityPower = 0.42;
        bust++;
      } else if (name.includes("Hair")) {
        st.stiffness = Math.min(st.stiffness, 0.16);
        st.dragForce = 0.14;
        st.gravityPower = Math.max(st.gravityPower || 0, 0.10);
        hair++;
      }
    }
    gl.springBefore = before;
    return { bust, hair, straps: 0, note: "no strap/skirt spring bones on this model" };
  }

  // ---- Animation State Machine & Smooth Pose Blender ------------------
  const IDLE_VARIANTS = ["bouncySway", "handOnHip", "fixHair", "checkNails", "hairFlip"];
  const TALK_GESTURES = ["pointToMap", "expressiveTalk", "hipPoint"];

  const anim = {
    idleVariant: "bouncySway",
    nextIdleSwitch: 7.5,
    talkGesture: "pointToMap",
    nextTalkSwitch: 2.8,
    reaction: null,        // null | "wave" | "barPeace" | "pout" | "ppkTwirl"
    reactionTimer: 0,
    reactionDuration: 0,
    lastInteractionAt: Date.now(),
    poutCooldownUntil: 0,
    pinsFinished: 0,
    nextDanceIn: 48,
    danceCooldown: 0,
    twirlAngle: 0,
    boneState: new Map()   // boneName -> { x, y, z }
  };

  function markInteraction() {
    anim.lastInteractionAt = Date.now();
  }
  ["pointerdown", "touchstart", "click", "keydown"].forEach((ev) => {
    window.addEventListener(ev, markInteraction, { passive: true, capture: true });
  });

  function startReaction(kind, duration) {
    anim.reaction = kind;
    anim.reactionTimer = duration;
    anim.reactionDuration = duration;
    if (kind === "ppkTwirl") anim.twirlAngle = 0;
  }

  function triggerBarReaction() {
    startReaction("barPeace", 2.8);
  }

  function triggerPout() {
    if (!state.visible || state.minimized || !gl.loaded) return;
    anim.poutCooldownUntil = Date.now() + 95000;
    anim.lastInteractionAt = Date.now();
    startReaction("pout", 5.2);
    speak(POUT, { wave: false, kind: "pout", clips: ["pout"] });
  }

  function triggerPpkTwirl() {
    if (!gl.loaded) return;
    startReaction("ppkTwirl", 2.3);
  }

  // Smooth exponential damping per humanoid bone so all state changes crossfade naturally
  function lerpBone(vrm, name, tx, ty, tz, dt, speed = 8.5) {
    const n = vrm.humanoid?.getNormalizedBoneNode(name);
    if (!n) return;
    let cur = anim.boneState.get(name);
    if (!cur) {
      cur = { x: tx, y: ty, z: tz };
      anim.boneState.set(name, cur);
    } else {
      const k = 1 - Math.exp(-speed * Math.max(dt, 0.001));
      cur.x += (tx - cur.x) * k;
      cur.y += (ty - cur.y) * k;
      cur.z += (tz - cur.z) * k;
    }
    n.rotation.set(cur.x, cur.y, cur.z);
  }

  function setHandPose(vrm, side, mode, dt) {
    // side: "right" | "left"; mode: "relaxed" | "peace" | "point" | "grip"
    const s = side === "right" ? -1 : 1;
    const fingers = ["Index", "Middle", "Ring", "Little"];
    for (const f of fingers) {
      let curl = 0.14;
      let spread = 0;
      if (mode === "peace") {
        if (f === "Index") { curl = 0.02; spread = -0.16 * s; }
        else if (f === "Middle") { curl = 0.02; spread = 0.16 * s; }
        else { curl = 1.25; }
      } else if (mode === "point") {
        curl = f === "Index" ? 0.02 : 1.05;
      } else if (mode === "grip") {
        curl = f === "Index" ? 0.45 : 1.15;
      }
      lerpBone(vrm, side + f + "Proximal", 0, spread, curl * s * 0.7, dt, 12);
      lerpBone(vrm, side + f + "Intermediate", 0, 0, curl * s * 0.85, dt, 12);
      lerpBone(vrm, side + f + "Distal", 0, 0, curl * s * 0.55, dt, 12);
    }
    const thumbCurl = mode === "peace" ? 0.75 : (mode === "grip" ? 0.55 : 0.12);
    lerpBone(vrm, side + "ThumbProximal", 0.15, thumbCurl * s * 0.5, thumbCurl * s * 0.35, dt, 12);
    lerpBone(vrm, side + "ThumbIntermediate", 0, 0, thumbCurl * s * 0.4, dt, 12);
  }

  function applyPose(t, dt) {
    const vrm = gl.vrm;
    if (!vrm || !vrm.humanoid) return;

    // Legacy gl.waveTimer bridges cleanly into reaction="wave"
    if (gl.waveTimer > 0) {
      const dur = gl.waveTimer;
      gl.waveTimer = 0;
      startReaction("wave", dur);
    }

    // Check 90-second idle pout timer
    if (
      !speech.speaking &&
      !anim.reaction &&
      state.visible &&
      !state.minimized &&
      Date.now() - anim.lastInteractionAt >= 90000 &&
      Date.now() >= anim.poutCooldownUntil
    ) {
      triggerPout();
    }

    // Advance reaction timer
    if (anim.reaction) {
      anim.reactionTimer = Math.max(0, anim.reactionTimer - dt);
      if (anim.reactionTimer <= 0) {
        anim.reaction = null;
      }
    }

    // Cycle idle variations randomly every 6–12 seconds when idle
    if (!speech.speaking && !anim.reaction) {
      anim.nextIdleSwitch -= dt;
      if (anim.nextIdleSwitch <= 0) {
        const choices = IDLE_VARIANTS.filter((x) => x !== anim.idleVariant);
        anim.idleVariant = choices[Math.floor(Math.random() * choices.length)];
        anim.nextIdleSwitch = 6 + Math.random() * 6;
        if (anim.idleVariant === "hairFlip") startReaction("hairFlip", 2.8);
      }
    }

    // Cycle talking gestures every ~2.4–3.8 seconds while speaking
    if (speech.speaking && !anim.reaction) {
      anim.nextTalkSwitch -= dt;
      if (anim.nextTalkSwitch <= 0) {
        const choices = TALK_GESTURES.filter((x) => x !== anim.talkGesture);
        anim.talkGesture = choices[Math.floor(Math.random() * choices.length)];
        anim.nextTalkSwitch = 2.4 + Math.random() * 1.4;
      }
    }

    if (!speech.speaking && !anim.reaction && state.visible && !state.minimized) {
      anim.nextDanceIn -= dt;
      if (anim.nextDanceIn <= 0) {
        startReaction("dance", 5.2);
        anim.nextDanceIn = 45 + Math.random() * 15;
      }
    }

    const breath = Math.sin(t * 2.15);
    const sway = Math.sin(t * 1.05);
    const bounce = Math.abs(Math.sin(t * 2.35));
    const amp = speech.speaking ? Math.max(0.2, speech.level || 0.35) : 0;

    // Gentle bouncier vertical hip rhythm to wake hair & bust spring bones naturally
    const hipsNode = vrm.humanoid.getNormalizedBoneNode("hips");
    if (hipsNode && typeof gl.baseHipY === "number") {
      let bounceAmp = anim.reaction === "pout" ? 0.006 : (speech.speaking ? 0.028 + amp * 0.012 : 0.038);
      let bounceWave = bounce;
      if (anim.reaction === "dance") {
        bounceAmp = 0.046;
        bounceWave = Math.abs(Math.sin(t * 6.4));
      } else if (anim.reaction === "foodCheer") {
        bounceAmp = 0.055;
        bounceWave = Math.abs(Math.sin(t * 7.2));
      } else if (anim.reaction === "hairFlip") {
        bounceAmp = 0.03;
      } else if (speech.speaking) {
        bounceWave = Math.abs(Math.sin(t * 5.4));
      } else {
        bounceWave = Math.abs(Math.sin(t * 3.15));
      }
      hipsNode.position.y = gl.baseHipY + bounceWave * bounceAmp;
      const swayAmp = anim.reaction === "dance" ? 0.034 : (anim.idleVariant === "handOnHip" ? 0.022 : 0.016);
      hipsNode.position.x = Math.sin(t * (anim.reaction === "dance" ? 3.4 : 1.35)) * swayAmp;
    }

    // Default relaxed pose targets
    let spine = [0.02 + breath * 0.016, sway * 0.03, sway * 0.015];
    let chest = [breath * 0.022, 0, 0];
    let hips = [0, sway * 0.025, -sway * 0.015];
    let neck = [0, Math.sin(t * 0.6) * 0.04, Math.sin(t * 0.7) * 0.02];
    let head = [-0.02, Math.sin(t * 0.5) * 0.05, Math.sin(t * 0.75) * 0.04];

    let lShoulder = [0, 0, 0.04];
    let rShoulder = [0, 0, -0.04];
    let lUpper = [0.08 + breath * 0.015, 0.06, 1.15 + sway * 0.025];
    let lLower = [0.05, 0.22, 0.14];
    let lHand = [0, 0, -0.08];

    let rUpper = [0.06 + breath * 0.015, -0.06, -1.15 - sway * 0.025];
    let rLower = [0.06, -0.2, -0.14];
    let rHand = [0, 0, 0.08];

    let rLeg = [-0.02, -0.08, -0.03];
    let lLeg = [0.02, 0.06, 0.03];

    let rHandMode = "relaxed";
    let lHandMode = "relaxed";
    let showHandPpk = false;

    // 1. Apply active reaction (highest priority)
    if (anim.reaction === "hairFlip") {
      const prog = 1 - anim.reactionTimer / Math.max(0.01, anim.reactionDuration);
      const toss = Math.sin(Math.min(1, prog / 0.55) * Math.PI);
      const sweep = Math.sin(Math.min(1, prog / 0.7) * Math.PI);
      head = [-0.18 * toss, 0.55 * toss, -0.42 * toss];
      neck = [-0.06 * toss, 0.22 * toss, -0.16 * toss];
      spine = [0.02, 0.12 * toss, 0.06 * toss];
      hips = [0, -0.10 * toss, 0.05 * toss];
      rUpper = [-0.85 * sweep, 0.35 * sweep, 0.55 + 0.35 * sweep];
      rLower = [0.25, 0.55, 1.85 + 0.25 * sweep];
      rHand = [0.2, -0.4, -0.25];
      lUpper = [0.10, 0.08, 1.05];
      lLower = [0.08, 0.24, 0.18];
    } else if (anim.reaction === "blowKiss") {
      const prog = 1 - anim.reactionTimer / Math.max(0.01, anim.reactionDuration);
      const toMouth = prog < 0.42 ? prog / 0.42 : (prog < 0.62 ? 1 : Math.max(0, 1 - (prog - 0.62) / 0.28));
      const blow = prog > 0.48 ? Math.min(1, (prog - 0.48) / 0.28) : 0;
      head = [-0.06, 0.10, -0.12];
      // hand to lips, then push the kiss forward
      // hand to the lips (p17), then push the kiss forward toward the viewer (b40)
      rUpper = [-1.4, 0.2, 1.0];
      rLower = [0.15 - 0.05 * blow, 0.7, 2.4 - 0.8 * blow];
      if (prog < 0.18) {
        const k = prog / 0.18;
        rUpper = [-0.3 - 1.1 * k, 0.15 + 0.05 * k, 0.1 + 0.9 * k];
        rLower = [0.18, 0.5 + 0.2 * k, 1.3 + 1.1 * k];
      }
      rHand = [0.05, -0.15, 0.05];
      rHand = [0.15, -0.2, -0.1];
      lUpper = [0.10, 0.10, 0.95];
      lLower = [0.16, 0.42, 0.55];
      hips = [0, 0.06, 0.04];
    } else if (anim.reaction === "dance") {
      const beat = Math.sin(t * 6.4);
      const swayD = Math.sin(t * 3.2);
      hips = [0.04 * beat, 0.28 * swayD, 0.16 * swayD];
      spine = [0.04, -0.16 * swayD, -0.10 * swayD];
      chest = [0.03 * beat, 0.08 * swayD, 0];
      head = [-0.04, 0.18 * swayD, -0.10 * swayD];
      lUpper = [-1.15 - 0.35 * Math.max(0, beat), 0.2, 0.15 + 0.25 * swayD];
      lLower = [0.1, 0.35, 0.45 + 0.4 * beat];
      rUpper = [-1.15 + 0.35 * Math.min(0, beat), -0.2, -0.15 - 0.25 * swayD];
      rLower = [0.1, -0.35, -0.45 + 0.4 * beat];
      lLeg = [0.08 * beat, 0.10, 0.06];
      rLeg = [-0.08 * beat, -0.10, -0.06];
    } else if (anim.reaction === "foodCheer") {
      const clap = Math.abs(Math.sin(t * 8.5));
      const hop = Math.abs(Math.sin(t * 7.2));
      hips = [0, 0.04 * Math.sin(t * 5), 0];
      spine = [0.02 - 0.04 * hop, 0, 0];
      head = [-0.08, 0, 0];
      // clap in front of the chest: hands meet, then open a little
      const open = 1 - clap;
      lUpper = [-1.2, -1.0 + 0.25 * open, -0.7 - 0.15 * open];
      lLower = [0.1, -0.6, -0.8 - 0.35 * open];
      rUpper = [-1.2, 1.0 - 0.25 * open, 0.7 + 0.15 * open];
      rLower = [0.1, 0.6, 0.8 + 0.35 * open];
      lHand = [0.1, 0.2, -0.2];
      rHand = [0.1, -0.2, 0.2];
    } else if (anim.reaction === "wave") {
      const waveOsc = Math.sin(t * 10.5);
      rUpper = [-0.22, 0.18, 0.28];
      rLower = [0.1, 0.35, 1.48 + waveOsc * 0.28];
      rHand = [0, 0, waveOsc * 0.22];
      head = [-0.03, 0.06, -0.08];
    } else if (anim.reaction === "barPeace") {
      // Wink + right-hand V peace sign beside cheek + playful hip pop
      spine = [0.03, -0.08, -0.05];
      hips = [0, 0.07, 0.05];
      head = [-0.04, 0.08, -0.13];
      rUpper = [-0.36, 0.28, 0.22];
      rLower = [0.15, 0.48, 1.62 + Math.sin(t * 4.5) * 0.06];
      rHand = [0.1, -0.22, -0.12];
      lUpper = [0.12, 0.15, 0.85];
      lLower = [0.22, 0.65, 0.92];
      lHand = [0.15, 0, -0.25];
      rHandMode = "peace";
    } else if (anim.reaction === "pout") {
      // Arms crossed over chest, hip popped, head turned slightly away
      spine = [-0.03, 0.1, 0.03];
      hips = [0, -0.08, -0.04];
      head = [0.04, -0.22, 0.11];
      lUpper = [-0.62, -0.78, 0.84];
      lLower = [0.22, -1.25, 1.38];
      lHand = [0.1, 0.2, 0];
      rUpper = [-0.66, 0.78, -0.84];
      rLower = [0.22, 1.28, -1.38];
      rHand = [0.1, -0.2, 0];
    } else if (anim.reaction === "ppkTwirl") {
      // Brief tasteful Walther PPK twirl flourish in right hand!
      const prog = 1 - anim.reactionTimer / Math.max(0.01, anim.reactionDuration);
      if (prog < 0.22) {
        // Quick reach to right thigh holster
        rUpper = [0.14, -0.1, -1.05];
        rLower = [0.15, -0.35, -0.35];
      } else if (prog < 0.82) {
        // Raise forearm and twirl PPK cleanly
        showHandPpk = true;
        anim.twirlAngle += dt * 16.5;
        rUpper = [-0.36, 0.16, -0.52];
        rLower = [0.18, 0.52, 1.62 + Math.sin(t * 7) * 0.06];
        rHand = [0.08, -0.15, 0.12];
        rHandMode = "grip";
        head = [-0.03, -0.08, -0.07];
        // Left hand on hip while twirling
        lUpper = [0.12, 0.12, 0.82];
        lLower = [0.22, 0.62, 0.95];
      } else {
        // Smoothly re-holster
        rUpper = [0.14, -0.1, -1.05];
        rLower = [0.15, -0.35, -0.35];
      }
    } else if (speech.speaking) {
      // 2. Expressive talking gestures while audio plays
      const nod = Math.sin(t * 6.2) * (0.025 + amp * 0.035);
      const gest = Math.sin(t * 3.8) * (0.08 + amp * 0.12);
      neck = [nod * 0.45, Math.sin(t * 1.1) * 0.05, Math.sin(t * 0.9) * 0.03];
      head = [-0.02 + nod, Math.sin(t * 0.95) * 0.07, Math.sin(t * 1.1) * 0.05];

      const shimmy = Math.sin(t * 9.5) * 0.16;
      lShoulder = [0, 0, 0.04 + shimmy];
      rShoulder = [0, 0, -0.04 + shimmy];
      if (anim.talkGesture === "pointToMap") {
        // Point off-panel toward the 3D map (her left = viewer's right!)
        spine = [0.03, -0.09, -0.03];
        lUpper = [-0.34, 0.18, 0.12 + gest * 0.3];
        lLower = [0.08, 0.32, -0.28 + gest * 0.25];
        lHand = [0, 0.15, -0.1];
        lHandMode = "point";
        rUpper = [0.1, -0.08, -0.92];
        rLower = [0.18, -0.45, -0.68];
      } else if (anim.talkGesture === "expressiveTalk") {
        // Rhythmic two-handed conversational gestures synced to audio amplitude
        lUpper = [-0.36, 0.12, 0.92 - amp * 0.12];
        lLower = [0.15, 0.72 + gest, 0.78 + amp * 0.18];
        lHand = [0.1, 0.1, -0.15 + gest * 0.5];
        rUpper = [-0.34, -0.12, -0.92 + amp * 0.12];
        rLower = [0.15, -0.72 - gest, -0.78 - amp * 0.18];
        rHand = [0.1, -0.1, 0.15 - gest * 0.5];
      } else {
        // hipPoint: right hand on hip, left hand gesturing toward map
        spine = [0.03, -0.07, 0.03];
        rUpper = [0.12, -0.14, -0.82];
        rLower = [0.22, -0.62, -0.95];
        lUpper = [-0.42, 0.18, 0.65 + gest * 0.5];
        lLower = [0.12, 0.58 + gest * 0.6, 0.55 + amp * 0.2];
        lHand = [0.08, 0.12, -0.12];
      }
    } else {
      // 3. Idle variations (cycling every 6–12 seconds)
      if (anim.idleVariant === "handOnHip") {
        spine = [0.02 + breath * 0.015, -0.07, -0.04];
        hips = [0, 0.08, 0.055];
        head = [-0.03, 0.07, -0.08];
        lUpper = [0.12, 0.14, 0.82];
        lLower = [0.22, 0.66, 0.98];
        lHand = [0.15, 0, -0.25];
        rUpper = [0.06 + breath * 0.015, -0.06, -1.16 - sway * 0.02];
        rLower = [0.06, -0.2, -0.14];
        rLeg = [-0.03, -0.12, -0.05];
      } else if (anim.idleVariant === "fixHair") {
        // Gracefully brushing/tucking silver hair beside cheek
        const brush = Math.sin(t * 2.6) * 0.09;
        spine = [0.02 + breath * 0.015, 0.05, 0.03];
        head = [-0.02, -0.08, 0.1 + brush * 0.2];
        rUpper = [-0.42, 0.28, 0.15];
        rLower = [0.22, 0.58, 1.72 + brush];
        rHand = [0.15, -0.35, -0.18 + brush];
        lUpper = [0.08, 0.06, 1.15];
        lLower = [0.06, 0.22, 0.15];
      } else if (anim.idleVariant === "checkNails") {
        // Holding left hand up casually in front of chest to inspect nails
        const inspect = Math.sin(t * 2.2) * 0.08;
        spine = [0.02 + breath * 0.015, 0.06, -0.02];
        head = [0.09, 0.14, 0.07];
        lUpper = [-0.55, -0.18, 0.95];
        lLower = [0.25, 0.92, 1.12 + inspect];
        lHand = [-0.35, 0.45 + inspect, -0.2];
        rUpper = [0.08, -0.12, -0.88];
        rLower = [0.2, -0.58, -0.88];
      } else {
        // bouncySway: energetic rhythmic idle sway that wakes spring bones
        spine = [0.02 + breath * 0.02, sway * 0.045, sway * 0.028];
        hips = [0, sway * 0.04, -sway * 0.025];
        head = [-0.02 + bounce * 0.015, -sway * 0.05, sway * 0.055];
      }
    }

    // Toggle holstered vs hand-held Walther PPK cleanly
    if (gl.holsteredPpk) gl.holsteredPpk.visible = !showHandPpk;
    if (gl.handPpk) {
      gl.handPpk.visible = showHandPpk;
      if (showHandPpk) {
        gl.handPpk.rotation.set(0.2 + anim.twirlAngle, 0.3, Math.PI / 2);
      }
    }

    const spd = anim.reaction ? 11.0 : (speech.speaking ? 9.5 : 6.0);
    lerpBone(vrm, "spine", spine[0], spine[1], spine[2], dt, spd);
    lerpBone(vrm, "chest", chest[0], chest[1], chest[2], dt, spd);
    lerpBone(vrm, "hips", hips[0], hips[1], hips[2], dt, spd);
    lerpBone(vrm, "neck", neck[0], neck[1], neck[2], dt, spd);
    lerpBone(vrm, "head", head[0], head[1], head[2], dt, spd);
    lerpBone(vrm, "leftShoulder", lShoulder[0], lShoulder[1], lShoulder[2], dt, spd);
    lerpBone(vrm, "rightShoulder", rShoulder[0], rShoulder[1], rShoulder[2], dt, spd);
    lerpBone(vrm, "leftUpperArm", lUpper[0], lUpper[1], lUpper[2], dt, spd);
    lerpBone(vrm, "leftLowerArm", lLower[0], lLower[1], lLower[2], dt, spd);
    lerpBone(vrm, "leftHand", lHand[0], lHand[1], lHand[2], dt, spd);
    lerpBone(vrm, "rightUpperArm", rUpper[0], rUpper[1], rUpper[2], dt, spd);
    lerpBone(vrm, "rightLowerArm", rLower[0], rLower[1], rLower[2], dt, spd);
    lerpBone(vrm, "rightHand", rHand[0], rHand[1], rHand[2], dt, spd);
    lerpBone(vrm, "rightUpperLeg", rLeg[0], rLeg[1], rLeg[2], dt, spd);
    lerpBone(vrm, "leftUpperLeg", lLeg[0], lLeg[1], lLeg[2], dt, spd);

    setHandPose(vrm, "right", rHandMode, dt);
    setHandPose(vrm, "left", lHandMode, dt);
  }

  function updateExpressions(t, dt) {
    const em = gl.vrm?.expressionManager;
    if (!em) return;

    // Auto-blink (suppressed during wink so the wink reads crisply)
    gl.blinkTimer -= dt;
    if (!gl.blinking && gl.blinkTimer <= 0) {
      gl.blinking = true;
      gl.blinkPhase = 0;
    }
    let blinkVal = 0;
    if (gl.blinking) {
      gl.blinkPhase += dt;
      if (gl.blinkPhase < 0.07) {
        blinkVal = gl.blinkPhase / 0.07;
      } else if (gl.blinkPhase < 0.18) {
        blinkVal = 1 - (gl.blinkPhase - 0.07) / 0.11;
      } else {
        gl.blinking = false;
        blinkVal = 0;
        gl.blinkTimer = 2.4 + Math.random() * 3.2;
      }
    }

    if (anim.reaction === "barPeace") {
      em.setValue("blink", 0);
      em.setValue("blinkLeft", 0.92);
      em.setValue("blinkRight", 0);
      em.setValue("happy", 0.52);
      em.setValue("angry", 0);
      em.setValue("sad", 0);
    } else if (anim.reaction === "pout") {
      em.setValue("blink", blinkVal);
      em.setValue("blinkLeft", 0);
      em.setValue("blinkRight", 0);
      em.setValue("happy", 0);
      em.setValue("angry", 0.42);
      em.setValue("sad", 0.22);
    } else {
      em.setValue("blink", blinkVal);
      em.setValue("blinkLeft", 0);
      em.setValue("blinkRight", 0);
      const targetHappy = (anim.reaction === "wave" || anim.reaction === "ppkTwirl") ? 0.42 : (speech.speaking ? 0.22 : 0.12);
      em.setValue("happy", targetHappy);
      em.setValue("angry", 0);
      em.setValue("sad", 0);
    }

    // Lip-sync: real-time amplitude of the recorded clip (AnalyserNode); procedural flap only for TTS fallback
    const vowels = ["aa", "ih", "ou", "ee", "oh"];
    if (speech.mode === "clip" && speech.speaking && speech.analyser && speech.sources.length) {
      speech.analyser.getByteTimeDomainData(speech.timeData);
      let sum = 0;
      for (let i = 0; i < speech.timeData.length; i++) {
        const d = (speech.timeData[i] - 128) / 128;
        sum += d * d;
      }
      const rms = Math.sqrt(sum / speech.timeData.length);
      const level = Math.max(0, Math.min(1, (rms - 0.015) * 7.5));
      speech.level = level;
      if (t >= speech.nextFlapAt) {
        speech.nextFlapAt = t + 0.12 + Math.random() * 0.1;
        speech.targetVowel = Math.random() < 0.5 ? "aa" : vowels[Math.floor(Math.random() * vowels.length)];
      }
      speech.vowelStrength = level;
    } else if (speech.speaking && speech.mode !== "clip") {
      if (t >= speech.nextFlapAt) {
        speech.nextFlapAt = t + 0.09 + Math.random() * 0.09;
        if (Math.random() < 0.55) {
          speech.targetVowel = vowels[Math.floor(Math.random() * vowels.length)];
        }
        speech.vowelStrength = 0.28 + Math.random() * 0.58;
      }
    } else {
      speech.vowelStrength = 0;
      speech.level = 0;
    }

    const lerpSpeed = Math.min(1, dt * 18);
    for (const v of vowels) {
      const target = speech.speaking && speech.targetVowel === v ? speech.vowelStrength : 0;
      gl.mouthValues[v] += (target - gl.mouthValues[v]) * lerpSpeed;
      em.setValue(v, gl.mouthValues[v]);
    }

    // Attitude expressions (smirk / joy / angry pout / mock-bored), layered over idle face
    if (attitude.expr) {
      if (performance.now() < attitude.expr.until) {
        const k = attitude.expr.kind;
        if (k === "smirk") { em.setValue("happy", 0.25); em.setValue("fun", 0.6); em.setValue("angry", 0); }
        else if (k === "joy") { em.setValue("happy", 0.75); em.setValue("angry", 0); }
        else if (k === "angry") { em.setValue("angry", 0.6); em.setValue("happy", 0); }
        else if (k === "bored") { em.setValue("sad", 0.35); em.setValue("fun", 0.1); em.setValue("happy", 0); }
      } else {
        attitude.expr = null;
      }
    }
  }

  function animate() {
    gl.rafId = null;
    if (!state.visible || state.minimized || document.hidden || !gl.renderer || !gl.scene || !gl.camera) return;

    const dt = Math.min(gl.clock.getDelta(), 0.05);
    const t = gl.clock.elapsedTime;

    if (gl.vrm) {
      applyPose(t, dt);
      updateExpressions(t, dt);
      gl.vrm.update(dt);
    }

    gl.renderer.render(gl.scene, gl.camera);
    gl.frameCount++;
    gl.rafId = requestAnimationFrame(animate);
  }

  function ensureLoop() {
    if (!gl.rafId && state.visible && !state.minimized && gl.initialized) {
      gl.clock.getDelta();
      gl.rafId = requestAnimationFrame(animate);
    }
  }

  // Observe selected pin changes via [data-pin-nav]
  let lastPinId = null;

  const PIN_LEAD_INS = [
    "Ooh, good choice babe.",
    "I knew you'd click this one.",
    "Alright, listen up babe.",
    "Mmm, you've got taste.",
    "Pay attention, babe.",
    "Oh, we're definitely hitting this."
  ];
  let pinLeadIdx = 0;

  function extractPinScript(navEl) {
    let info = null;
    try {
      info = JSON.parse(navEl.getAttribute("data-pin-nav") || "null");
    } catch {}
    if (!info || !info.name) return null;

    const parts = [info.name + "."];
    const sib1 = navEl.nextElementSibling;
    if (sib1 && sib1.textContent) {
      const vibe = sib1.textContent.trim();
      if (vibe && !/^Booking\s*\/\s*Timing/i.test(vibe)) {
        parts.push(vibe);
      }
      const sib2 = sib1.nextElementSibling;
      if (sib2 && sib2.textContent) {
        const note = sib2.textContent.trim();
        if (note && !/^Booking\s*\/\s*Timing/i.test(note) && !/^Open /i.test(note)) {
          parts.push(note);
        }
      }
    }
    return { id: info.id || info.name, name: info.name, text: parts.join(" ") };
  }

  function checkPinSelection() {
    const nav = document.querySelector("[data-pin-nav]");
    if (!nav) {
      lastPinId = null;
      return;
    }
    const data = extractPinScript(nav);
    if (!data) return;
    if (data.id !== lastPinId) {
      lastPinId = data.id;
      if (state.visible) {
        const panel = nav.closest("[data-pin-summary-panel]") || nav.parentElement;
        const isBar = !!(panel && /LUXURY BARS|ALLEY & IZAKAYA/i.test(panel.textContent || ""));
        if (isBar) triggerBarReaction();
        speakPinWithAttitude(data, nav, isBar);
      }
    }
  }


  // ---- Attitude pass: sassy intros, category reactions, tap / repeat-tap / neon-sign lines ----
  const attitude = {
    lastKey: null,
    lastPinTap: { id: null, at: 0 },
    lastPinSpoken: { id: null, at: 0 },
    expr: null,          // { kind, until }
    tapCount: 0
  };

  function pickNoRepeat(keys) {
    if (!keys || !keys.length) return null;
    let pool = keys.filter((k) => k !== attitude.lastKey);
    if (!pool.length) pool = keys;
    const k = pool[Math.floor(Math.random() * pool.length)];
    attitude.lastKey = k;
    return k;
  }

  function clipText(key, fallback) {
    const m = speech.manifest;
    return (m && m.clips && m.clips[key] && m.clips[key].text) || fallback || "";
  }

  function setReactionExpr(kind, ms) {
    attitude.expr = { kind, until: performance.now() + (ms || 3200) };
  }

  function pinCategory(nav, isBar) {
    const panel = nav.closest("[data-pin-summary-panel]") || nav.parentElement;
    const head = panel ? (panel.textContent || "").slice(0, 400).toUpperCase() : "";
    if (isBar || /LUXURY BARS|ALLEY & IZAKAYA/.test(head)) return "bar";
    if (/FOOD & WAGYU\/KBBQ|FOOD & WAGYU/.test(head)) return "food";
    if (/HOTELS & TRANSIT/.test(head)) return "hotel";
    if (/HISTORIC & SIGHTS/.test(head)) return "historic";
    if (/SPORTS/.test(head)) return "sports";
    return null;
  }

  function speakPinWithAttitude(data, nav, isBar) {
    const groups = (speech.manifest && speech.manifest.attitude) || null;
    const cat = pinCategory(nav, isBar);
    let leadKey = null;
    if (groups) {
      const useCat = cat && groups[cat] && Math.random() < (cat === "sports" ? 0.85 : 0.65);
      if (useCat) leadKey = pickNoRepeat(groups[cat]);
      else leadKey = pickNoRepeat(["lead0", "lead1", "lead2", "lead3", "lead4", "lead5"].concat(groups.intro || []));
    } else {
      leadKey = "lead" + (pinLeadIdx++ % PIN_LEAD_INS.length);
    }
    const lead = clipText(leadKey, "");
    if (cat === "bar" || isBar) { triggerBarReaction(); setReactionExpr("smirk", 3200); }
    else if (cat === "food") { setReactionExpr("joy", 3200); gl.waveTimer = 0; startReaction("foodCheer", 3.0); }
    else if (cat === "hotel") { setReactionExpr("smirk", 3400); startReaction("barPeace", 2.2); }
    else if (cat === "historic") { setReactionExpr("bored", 3400); }
    else if (cat === "sports") { setReactionExpr("smirk", 3200); startReaction("barPeace", 2.2); }
    else setReactionExpr("smirk", 2200);
    const spokenBody = data.id === "tokyodome" ? clipText("pin:tokyodome", data.text) : data.text;
    const text = (lead ? lead + " " : "") + spokenBody;
    speak(text, { wave: false, kind: "pin", clips: leadKey ? [leadKey, data.id] : [data.id] });
    attitude.lastPinSpoken = { id: data.id, at: Date.now() };
  }

  function reactToTap() {
    const groups = (speech.manifest && speech.manifest.attitude) || null;
    const key = groups ? pickNoRepeat(groups.tap) : null;
    const text = key ? clipText(key, GREETING) : GREETING;
    const moods = ["smirk", "joy", "angry"];
    const mood = moods[attitude.tapCount++ % moods.length];
    setReactionExpr(mood, 3000);
    if (mood === "angry") startReaction("pout", 2.4);
    else if (mood === "smirk") startReaction("barPeace", 2.0);
    else triggerWave(2.2);
    speak(text, { wave: mood === "joy", kind: "tap", clips: key ? [key] : ["greeting"] });
  }

  function speakRepeatTap() {
    const groups = (speech.manifest && speech.manifest.attitude) || null;
    if (!groups || !state.visible) return;
    const key = pickNoRepeat(groups.repeat);
    setReactionExpr("angry", 2600);
    startReaction("pout", 2.4);
    speak(clipText(key, "I just told you about this one."), { wave: false, kind: "repeat", clips: [key] });
  }

  function speakCityHype(city) {
    const groups = (speech.manifest && speech.manifest.attitude) || null;
    if (!groups || !groups.city || !groups.city[city] || !state.visible) return;
    const key = groups.city[city];
    attitude.lastKey = key;
    setReactionExpr("joy", 3600);
    triggerDance(5.2);
    speak(clipText(key, ""), { wave: false, kind: "city", clips: [key] });
  }

  // Load manifest early so attitude lines are known before the first pin tap
  loadManifest();

  window.addEventListener("kj-neon-sign", (e) => {
    const city = e && e.detail && e.detail.city;
    if (city) speakCityHype(city);
  });

  // Quick repeat-tap on the same pin -> impatient line
  document.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target.closest("button, [data-pin-nav]") : null;
    if (!t) return;
    if (t.closest("[data-tour-guide], [data-neon-sign], [data-hscroll-row], [data-district-controls]")) return;
    const label = (t.getAttribute("aria-label") || "").trim();
    const txt = (t.textContent || "").trim();
    const nav = document.querySelector("[data-pin-nav]");
    if (!nav) return;
    let info = null;
    try { info = JSON.parse(nav.getAttribute("data-pin-nav") || "null"); } catch {}
    if (!info || !info.name) return;
    const id = info.id || info.name;
    const matches = (label && (label === info.name || label.indexOf(info.name) === 0)) || (txt && txt.indexOf(info.name) === 0);
    if (!matches) return;
    // Only count if this pin was already the selected one before this click
    if (id === lastPinId && id === attitude.lastPinSpoken.id) {
      const now = Date.now();
      const sinceTap = attitude.lastPinTap.at ? now - attitude.lastPinTap.at : Infinity;
      const sinceSpoken = attitude.lastPinSpoken.at ? now - attitude.lastPinSpoken.at : Infinity;
      if (sinceTap < 4000 || sinceSpoken < 4000) {
        attitude.lastPinTap = { id, at: now };
        speakRepeatTap();
        return;
      }
    }
    attitude.lastPinTap = { id, at: Date.now() };
  }, true);

  // Bootstrap once DOM & map viewport are ready
  function boot() {
    const vp = document.querySelector("[data-map-viewport]");
    if (vp) {
      mountUI(vp);
      injectFilterChip();
      if (state.visible && !state.minimized) startLazyLoad();
    }
  }

  let obsQueued = false;
  const observer = new MutationObserver(() => {
    if (obsQueued) return;
    obsQueued = true;
    setTimeout(() => {
      obsQueued = false;
      boot();
      checkPinSelection();
    }, 30);
  });

  function init() {
    boot();
    const root = document.getElementById("root") || document.body;
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-pin-nav"] });
    window.addEventListener("resize", () => {
      resizeRenderer();
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) ensureLoop();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // Expose debug/verification API
  window.__kjTourGuide = {
    state,
    speech,
    gl,
    speak,
    anim,
    triggerWave,
    triggerBlowKiss,
    triggerDance,
    triggerBarReaction,
    triggerPout,
    triggerPpkTwirl,
    attitude,
    reactToTap,
    speakCityHype,
    setIdleVariant(v) { if (IDLE_VARIANTS.includes(v)) { anim.reaction = null; anim.idleVariant = v; anim.nextIdleSwitch = 12; } },
    setTalkGesture(g) { if (TALK_GESTURES.includes(g)) { anim.talkGesture = g; anim.nextTalkSwitch = 8; } },
    stopSpeaking,
    setVisible(v) { state.visible = !!v; applyVisibilityAndState(); },
    setMuted(v) { state.muted = !!v; if (speech.gain) speech.gain.gain.value = state.muted ? 0 : 1; if (state.muted) { try { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); } catch {} } applyVisibilityAndState(); },
    setMinimized(v) { state.minimized = !!v; applyVisibilityAndState(); }
  };
})();
