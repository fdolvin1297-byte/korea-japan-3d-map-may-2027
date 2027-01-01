/* kj-neon-signs: glowing neon city signs floating above Seoul, Osaka, Kyoto, Mt. Fuji/Hakone and Tokyo.
   Positions come from the GPS radar module's camera fit (window.WorldMapGpsRadar.getCamera + projection),
   so the signs stay glued to each city while panning, zooming, tilting and rotating. */
(function () {
  "use strict";
  if (window.__kjNeonSigns) return;

  var LS_KEY = "kj_neon_signs_v1";
  var GLOBAL_LAT = 35.6, GLOBAL_LNG = 133.5;
  var G_MLAT = 110540;
  var G_MLNG = 111320 * Math.cos(GLOBAL_LAT * Math.PI / 180);

  var CITIES = [
    { id: "seoul", label: "Seoul", jp: "\uC11C\uC6B8", en: "SEOUL", lat: 37.564, lng: 126.985,
      core: "#FFFFFF", tube: "#FF4FD8", glow: "#FF2FC8", accent: "#38F2FF", accentGlow: "#00D8FF" },
    { id: "osaka", label: "Osaka", jp: "\u5927\u962A", en: "OSAKA", lat: 34.6695, lng: 135.5015,
      core: "#FFFDF2", tube: "#FFD23F", glow: "#FF7A1A", accent: "#FF4B3E", accentGlow: "#FF2A1A" },
    { id: "kyoto", label: "Kyoto", jp: "\u4EAC\u90FD", en: "KYOTO", lat: 35.0045, lng: 135.7725,
      core: "#FFF8E6", tube: "#FFC857", glow: "#FF9A2E", accent: "#FF5A36", accentGlow: "#E23A1E" },
    { id: "fuji", label: "Mt. Fuji / Hakone", jp: "\u5BCC\u58EB", en: "FUJI", lat: 35.365, lng: 138.86,
      core: "#F4FCFF", tube: "#8CF6FF", glow: "#3FA9FF", accent: "#FFFFFF", accentGlow: "#BFEFFF" },
    { id: "tokyo", label: "Tokyo", jp: "\u6771\u4EAC", en: "TOKYO", lat: 35.6925, lng: 139.7015,
      core: "#FFF2FD", tube: "#FF6BE0", glow: "#C13BFF", accent: "#B58CFF", accentGlow: "#8A4DFF" }
  ];

  var enabled = true;
  try { var raw = localStorage.getItem(LS_KEY); if (raw === "0") enabled = false; } catch (e) {}

  var st = document.createElement("style");
  st.textContent = "" +
    ".kjn-layer{position:absolute;inset:0;pointer-events:none;z-index:12;overflow:hidden}" +
    ".kjn-sign{position:absolute;left:0;top:0;pointer-events:none;cursor:pointer;will-change:transform,opacity;transform-origin:50% 100%;background:none;border:0;padding:0;touch-action:manipulation}" +
    ".kjn-sign canvas{display:block;width:100%;height:100%}" +
    ".kjn-sign.on{pointer-events:auto}";
  document.head.appendChild(st);

  var layer = null, signs = {}, chip = null, raf = 0, lastT = 0;

  function toGlobalXY(lat, lng) { return [((lng < 0 ? lng + 360 : lng) - GLOBAL_LNG) * G_MLNG, (lat - GLOBAL_LAT) * G_MLAT]; }

  // mirrors WorldMapGpsRadar.project
  function project(wx, wy, wz, cam, w, h) {
    var dx = wx - cam.cx, dy = wy - cam.cy;
    var br = cam.bearing * Math.PI / 180, cb = Math.cos(br), sb = Math.sin(br);
    var rx = dx * cb - dy * sb, ry = dx * sb + dy * cb;
    var pr = cam.pitch * Math.PI / 180, cp = Math.cos(pr), sp = Math.sin(pr);
    var fovDist = (Math.max(w, h) * 1.15) / Math.max(0.0001, cam.ppm);
    var depth = fovDist + ry * sp - wz * cp;
    if (depth < fovDist * 0.14) return { ok: false };
    var scale = cam.ppm * (fovDist / depth);
    return { x: w * 0.5 + rx * scale, y: h * 0.52 - (ry * cp + wz * sp) * scale, scale: scale, ok: true };
  }

  // ---------- neon texture ----------
  function drawNeonText(ctx, text, x, y, font, tube, glow, core, alpha, blurScale) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    // outer halo
    ctx.shadowColor = glow;
    ctx.shadowBlur = 34 * blurScale;
    ctx.strokeStyle = tube;
    ctx.lineWidth = 7 * blurScale;
    ctx.strokeText(text, x, y);
    ctx.shadowBlur = 18 * blurScale;
    ctx.strokeText(text, x, y);
    // tube body
    ctx.shadowBlur = 8 * blurScale;
    ctx.lineWidth = 4 * blurScale;
    ctx.strokeStyle = tube;
    ctx.strokeText(text, x, y);
    // bright core
    ctx.shadowColor = tube;
    ctx.shadowBlur = 4 * blurScale;
    ctx.lineWidth = 1.6 * blurScale;
    ctx.strokeStyle = core;
    ctx.strokeText(text, x, y);
    ctx.restore();
  }

  function buildSign(c) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = 360, H = 190;
    var cv = document.createElement("canvas");
    cv.width = W * dpr; cv.height = H * dpr;
    var ctx = cv.getContext("2d");
    ctx.scale(dpr, dpr);
    var jpFont = "900 78px 'Hiragino Sans', 'Noto Sans JP', 'Noto Sans KR', 'Apple SD Gothic Neo', 'Yu Gothic', sans-serif";
    var enFont = "800 40px 'Arial Black', 'Segoe UI', Arial, sans-serif";

    // backing plate: faint dark rounded panel with a neon tube border, like a sign frame
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = "#05060f";
    roundRect(ctx, 26, 18, W - 52, H - 36, 26);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.shadowColor = c.accentGlow; ctx.shadowBlur = 16;
    ctx.strokeStyle = c.accent; ctx.lineWidth = 3; ctx.globalAlpha = 0.9;
    roundRect(ctx, 26, 18, W - 52, H - 36, 26);
    ctx.stroke();
    ctx.shadowBlur = 3; ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 1.2;
    roundRect(ctx, 26, 18, W - 52, H - 36, 26);
    ctx.stroke();
    ctx.restore();

    // letters drawn individually so one can buzz out
    var letters = [];
    function layout(text, font, cy, spacing) {
      ctx.font = font;
      var widths = [], total = 0;
      for (var i = 0; i < text.length; i++) { var w = ctx.measureText(text[i]).width; widths.push(w); total += w; }
      total += spacing * (text.length - 1);
      var x = W / 2 - total / 2;
      for (var j = 0; j < text.length; j++) {
        letters.push({ ch: text[j], x: x + widths[j] / 2, y: cy, font: font });
        x += widths[j] + spacing;
      }
    }
    layout(c.jp, jpFont, 74, 10);
    layout(c.en, enFont, 138, 8);
    return { canvas: cv, ctx: ctx, W: W, H: H, dpr: dpr, letters: letters, buzzIdx: -1, buzzUntil: 0, nextBuzz: 4 + Math.random() * 8, lastDraw: "" };
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function renderSign(c, s, t) {
    // occasional buzz-out of one letter
    if (t > s.nextBuzz) {
      s.buzzIdx = Math.floor(Math.random() * s.letters.length);
      s.buzzUntil = t + 0.25 + Math.random() * 0.45;
      s.nextBuzz = t + 5 + Math.random() * 9;
    }
    var buzzing = t < s.buzzUntil;
    var ctx = s.ctx;
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    // clear only text area? redraw whole sign each frame is cheap at this size; throttle to ~30fps
    ctx.clearRect(0, 0, s.W, s.H);
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = "#05060f";
    roundRect(ctx, 26, 18, s.W - 52, s.H - 36, 26);
    ctx.fill();
    ctx.restore();
    var hum = 0.86 + 0.14 * Math.sin(t * 1.7 + c.lat);
    var flick = 0.95 + 0.05 * Math.sin(t * 37 + c.lng) * Math.sin(t * 13.3);
    ctx.save();
    ctx.shadowColor = c.accentGlow; ctx.shadowBlur = 16 * hum;
    ctx.strokeStyle = c.accent; ctx.lineWidth = 3; ctx.globalAlpha = 0.9 * hum;
    roundRect(ctx, 26, 18, s.W - 52, s.H - 36, 26);
    ctx.stroke();
    ctx.restore();
    for (var i = 0; i < s.letters.length; i++) {
      var L = s.letters[i];
      var isJp = i < c.jp.length;
      var a = hum * flick;
      if (buzzing && i === s.buzzIdx) a *= (Math.sin(t * 90) > -0.2 ? 0.18 : 0.6);
      drawNeonText(ctx, L.ch, L.x, L.y, L.font, isJp ? c.tube : c.accent, isJp ? c.glow : c.accentGlow, c.core, a, 1);
    }
  }

  // ---------- DOM ----------
  function mount() {
    var vp = document.querySelector("[data-map-viewport]");
    if (!vp) return;
    if (layer && layer.isConnected) return;
    layer = document.createElement("div");
    layer.className = "kjn-layer";
    layer.setAttribute("data-neon-signs", "true");
    vp.appendChild(layer);
    signs = {};
    CITIES.forEach(function (c) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "kjn-sign";
      btn.setAttribute("data-neon-sign", c.id);
      btn.setAttribute("aria-label", c.en + " neon sign: fly to " + c.label);
      btn.title = "Fly to " + c.label;
      btn.style.opacity = "0";
      var s = buildSign(c);
      btn.appendChild(s.canvas);
      ["pointerdown", "wheel", "touchstart"].forEach(function (ev) { btn.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        flyToCity(c);
        try { window.dispatchEvent(new CustomEvent("kj-neon-sign", { detail: { city: c.id, label: c.label } })); } catch (err) {}
      });
      layer.appendChild(btn);
      signs[c.id] = { el: btn, sign: s, c: c, visible: false };
    });
  }

  function flyToCity(c) {
    var btns = Array.prototype.slice.call(document.querySelectorAll("button"));
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (b.style.position === "absolute") continue;
      var t = (b.textContent || "").trim().split(" \u00B7 ")[0];
      if (t === c.label) { b.click(); return true; }
    }
    return false;
  }

  function styleChip(btn) {
    var color = "#FF4FD8";
    btn.style.cssText = [
      "padding:6px 11px", "border-radius:999px", "font-size:12px", "font-weight:700", "cursor:pointer",
      "white-space:nowrap", "flex-shrink:0", "transition:all 0.15s ease", "touch-action:pan-x",
      enabled
        ? "border:1px solid " + color + ";background:rgba(255,79,216,0.2);color:#FFF0FC;box-shadow:0 0 12px rgba(255,79,216,0.35)"
        : "border:1px solid rgba(255,255,255,0.18);background:rgba(13,18,38,0.75);color:rgba(218,228,255,0.72);box-shadow:none"
    ].join(";");
    btn.setAttribute("aria-pressed", String(enabled));
  }

  function injectChip() {
    var row = document.querySelector('[data-hscroll-row="filters"]');
    if (!row) return;
    var btn = row.querySelector('[data-neon-chip="true"]');
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-neon-chip", "true");
      btn.textContent = "\uD83D\uDCA1 Neon Signs";
      btn.addEventListener("click", function () {
        enabled = !enabled;
        try { localStorage.setItem(LS_KEY, enabled ? "1" : "0"); } catch (e) {}
        styleChip(btn);
      });
      var guide = row.querySelector('[data-tour-guide-chip="true"]');
      if (guide) row.insertBefore(btn, guide); else row.appendChild(btn);
    }
    chip = btn;
    styleChip(btn);
  }


  function activeChapter() {
    var btns = document.querySelectorAll("button");
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (b.style.borderRadius !== "999px") continue;
      if (b.style.fontWeight !== "600") continue;
      var t = (b.textContent || "").trim().split(" \u00B7 ")[0];
      if (t === "World Route") return "world";
      if (t === "Korea & Japan") return "all";
      if (t === "Seoul") return "seoul";
      if (t === "Osaka") return "osaka";
      if (t === "Kyoto") return "kyoto";
      if (t === "Mt. Fuji / Hakone") return "fuji";
      if (t === "Tokyo") return "tokyo";
    }
    return null;
  }

  function smooth(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    var t = now / 1000;
    mount();
    injectChip();
    if (!layer) return;
    var camInfo = null;
    if (window.__kjMapCam && window.__kjMapCam.cam) {
      camInfo = { cam: window.__kjMapCam.cam, err: 0, w: window.__kjMapCam.w, h: window.__kjMapCam.h };
    } else {
      var R = window.WorldMapGpsRadar;
      camInfo = R && R.getCamera ? R.getCamera() : null;
    }
    var vp = layer.parentElement;
    var w = vp.clientWidth, h = vp.clientHeight;
    if (window.__kjMapCam && window.__kjMapCam.w && window.__kjMapCam.h) {
      w = window.__kjMapCam.w; h = window.__kjMapCam.h;
    }
    var mobile = window.innerWidth <= 720;
    var chapter = activeChapter();
    var placed = [];
    CITIES.forEach(function (c) {
      var S = signs[c.id];
      if (!S) return;
      var alpha = 0, px = 0, py = 0, sw = 0, sh = 0;
      if (enabled && camInfo && camInfo.cam && !(camInfo.err > 12)) {
        var cam = camInfo.cam;
        var ppm = cam.ppm;
        // fade in from the regional "Korea & Japan" view, full at city zoom, fade out when zoomed in close
        var aIn = smooth(0.00009, 0.0003, ppm);
        var aOut = 1 - smooth(1.0, 1.7, ppm);
        alpha = aIn * aOut;
        if (chapter === "world") alpha = 0;
        if (chapter && chapter !== "all" && chapter !== "world" && chapter !== c.id) alpha = 0;
        if (alpha > 0.01) {
          var g = toGlobalXY(c.lat, c.lng);
          var p = project(g[0], g[1], 0, cam, w, h);
          if (p.ok) {
            // screen size: grows with zoom but clamped so it reads at city zoom
            var base = mobile ? 150 : 230;
            var k = Math.max(0.62, Math.min(1.25, Math.pow(ppm / 0.5, 0.35)));
            if (ppm < 0.01) k = Math.max(0.5, Math.min(0.8, Math.pow(ppm / 0.00056, 0.3) * 0.7));
            sw = base * k;
            sh = sw * (190 / 360);
            var lift = sh * 0.62 + (mobile ? 26 : 40) * Math.min(1.4, Math.max(0.6, p.scale / Math.max(ppm, 1e-9)));
            px = p.x; py = p.y - lift;
            if (px < -sw || px > w + sw || py < -sh || py > h + sh) alpha = 0;
          } else alpha = 0;
        }
      }
      if (alpha <= 0.01) {
        if (S.visible) { S.el.style.opacity = "0"; S.el.classList.remove("on"); S.visible = false; }
        return;
      }
      placed.push({ S: S, c: c, alpha: alpha, px: px, py: py, sw: sw, sh: sh });
    });
    if (chapter === "all" && placed.length > 1) {
      placed.sort(function (a, b) { return a.px - b.px; });
      for (var i = 1; i < placed.length; i++) {
        for (var j = 0; j < i; j++) {
          var A = placed[j], B = placed[i];
          var dx = Math.abs(A.px - B.px), dy = Math.abs(A.py - B.py);
          if (dx < (A.sw + B.sw) * 0.46 && dy < (A.sh + B.sh) * 0.72) {
            B.py = A.py - (A.sh * 0.78 + 8);
          }
        }
      }
    }
    placed.forEach(function (P) {
      var S = P.S, c = P.c;
      S.visible = true;
      S.el.classList.add("on");
      S.el.style.width = P.sw.toFixed(1) + "px";
      S.el.style.height = P.sh.toFixed(1) + "px";
      var bob = Math.sin(t * 1.3 + c.lng) * 3;
      var drawX = P.px;
      if (mobile && chapter && chapter !== "all" && chapter !== "world") {
        var minCx = 168 + P.sw / 2;
        if (drawX < minCx) drawX = minCx;
        var maxCx = w - P.sw / 2 - 8;
        if (drawX > maxCx) drawX = maxCx;
      }
      S.el.style.transform = "translate(" + (drawX - P.sw / 2).toFixed(1) + "px," + (P.py - P.sh + bob).toFixed(1) + "px)";
      S.el.style.opacity = P.alpha.toFixed(3);
      if (t - (S.lastRender || 0) > 1 / 30) { renderSign(c, S.sign, t); S.lastRender = t; }
    });
  }

  function init() {
    if (!raf) raf = requestAnimationFrame(frame);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

  window.__kjNeonSigns = {
    get enabled() { return enabled; },
    setEnabled: function (v) { enabled = !!v; if (chip) styleChip(chip); try { localStorage.setItem(LS_KEY, enabled ? "1" : "0"); } catch (e) {} },
    signs: function () { return signs; },
    cities: CITIES.map(function (c) { return c.id; })
  };
})();
