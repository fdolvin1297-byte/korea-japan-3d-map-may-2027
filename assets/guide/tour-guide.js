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
      width: 212px;
      height: 292px;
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

    return group;
  }

  // Speech & Lip-sync controller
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
    speakCount: 0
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
      (list) => list.find((x) => /microsoft aria online (natural)/i.test(x.name)),
      (list) => list.find((x) => /microsoft jenny online (natural)/i.test(x.name)),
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

  function stopSpeaking(keepBubble) {
    clearTimeout(speech.fallbackEndTimer);
    speech.speaking = false;
    speech.vowelStrength = 0;
    try {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    } catch {}
    if (!keepBubble && ui.bubble) {
      clearTimeout(speech.bubbleHideTimer);
      speech.bubbleHideTimer = setTimeout(() => {
        if (!speech.speaking) ui.bubble.classList.remove("on");
      }, 2400);
    }
  }

  function speak(text, opts = {}) {
    if (!text) return;
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return;
    speech.lastSpokenText = clean;
    speech.speakCount++;

    stopSpeaking(true);

    // Show speech bubble caption (trimmed if very long)
    const caption = clean.length > 210 ? clean.slice(0, 207) + "…" : clean;
    showBubble(caption, 0);

    if (opts.wave) triggerWave(2.6);

    // Always animate mouth for caption duration even if speechSynthesis is silent (e.g. headless / muted iOS pre-gesture)
    const estMs = Math.max(2200, Math.min(14000, clean.length * 64));
    speech.speaking = true;
    speech.targetVowel = "aa";
    speech.vowelStrength = 0.72;

    const endSpeech = () => {
      clearTimeout(speech.fallbackEndTimer);
      speech.speaking = false;
      speech.vowelStrength = 0;
      clearTimeout(speech.bubbleHideTimer);
      speech.bubbleHideTimer = setTimeout(() => {
        if (!speech.speaking && ui.bubble) ui.bubble.classList.remove("on");
      }, 3200);
    };

    speech.fallbackEndTimer = setTimeout(endSpeech, estMs);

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
      utt.onend = endSpeech;
      utt.onerror = () => {
        // Keep procedural mouth animation running until fallback timer finishes
      };
      window.speechSynthesis.speak(utt);
    } catch {}
  }

  // Unlock iOS speechSynthesis on first user interaction
  function unlockSpeech() {
    if (speech.unlocked) return;
    speech.unlocked = true;
    try {
      if ("speechSynthesis" in window) {
        const u = new SpeechSynthesisUtterance("");
        u.volume = 0;
        window.speechSynthesis.speak(u);
      }
    } catch {}
    if (speech.pendingGreeting && state.visible && !state.muted) {
      speech.pendingGreeting = false;
      speak(GREETING, { wave: true });
    }
  }
  ["pointerdown", "touchstart", "click"].forEach((evt) => {
    window.addEventListener(evt, unlockSpeech, { once: true, passive: true, capture: true });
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
      if (state.muted) stopSpeaking(true);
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
      if (gl.loaded) speak(GREETING, { wave: true });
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
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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
          VRMUtils.removeUnnecessaryJoints(gltf.scene);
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

          // Attach Walther PPK in thigh holster to right upper leg bone
          if (thighNode) {
            const holster = createPpkHolster();
            // Position slightly down the right upper thigh
            holster.position.set(0.0, -0.11, 0.0);
            thighNode.add(holster);
            gl.holster = holster;
          }

          if (ui.status) ui.status.classList.add("done");

          // Initial relaxed pose + wave + greeting
          applyPose(0, 0.016);
          vrm.update(0.016);

          if (!gl.greeted) {
            gl.greeted = true;
            triggerWave(2.8);
            if (speech.unlocked) {
              speak(GREETING, { wave: true });
            } else {
              // Show greeting bubble & animate mouth immediately; also queue voice if user taps soon
              speak(GREETING, { wave: true });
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

  function setBoneRot(vrm, name, x, y, z) {
    const n = vrm.humanoid?.getNormalizedBoneNode(name);
    if (!n) return;
    n.rotation.set(x, y, z);
  }

  function applyPose(t, dt) {
    const vrm = gl.vrm;
    if (!vrm || !vrm.humanoid) return;

    const breath = Math.sin(t * 2.1);
    const sway = Math.sin(t * 0.95);

    // Subtle body breathing & weight shift
    setBoneRot(vrm, "spine", 0.02 + breath * 0.015, sway * 0.025, sway * 0.012);
    setBoneRot(vrm, "chest", breath * 0.018, 0, 0);
    setBoneRot(vrm, "hips", 0, sway * 0.02, -sway * 0.01);

    // Subtle head idle + gentle nod when speaking
    const speakNod = speech.speaking ? Math.sin(t * 6.5) * 0.028 : 0;
    const headTilt = Math.sin(t * 0.7) * 0.035;
    setBoneRot(vrm, "neck", speakNod * 0.4, Math.sin(t * 0.55) * 0.04, headTilt * 0.5);
    setBoneRot(vrm, "head", -0.02 + speakNod, Math.sin(t * 0.45) * 0.05, headTilt);

    // Relaxed arms down (VRM normalized: leftUpperArm z > 0 lowers arm, rightUpperArm z < 0 lowers arm)
    setBoneRot(vrm, "leftShoulder", 0, 0, 0.04);
    setBoneRot(vrm, "rightShoulder", 0, 0, -0.04);

    // Left arm relaxed at side with slight hand-on-hip / casual bend
    setBoneRot(vrm, "leftUpperArm", 0.08 + breath * 0.015, 0.06, 1.16 + sway * 0.02);
    setBoneRot(vrm, "leftLowerArm", 0.05, 0.22, 0.14);
    setBoneRot(vrm, "leftHand", 0, 0, -0.08);

    // Right arm: wave animation when waveTimer > 0, otherwise relaxed near thigh holster!
    if (gl.waveTimer > 0) {
      gl.waveTimer = Math.max(0, gl.waveTimer - dt);
      const blend = Math.min(1, gl.waveTimer / 0.35, (2.8 - gl.waveTimer + 0.35) / 0.35);
      const w = Math.max(0, Math.min(1, blend));
      const waveOsc = Math.sin(t * 10.5);

      // Lerp from relaxed arm to cheerful wave (forearm UP!)
      const rUpperX = THREE.MathUtils.lerp(0.06, -0.22, w);
      const rUpperY = THREE.MathUtils.lerp(-0.06, 0.18, w);
      const rUpperZ = THREE.MathUtils.lerp(-1.16, 0.28, w);
      setBoneRot(vrm, "rightUpperArm", rUpperX, rUpperY, rUpperZ);

      const rLowerX = THREE.MathUtils.lerp(0.05, 0.1, w);
      const rLowerY = THREE.MathUtils.lerp(-0.18, 0.35, w);
      const rLowerZ = THREE.MathUtils.lerp(-0.12, 1.48 + waveOsc * 0.28, w);
      setBoneRot(vrm, "rightLowerArm", rLowerX, rLowerY, rLowerZ);

      setBoneRot(vrm, "rightHand", 0, 0, THREE.MathUtils.lerp(0.06, waveOsc * 0.22, w));
    } else {
      setBoneRot(vrm, "rightUpperArm", 0.06 + breath * 0.015, -0.06, -1.16 - sway * 0.02);
      setBoneRot(vrm, "rightLowerArm", 0.06, -0.2, -0.14);
      setBoneRot(vrm, "rightHand", 0, 0, 0.08);
    }

    // Slight confident stance on legs so right thigh holster angles subtly toward viewer
    setBoneRot(vrm, "rightUpperLeg", -0.02, -0.08, -0.03);
    setBoneRot(vrm, "leftUpperLeg", 0.02, 0.06, 0.03);
  }

  function updateExpressions(t, dt) {
    const em = gl.vrm?.expressionManager;
    if (!em) return;

    // Auto-blink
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
    em.setValue("blink", blinkVal);

    // Playful smile when waving or speaking
    const targetHappy = gl.waveTimer > 0 ? 0.42 : (speech.speaking ? 0.22 : 0.1);
    em.setValue("happy", targetHappy);

    // Lip-sync: procedural flap + speech boundary vowel targets
    const vowels = ["aa", "ih", "ou", "ee", "oh"];
    if (speech.speaking) {
      if (t >= speech.nextFlapAt) {
        speech.nextFlapAt = t + 0.09 + Math.random() * 0.09;
        // Cycle vowel slightly if no boundary event updated it
        if (Math.random() < 0.55) {
          speech.targetVowel = vowels[Math.floor(Math.random() * vowels.length)];
        }
        speech.vowelStrength = 0.28 + Math.random() * 0.58;
      }
    } else {
      speech.vowelStrength = 0;
    }

    const lerpSpeed = Math.min(1, dt * 18);
    for (const v of vowels) {
      const target = speech.speaking && speech.targetVowel === v ? speech.vowelStrength : 0;
      gl.mouthValues[v] += (target - gl.mouthValues[v]) * lerpSpeed;
      em.setValue(v, gl.mouthValues[v]);
    }
  }

  function animate() {
    gl.rafId = null;
    if (!state.visible || state.minimized || !gl.renderer || !gl.scene || !gl.camera) return;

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

    const lead = PIN_LEAD_INS[pinLeadIdx++ % PIN_LEAD_INS.length];
    const parts = [lead, info.name + "."];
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
        speak(data.text, { wave: false });
      }
    }
  }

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
    triggerWave,
    stopSpeaking,
    setVisible(v) { state.visible = !!v; applyVisibilityAndState(); },
    setMuted(v) { state.muted = !!v; if (state.muted) stopSpeaking(true); applyVisibilityAndState(); },
    setMinimized(v) { state.minimized = !!v; applyVisibilityAndState(); }
  };
})();
