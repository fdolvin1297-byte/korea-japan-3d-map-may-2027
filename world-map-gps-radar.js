/*!
 * world-map-gps-radar.js — GPS + encrypted Crew Radar for the Korea & Japan 3D World Map
 * Self-contained, no dependencies. Auto-mounts on load.
 *
 * The map is a React + Canvas-2D app whose camera lives inside a React closure.
 * This module recovers the live camera every frame by reading the screen positions
 * of the map's own DOM markers (venue pins / city beacons, whose lat/lng are known)
 * and fitting the same projection the map uses:
 *   toGlobalXY(lat,lng) = [(normLng(lng)-133.5)*111320*cos(35.6°), (lat-35.6)*110540]
 * If the host later exposes its camera, call WorldMapGpsRadar.setCameraProvider(fn).
 *
 * Relay: ntfy-compatible HTTPS pub/sub. ntfy.sh rejects browser (Origin) publishes,
 * so the defaults are ntfy.envs.net with ntfy.adminforge.de as fallback.
 */
(function () {
  "use strict";
  if (typeof window === "undefined" || window.WorldMapGpsRadar) return;

  // ---------------------------------------------------------------- config
  var DEFAULT_RELAYS = ["https://ntfy.envs.net", "https://ntfy.adminforge.de"];
  var COUPLES = [
    { name: "Forrest & Steph", color: "#FF4FD8" },
    { name: "Bradford & Jac", color: "#FFB84D" },
    { name: "Josh & Bailey", color: "#52FFC8" }
  ];
  var LS = {
    id: "kj2027.crew.id",
    name: "kj2027.crew.name",
    note: "kj2027.crew.note",
    pass: "kj2027.crew.passcode",
    share: "kj2027.crew.sharing"
  };
  var GLOBAL_LAT = 35.6, GLOBAL_LNG = 133.5;
  var G_MLAT = 110540;
  var G_MLNG = 111320 * Math.cos(GLOBAL_LAT * Math.PI / 180);
  var STALE_MS = 12 * 3600 * 1000;
  var LIVE_MIN_INTERVAL = 20000;

  var CITIES = [
    { id: "seoul", label: "Seoul", lat: 37.564, lng: 126.985 },
    { id: "osaka", label: "Osaka", lat: 34.6695, lng: 135.5015 },
    { id: "kyoto", label: "Kyoto", lat: 35.0045, lng: 135.7725 },
    { id: "fuji", label: "Mt. Fuji / Hakone", lat: 35.365, lng: 138.86 },
    { id: "tokyo", label: "Tokyo", lat: 35.6925, lng: 139.7015 }
  ];
  var CHAPTER_LABELS = {
    "World Route": "world", "Korea & Japan": "all", "Seoul": "seoul", "Osaka": "osaka",
    "Kyoto": "kyoto", "Mt. Fuji / Hakone": "fuji", "Tokyo": "tokyo"
  };
  // World/regional beacons: label prefix -> [lat, lng, wz]
  var BEACONS = [
    { text: "Atlanta · ATL", lat: 33.6407, lng: -84.4277, wz: 0 },
    { text: "Knoxville · TYS", lat: 35.8110, lng: -83.9940, wz: 0 },
    { text: "Minneapolis · MSP", lat: 44.8848, lng: -93.2223, wz: 0 },
    { text: "Seoul", lat: 37.564, lng: 126.985, wz: 0 },
    { text: "Osaka", lat: 34.6695, lng: 135.5015, wz: 0 },
    { text: "Kyoto", lat: 35.0045, lng: 135.7725, wz: 0 },
    { text: "Mt. Fuji / Hakone", lat: 35.365, lng: 138.86, wz: 19500 },
    { text: "Tokyo", lat: 35.6925, lng: 139.7015, wz: 0 }
  ];
  var DEMO = {
    seoul: { lat: 37.5636, lng: 126.9850, acc: 18, label: "Myeongdong, Seoul" },
    osaka: { lat: 34.6687, lng: 135.5013, acc: 18, label: "Dotonbori / Namba, Osaka" },
    kyoto: { lat: 35.0038, lng: 135.7715, acc: 18, label: "Gion-Shijo Bridge, Kyoto" },
    fuji: { lat: 35.4668243, lng: 138.8135153, acc: 20, label: "Bessho SASA, Mt. Fuji" },
    tokyo: { lat: 35.6938, lng: 139.7036, acc: 22, label: "Shinjuku, Tokyo" }
  };
  var DEMO_ORDER = ["seoul", "osaka", "kyoto", "fuji", "tokyo"];
  var DEMO_SHORT = { seoul: "Seoul", osaka: "Osaka", kyoto: "Kyoto", fuji: "Mt. Fuji", tokyo: "Tokyo" };

  // ---------------------------------------------------------------- utils
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, attrs, css) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") e.textContent = attrs[k];
      else if (k === "html") e.innerHTML = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    if (css) e.style.cssText = css;
    return e;
  }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function normLng(lng) { return lng < 0 ? lng + 360 : lng; }
  function toGlobalXY(lat, lng) { return [(normLng(lng) - GLOBAL_LNG) * G_MLNG, (lat - GLOBAL_LAT) * G_MLAT]; }
  function haversine(a, b, c, d) {
    var R = 6371000, p1 = a * Math.PI / 180, p2 = c * Math.PI / 180;
    var dp = (c - a) * Math.PI / 180, dl = (d - b) * Math.PI / 180;
    var h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function fmtDist(m) {
    if (!isFinite(m)) return "";
    if (m < 1000) return Math.round(m) + " m";
    if (m < 100000) return (m / 1000).toFixed(1) + " km";
    return Math.round(m / 1000).toLocaleString() + " km";
  }
  function fmtAgo(ts) {
    var s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 45) return "just now";
    var m = Math.round(s / 60);
    if (m < 60) return m + "m ago";
    var h = Math.round(m / 60);
    if (h < 24) return h + "h ago";
    return Math.round(h / 24) + "d ago";
  }
  function nearestCity(lat, lng) {
    var best = null, bd = Infinity;
    CITIES.forEach(function (c) { var d = haversine(lat, lng, c.lat, c.lng); if (d < bd) { bd = d; best = c; } });
    return { city: best, dist: bd };
  }
  function inKoreaJapan(lat, lng) {
    return (lat > 30.5 && lat < 46.5 && lng > 124 && lng < 147.5);
  }
  function colorFor(name) {
    for (var i = 0; i < COUPLES.length; i++) if (COUPLES[i].name === name) return COUPLES[i].color;
    var h = 0; for (var j = 0; j < name.length; j++) h = (h * 31 + name.charCodeAt(j)) >>> 0;
    return "hsl(" + (h % 360) + ", 90%, 68%)";
  }
  function randomId() {
    var a = new Uint8Array(8); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  function b64u(buf) {
    var b = new Uint8Array(buf), s = "";
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function unb64u(str) {
    var s = str.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // ---------------------------------------------------------------- projection (mirrors the map)
  function project(wx, wy, wz, cam, w, h) {
    var dx = wx - cam.cx, dy = wy - cam.cy;
    var br = cam.bearing * Math.PI / 180, cb = Math.cos(br), sb = Math.sin(br);
    var rx = dx * cb - dy * sb, ry = dx * sb + dy * cb;
    var pr = cam.pitch * Math.PI / 180, cp = Math.cos(pr), sp = Math.sin(pr);
    var fovDist = (Math.max(w, h) * 1.15) / Math.max(0.0001, cam.ppm);
    var depth = fovDist + ry * sp - wz * cp;
    if (depth < fovDist * 0.14) return { x: 0, y: 0, depth: depth, scale: 0, ok: false };
    var scale = cam.ppm * (fovDist / depth);
    return { x: w * 0.5 + rx * scale, y: h * 0.52 - (ry * cp + wz * sp) * scale, depth: depth, scale: scale, ok: true };
  }

  // ---------------------------------------------------------------- venues (scraped from the page bundle so new pins are picked up)
  var venueByName = null;
  function loadVenues() {
    if (venueByName) return venueByName;
    venueByName = {};
    var texts = [];
    $all("script").forEach(function (s) { if (s.textContent && s.textContent.indexOf("city:") >= 0) texts.push(s.textContent); });
    var re = /\{ ?"?id"?: ?"([^"]+)", ?"?city"?: ?"([^"]+)"/g;
    var unesc = function (x) { try { return JSON.parse('"' + x.replace(/\\x([0-9a-fA-F]{2})/g, "\\u00$1") + '"'); } catch (e) { return x; } };
    texts.forEach(function (src) {
      var m;
      while ((m = re.exec(src))) {
        var seg = src.substr(m.index, 3000);
        var end = seg.indexOf("}");
        if (end > 0) seg = seg.substr(0, end);
        var n = /[,{] ?"?name"?: ?"((?:[^"\\]|\\.)*)"/.exec(seg);
        var sh = /[,{] ?"?short"?: ?"((?:[^"\\]|\\.)*)"/.exec(seg);
        var la = /[,{] ?"?lat"?: ?(-?[\d.]+)/.exec(seg), ln = /[,{] ?"?lng"?: ?(-?[\d.]+)/.exec(seg);
        if ((!n && !sh) || !la || !ln) continue;
        var v = { id: m[1], city: m[2], name: unesc((n || sh)[1]), lat: parseFloat(la[1]), lng: parseFloat(ln[1]) };
        if (n) venueByName[unesc(n[1])] = v;
        if (sh && !venueByName[unesc(sh[1])]) venueByName[unesc(sh[1])] = v;
      }
    });
    return venueByName;
  }
  var zonesByLabel = null;
  function loadZones() {
    if (zonesByLabel) return zonesByLabel;
    zonesByLabel = {};
    $all("script").forEach(function (sc) {
      var src = sc.textContent || "";
      var re = /\{ ?"?id"?: ?"(z_[^"]+)", ?"?venueId"?: ?"[^"]*", ?"?city"?: ?"([^"]+)", ?"?label"?: ?"((?:[^"\\]|\\.)*)"/g;
      var m;
      while ((m = re.exec(src))) {
        var seg = src.substr(m.index, 4000);
        var pm = /"?poly"?: ?\[([\s\S]*?)\]\s*\}/.exec(seg);
        if (!pm) continue;
        var pts = [], pr = /\[(-?[\d.]+),(-?[\d.]+)\]/g, q;
        while ((q = pr.exec(pm[1]))) pts.push([parseFloat(q[1]), parseFloat(q[2])]);
        if (!pts.length) continue;
        var la = 0, ln = 0;
        pts.forEach(function (pt) { la += pt[0]; ln += pt[1]; });
        var label;
        try { label = JSON.parse('"' + m[3].replace(/\\x([0-9a-fA-F]{2})/g, "\\u00$1") + '"'); } catch (e) { label = m[3]; }
        zonesByLabel[label] = { id: m[1], city: m[2], lat: la / pts.length, lng: ln / pts.length };
      }
    });
    return zonesByLabel;
  }

  function pinWz(v) {
    if (v.city === "fuji") return 120;
    if (v.city === "seoul") return 22; // + terrain; robust fit absorbs the small offset
    return 22;
  }

  // ---------------------------------------------------------------- camera recovery
  var cameraProvider = null;
  var lastCam = null, lastFit = { anchors: 0, err: Infinity, t: 0 };

  function viewport() {
    var vp = $("[data-map-viewport]");
    if (vp) return vp;
    // Private canvas version has no data-map-viewport attribute: use the map canvas's wrapper.
    var canvases = $all("canvas");
    for (var i = 0; i < canvases.length; i++) {
      var par = canvases[i].parentElement;
      if (par && par.querySelector("canvas") === canvases[i] && canvases[i].clientWidth > 200) return par;
    }
    return null;
  }
  function mapCanvas() { var vp = viewport(); return vp ? $("canvas", vp) : null; }

  function collectAnchors(vp) {
    var venues = loadVenues();
    var anchors = [];
    $all("button[aria-label]", vp).forEach(function (b) {
      var v = venues[b.getAttribute("aria-label")];
      if (!v || v.city === "atl") return;
      var wrap = b.parentElement;
      if (!wrap || wrap.style.position !== "absolute" || wrap.style.left === "") return;
      if (v.id === "disneyland" || v.id === "disneysea") return; // landmark pins can be offset onto the 3D castle
      var g = toGlobalXY(v.lat, v.lng);
      anchors.push({ wx: g[0], wy: g[1], wz: pinWz(v), x: parseFloat(wrap.style.left), y: parseFloat(wrap.style.top), kind: "pin", city: v.city });
    });
    if (anchors.length >= 3) return anchors;
    // Zone labels drawn on the map (centroid of the zone polygon, wz 12)
    var zones = loadZones();
    var zoneAnchors = [];
    $all("button", vp).forEach(function (b) {
      if (b.style.position !== "absolute" || b.style.left === "" || b.style.left.indexOf("%") >= 0) return;
      var t = (b.textContent || "").trim();
      Object.keys(zones).forEach(function (label) {
        var z = zones[label];
        if (z.id === "z_disney" || z.id === "z_ikebukuro") return;
        if (t === label || t.indexOf(label + " ·") === 0 || t.indexOf(label + "·") === 0) {
          var g = toGlobalXY(z.lat, z.lng);
          zoneAnchors.push({ wx: g[0], wy: g[1], wz: 12, x: parseFloat(b.style.left), y: parseFloat(b.style.top), kind: "zone" });
        }
      });
    });
    var combo = anchors.concat(zoneAnchors);
    if (combo.length >= 3) return combo;
    // World / regional beacons
    var beacons = [];
    $all("button", vp).forEach(function (b) {
      if (b.style.position !== "absolute" || b.style.left === "") return;
      var t = (b.textContent || "").trim();
      for (var i = 0; i < BEACONS.length; i++) {
        var bc = BEACONS[i];
        if (t.indexOf(bc.text) === 0 && (bc.text.length > 8 || t.indexOf(bc.text + " ·") === 0)) {
          var g = toGlobalXY(bc.lat, bc.lng);
          beacons.push({ wx: g[0], wy: g[1], wz: bc.wz, x: parseFloat(b.style.left), y: parseFloat(b.style.top), kind: "beacon" });
          break;
        }
      }
    });
    combo = combo.concat(beacons);
    return combo.length >= anchors.length ? combo : anchors;
  }

  function residuals(p, anchors, w, h) {
    var cam = { cx: p[0], cy: p[1], ppm: Math.exp(p[2]), pitch: p[3], bearing: p[4] };
    var r = [];
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i];
      var q = project(a.wx, a.wy, a.wz, cam, w, h);
      if (!q.ok) { r.push(1e4, 1e4); continue; }
      r.push(q.x - a.x, q.y - a.y);
    }
    return r;
  }
  function cost(p, anchors, w, h, robust) {
    var r = residuals(p, anchors, w, h), c = 0;
    for (var i = 0; i < r.length; i += 2) {
      var d = Math.hypot(r[i], r[i + 1]);
      c += robust ? (d < 6 ? d * d : 12 * d - 36) : d * d; // Huber
    }
    if (p[3] < -1 || p[3] > 80) c += 1e6;
    return c;
  }
  // Levenberg–Marquardt with numeric Jacobian
  function lm(p0, anchors, w, h, robust, iters) {
    var p = p0.slice(), lambda = 1e-3;
    var steps = [50, 50, 0.01, 0.5, 0.5];
    var best = cost(p, anchors, w, h, robust);
    for (var it = 0; it < iters; it++) {
      var r = residuals(p, anchors, w, h);
      var n = 5, J = [], k, j;
      for (k = 0; k < n; k++) {
        var pp = p.slice(); pp[k] += steps[k];
        var rp = residuals(pp, anchors, w, h);
        var col = [];
        for (j = 0; j < r.length; j++) col.push((rp[j] - r[j]) / steps[k]);
        J.push(col);
      }
      // weights for robust loss
      var wgt = [];
      for (j = 0; j < r.length; j += 2) {
        var d = Math.hypot(r[j], r[j + 1]);
        var ww = robust && d > 6 ? Math.sqrt(6 / d) : 1;
        wgt.push(ww, ww);
      }
      var A = [], g = [];
      for (k = 0; k < n; k++) {
        A.push([]);
        var gk = 0;
        for (var m = 0; m < n; m++) {
          var s = 0;
          for (j = 0; j < r.length; j++) s += J[k][j] * J[m][j] * wgt[j] * wgt[j];
          A[k].push(s);
        }
        for (j = 0; j < r.length; j++) gk += J[k][j] * r[j] * wgt[j] * wgt[j];
        g.push(gk);
      }
      var improved = false;
      for (var tries = 0; tries < 6 && !improved; tries++) {
        var M = A.map(function (row, i) { var c = row.slice(); c[i] += lambda * (row[i] + 1e-12); return c; });
        var delta = solve(M, g.map(function (x) { return -x; }));
        if (!delta) { lambda *= 10; continue; }
        var cand = p.map(function (v, i) { return v + delta[i]; });
        var cc = cost(cand, anchors, w, h, robust);
        if (cc < best) { p = cand; best = cc; lambda = Math.max(1e-9, lambda / 3); improved = true; }
        else lambda *= 8;
      }
      if (!improved) break;
    }
    return { p: p, cost: best };
  }
  function solve(A, b) {
    var n = b.length, M = A.map(function (r, i) { return r.concat([b[i]]); });
    for (var c = 0; c < n; c++) {
      var piv = c;
      for (var r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      if (Math.abs(M[piv][c]) < 1e-18) return null;
      var tmp = M[c]; M[c] = M[piv]; M[piv] = tmp;
      for (r = 0; r < n; r++) {
        if (r === c) continue;
        var f = M[r][c] / M[c][c];
        for (var k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map(function (r, i) { return r[n] / r[i]; });
  }
  function rms(p, anchors, w, h) {
    var r = residuals(p, anchors, w, h), ds = [];
    for (var i = 0; i < r.length; i += 2) ds.push(Math.hypot(r[i], r[i + 1]));
    ds.sort(function (a, b) { return a - b; });
    return ds.length ? ds[Math.floor(ds.length / 2)] : Infinity; // median error
  }

  function fitCamera(anchors, w, h) {
    if (anchors.length < 3) return null;
    var starts = [];
    if (lastCam) starts.push([lastCam.cx, lastCam.cy, Math.log(lastCam.ppm), lastCam.pitch, lastCam.bearing]);
    // centroid & spread
    var mx = 0, my = 0;
    anchors.forEach(function (a) { mx += a.wx; my += a.wy; });
    mx /= anchors.length; my /= anchors.length;
    var spread = 0;
    anchors.forEach(function (a) { spread = Math.max(spread, Math.hypot(a.wx - mx, a.wy - my)); });
    var ppmGuess = spread > 0 ? Math.min(2, Math.max(1e-5, (Math.min(w, h) * 0.4) / spread)) : 0.5;
    [0, 30, 50].forEach(function (pitch) {
      [0, -18].forEach(function (bearing) {
        starts.push([mx, my, Math.log(ppmGuess), pitch, bearing]);
      });
    });
    // linear estimate ignoring perspective (good when anchors are near the centre)
    var best = null;
    starts.forEach(function (s) {
      var res = lm(s, anchors, w, h, false, 40);
      if (!best || res.cost < best.cost) best = res;
    });
    if (!best) return null;
    best = lm(best.p, anchors, w, h, true, 25);
    var err = rms(best.p, anchors, w, h);
    var cam = { cx: best.p[0], cy: best.p[1], ppm: Math.exp(best.p[2]), pitch: best.p[3], bearing: best.p[4] };
    if (!(err < 40) || !isFinite(cam.ppm) || cam.pitch < -2 || cam.pitch > 85) return null;
    return { cam: cam, err: err };
  }

  function currentCamera() {
    var cv = mapCanvas();
    if (!cv) return null;
    var w = cv.clientWidth, h = cv.clientHeight;
    if (cameraProvider) {
      try { var c = cameraProvider(); if (c && c.cam) return { cam: c.cam, w: c.w || w, h: c.h || h, err: 0 }; } catch (e) {}
    }
    var vp = viewport();
    var anchors = collectAnchors(vp);
    var sig = anchors.map(function (a) { return a.x.toFixed(1) + "," + a.y.toFixed(1); }).join(";") + "|" + w + "x" + h;
    if (sig === lastFit.sig && lastCam) return { cam: lastCam, w: w, h: h, err: lastFit.err };
    var fit = fitCamera(anchors, w, h);
    if (fit) {
      lastCam = fit.cam;
      lastFit = { anchors: anchors.length, err: fit.err, sig: sig, t: Date.now() };
      return { cam: fit.cam, w: w, h: h, err: fit.err };
    }
    lastFit.sig = sig;
    if (lastCam && anchors.length >= 2) return { cam: lastCam, w: w, h: h, err: lastFit.err, stale: true };
    return null;
  }

  // ---------------------------------------------------------------- crypto
  var te = new TextEncoder(), td = new TextDecoder();
  async function deriveRoom(passcode) {
    var pc = String(passcode).trim();
    var hash = await crypto.subtle.digest("SHA-256", te.encode("kj2027-crew:" + pc));
    var topic = "kj2027" + b64u(hash).replace(/[^A-Za-z0-9]/g, "").slice(0, 30);
    var base = await crypto.subtle.importKey("raw", te.encode(pc), "PBKDF2", false, ["deriveKey"]);
    var salt = await crypto.subtle.digest("SHA-256", te.encode("kj2027-crew-salt:" + pc));
    var key = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: salt, iterations: 150000, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    return { topic: topic, key: key };
  }
  async function encryptJSON(key, obj, topic) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv, additionalData: te.encode(topic) }, key, te.encode(JSON.stringify(obj)));
    return "kj1." + b64u(iv) + "." + b64u(ct);
  }
  async function decryptJSON(key, str, topic) {
    if (typeof str !== "string" || str.indexOf("kj1.") !== 0) return null;
    var parts = str.split(".");
    if (parts.length !== 3) return null;
    try {
      var pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(parts[1]), additionalData: te.encode(topic) }, key, unb64u(parts[2]));
      return JSON.parse(td.decode(pt));
    } catch (e) { return null; }
  }

  // ---------------------------------------------------------------- relay
  var relays = DEFAULT_RELAYS.slice();
  var activeRelay = null;
  async function publish(topic, body) {
    var order = activeRelay ? [activeRelay].concat(relays.filter(function (r) { return r !== activeRelay; })) : relays;
    var lastErr = null;
    for (var i = 0; i < order.length; i++) {
      try {
        var res = await fetch(order[i] + "/" + topic, { method: "POST", body: body, headers: { "Content-Type": "text/plain" } });
        if (res.ok) { activeRelay = order[i]; return order[i]; }
        lastErr = new Error("HTTP " + res.status);
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("No relay reachable");
  }
  async function pollRelay(relay, topic) {
    var res = await fetch(relay + "/" + topic + "/json?poll=1&since=12h", { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    var txt = await res.text();
    return txt.split("\n").filter(Boolean).map(function (l) { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
  }

  // ---------------------------------------------------------------- state
  var state = {
    me: null,            // {lat,lng,acc,ts,demo}
    watchId: null,
    locating: false,
    demo: null,
    myId: lsGet(LS.id) || (function () { var id = randomId(); lsSet(LS.id, id); return id; })(),
    name: lsGet(LS.name) || "",
    note: lsGet(LS.note) || "",
    passcode: "",
    room: null,
    crew: {},            // id -> record
    sharing: false,
    shareWatch: null,
    lastSent: 0,
    lastSentPos: null,
    sse: [],
    pollTimer: null,
    seen: {},
    joined: false
  };

  // invite link #crew=<passcode>
  function readInvite() {
    var m = /(?:^|[#&])crew=([^&]+)/.exec(location.hash || "");
    if (m) {
      try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
    }
    return null;
  }

  // ---------------------------------------------------------------- UI
  var ui = {};
  var CSS = "" +
    ".kjgps{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#EEF4FF;font-size:12px}" +
    ".kjgps *{box-sizing:border-box}" +
    ".kjgps-btn{min-height:36px;padding:6px 11px;border-radius:10px;border:1.5px solid rgba(56,242,255,.65);background:rgba(5,9,22,.92);color:#38F2FF;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.5);touch-action:manipulation;white-space:nowrap}" +
    ".kjgps-btn.on{background:#16434d;color:#fff}" +
    ".kjgps-btn.pink{border-color:rgba(255,79,216,.7);color:#FF7FE3}" +
    ".kjgps-btn.pink.on{background:#4a1740;color:#fff}" +
    ".kjgps-btn.sm{min-height:30px;padding:4px 9px;font-size:11.5px}" +
    ".kjgps-btn[disabled]{opacity:.5;cursor:default}" +
    ".kjgps-panel{position:absolute;background:rgba(5,9,22,.95);border:1px solid rgba(56,242,255,.55);border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.55);padding:10px;z-index:40}" +
    ".kjgps-panel input,.kjgps-panel select{width:100%;min-height:34px;border-radius:8px;border:1px solid rgba(255,255,255,.22);background:#151b30;color:#EEF4FF;padding:5px 8px;font-size:13px}" +
    ".kjgps-panel label{display:block;font-size:11px;color:rgba(210,224,255,.75);margin:7px 0 3px}" +
    ".kjgps-toast{position:absolute;left:50%;transform:translateX(-50%);top:58px;max-width:min(440px,calc(100% - 24px));background:rgba(5,9,22,.96);border:1px solid rgba(56,242,255,.6);border-radius:12px;padding:9px 12px;z-index:60;box-shadow:0 8px 28px rgba(0,0,0,.55);font-size:12.5px;line-height:1.4}" +
    ".kjgps-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}" +
    ".kjgps-marker{position:absolute;left:0;top:0;pointer-events:none;z-index:9;will-change:transform}" +
    ".kjgps-label{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);white-space:nowrap;padding:2px 7px;border-radius:7px;background:rgba(7,10,26,.92);font-size:10.5px;font-weight:700;box-shadow:0 0 10px rgba(0,0,0,.4)}" +
    ".kjgps-nav{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:2px;width:100%;max-width:100%;min-width:0;box-sizing:border-box}" +
    ".kjgps-nav a{display:inline-flex;align-items:center;justify-content:center;gap:4px;flex:1 1 auto;min-height:44px;max-width:100%;padding:6px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#EEF4FF;font-size:12.5px;font-weight:700;line-height:1.2;text-align:center;text-decoration:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent;box-sizing:border-box}" +
    ".kjgps-nav a.kjgps-nav-primary{background:rgba(56,242,255,.14);border-color:rgba(56,242,255,.65);color:#8CF6FF}" +
    ".kjgps-nav a.naver{background:rgba(3,199,90,.16);border-color:rgba(52,224,128,.65);color:#8CF5B8}" +
    ".kjgps-nav a.kjgps-nav-web{flex:0 0 auto;min-width:44px;padding:6px 10px;font-size:11.5px}" +
    ".kjgps-nav a.kjgps-nav-attention{border-color:#8CF6FF;background:rgba(56,242,255,.2)}" +
    ".kjgps-nav a:hover,.kjgps-nav a:active{background:rgba(140,246,255,.22)}" +
    ".kjgps-nav a:focus-visible{outline:2px solid #fff;outline-offset:2px}" +
    ".kjgps-crew-nav{margin-top:7px}" +
    ".kjgps-crew-nav a{padding-left:8px;padding-right:8px;font-size:11.5px}" +
    ".kjgps-nav button.kjgps-nav-walk{display:inline-flex;align-items:center;justify-content:center;gap:4px;flex:1 1 auto;min-height:44px;max-width:100%;padding:6px 11px;border-radius:8px;border:1px solid rgba(123,232,224,.7);background:rgba(42,190,180,.18);color:#A6FFF8;font:600 12px/1.15 inherit;cursor:pointer;white-space:nowrap;box-sizing:border-box}" +
    ".kjgps-nav button.kjgps-nav-walk:hover,.kjgps-nav button.kjgps-nav-walk:active{background:rgba(123,232,224,.28)}" +
    ".kjgps-nav button.kjgps-nav-walk.loading{opacity:.72;cursor:wait}" +
    ".kjgps-route-banner{position:fixed;left:12px;bottom:14px;z-index:9999;max-width:min(380px,calc(100vw - 24px));background:rgba(12,17,28,.93);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(56,242,255,.55);border-radius:12px;box-shadow:0 8px 26px rgba(0,0,0,.55);color:#E8F6FF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:10px 12px;display:none}" +
    ".kjgps-route-head{display:flex;align-items:center;justify-content:space-between;gap:8px}" +
    ".kjgps-route-title{font-size:12.5px;font-weight:700;color:#8CF6FF;line-height:1.25}" +
    ".kjgps-route-meta{font-size:11.5px;color:#C8DCFA;margin-top:3px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}" +
    ".kjgps-route-actions{display:flex;gap:6px;align-items:center;margin-top:7px;flex-wrap:wrap}" +
    ".kjgps-route-pill{border:1px solid rgba(140,246,255,.45);background:rgba(56,242,255,.12);color:#BDF8FF;border-radius:999px;padding:4px 10px;font-size:11px;font-weight:600;cursor:pointer}" +
    ".kjgps-route-pill.clear{border-color:rgba(255,120,120,.55);background:rgba(255,90,90,.16);color:#FFC4C4}" +
    ".kjgps-route-steps{margin:8px 0 0;padding:7px 0 0 18px;border-top:1px solid rgba(140,246,255,.2);max-height:180px;overflow-y:auto;font-size:11.5px;line-height:1.4;color:#DCEAFF;display:none}" +
    ".kjgps-route-steps.open{display:block}" +
    ".kjgps-route-steps li{margin-bottom:4px}" +
    ".kjgps-crew-item{display:flex;align-items:center;gap:8px;padding:6px 4px;border-top:1px solid rgba(255,255,255,.08)}" +
    ".kjgps-dot{width:11px;height:11px;border-radius:50%;flex:none;border:2px solid #fff}" +
    "@keyframes kjgpsPulse{0%{transform:translate(-50%,-50%) scale(.4);opacity:.9}100%{transform:translate(-50%,-50%) scale(2.4);opacity:0}}";

  function toast(msg, actions, ms) {
    if (!ui.toast) return;
    ui.toast.innerHTML = "";
    ui.toast.appendChild(el("div", { text: msg }));
    if (actions && actions.length) {
      var row = el("div", { "class": "kjgps-row" }, "margin-top:7px");
      actions.forEach(function (a) {
        var b = el("button", { type: "button", "class": "kjgps-btn sm", text: a.label });
        b.onclick = function () { hideToast(); a.fn(); };
        row.appendChild(b);
      });
      var x = el("button", { type: "button", "class": "kjgps-btn sm", text: "Dismiss", "aria-label": "Dismiss" });
      x.onclick = hideToast;
      row.appendChild(x);
      ui.toast.appendChild(row);
    }
    ui.toast.style.display = "block";
    clearTimeout(ui.toastTimer);
    if (ms !== 0) ui.toastTimer = setTimeout(hideToast, ms || (actions ? 14000 : 5000));
  }
  function hideToast() { if (ui.toast) ui.toast.style.display = "none"; }

  function buildUI() {
    var vp = viewport();
    if (!vp || ui.root) return !!ui.root;
    var style = el("style"); style.textContent = CSS; document.head.appendChild(style);

    var root = el("div", { "class": "kjgps", "data-gps-radar": "true" });
    ui.root = root;

    // overlay layer for markers (inside viewport so it pans with nothing; markers positioned in viewport px)
    var layer = el("div", { "data-gps-layer": "true" }, "position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:9");
    vp.appendChild(layer);
    ui.layer = layer;

    // control stack, bottom-left of the viewport
    var stack = el("div", { "class": "kjgps" }, "position:absolute;left:10px;bottom:12px;z-index:35;display:flex;flex-direction:column;align-items:flex-start;gap:6px;max-width:calc(100% - 80px)");
    stack.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    stack.addEventListener("wheel", function (e) { e.stopPropagation(); });
    vp.appendChild(stack);
    ui.stack = stack;

    var readout = el("div", { "data-gps-readout": "true" }, "display:none;background:rgba(5,9,22,.92);border:1px solid rgba(56,242,255,.45);border-radius:10px;padding:5px 9px;font-size:11.5px;line-height:1.35;max-width:280px");
    stack.appendChild(readout); ui.readout = readout;

    var row = el("div", { "class": "kjgps-row" });
    stack.appendChild(row);
    var locate = el("button", { type: "button", "class": "kjgps-btn", text: "📍 Locate Me", "aria-label": "Locate Me" });
    locate.onclick = toggleLocate;
    row.appendChild(locate); ui.locate = locate;
    var jump = el("button", { type: "button", "class": "kjgps-btn sm", text: "Jump to Me" });
    jump.style.display = "none";
    jump.onclick = jumpToMe;
    row.appendChild(jump); ui.jump = jump;
    var crewBtn = el("button", { type: "button", "class": "kjgps-btn pink", text: "👥 Crew Radar", "aria-label": "Crew Radar" });
    crewBtn.onclick = function () { toggleCrewPanel(); };
    row.appendChild(crewBtn); ui.crewBtn = crewBtn;

    // Test GPS presets (Seoul / Osaka / Kyoto / Mt. Fuji / Tokyo)
    var testWrap = el("div", { "class": "kjgps" }, "position:relative;display:inline-flex");
    var testBtn = el("button", { type: "button", "class": "kjgps-btn", text: "🧪 Test GPS", "aria-label": "Test GPS", "aria-expanded": "false", "data-test-gps": "true" });
    var testMenu = el("div", { "class": "kjgps-testgps-menu", "data-test-gps-menu": "true", role: "menu" });
    testMenu.style.cssText = "position:absolute;left:0;bottom:calc(100% + 6px);display:none;flex-direction:column;gap:5px;padding:8px;border-radius:12px;background:rgba(5,9,22,.97);border:1px solid rgba(77,163,255,.6);box-shadow:0 8px 26px rgba(0,0,0,.55);z-index:45;min-width:176px";
    testMenu.appendChild(el("div", { text: "Drop a test blue dot in:" }, "font-size:11px;color:rgba(210,224,255,.75);padding:0 2px 2px"));
    DEMO_ORDER.forEach(function (id) {
      var b = el("button", { type: "button", "class": "kjgps-btn sm", text: "📍 " + DEMO_SHORT[id], "data-test-gps-city": id, role: "menuitem" });
      b.style.textAlign = "left";
      b.onclick = function () { testMenu.style.display = "none"; testBtn.setAttribute("aria-expanded", "false"); setDemo(id); };
      testMenu.appendChild(b);
    });
    testBtn.onclick = function () {
      var openNow = testMenu.style.display === "flex";
      testMenu.style.display = openNow ? "none" : "flex";
      testBtn.setAttribute("aria-expanded", openNow ? "false" : "true");
    };
    testWrap.appendChild(testMenu);
    testWrap.appendChild(testBtn);
    row.appendChild(testWrap);
    ui.testBtn = testBtn;

    // crew panel
    var panel = el("div", { "class": "kjgps kjgps-panel", "data-crew-panel": "true" }, "display:none;left:10px;bottom:96px;width:300px;max-width:calc(100% - 20px);max-height:calc(100% - 120px);overflow:auto");
    panel.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    panel.addEventListener("wheel", function (e) { e.stopPropagation(); });
    vp.appendChild(panel); ui.panel = panel;

    var toastEl = el("div", { "class": "kjgps kjgps-toast", role: "status" }, "display:none");
    vp.appendChild(toastEl); ui.toast = toastEl;

    renderCrewPanel();
    return true;
  }

  // ---------------------------------------------------------------- locate me
  function toggleLocate() {
    if (state.locating) { stopLocate(); return; }
    startLocate();
  }
  function startLocate() {
    if (!navigator.geolocation) { toast("This browser doesn't support GPS location."); return; }
    if (!window.isSecureContext) { toast("GPS needs HTTPS — open the https:// GitHub Pages link."); return; }
    state.locating = true;
    state.demo = null;
    ui.locate.classList.add("on");
    ui.locate.textContent = "📍 Locating…";
    state.watchId = navigator.geolocation.watchPosition(function (pos) {
      if (state.demo) return;
      onPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy || 0, ts: pos.timestamp || Date.now(), demo: false });
    }, function (err) {
      var msg = err && err.code === 1 ? "Location permission was denied. Allow location for this site in Safari settings, or try a demo spot:" :
        "Couldn't get a GPS fix (" + (err && err.message ? err.message : "unknown error") + "). Try a demo spot:";
      ui.locate.textContent = "📍 Locate Me";
      ui.locate.classList.remove("on");
      state.locating = false;
      toast(msg, demoActions(), 0);
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  }
  function stopLocate() {
    if (state.watchId != null) navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
    state.locating = false;
    state.demo = null;
    state.me = null;
    ui.locate.textContent = "📍 Locate Me";
    ui.locate.classList.remove("on");
    ui.jump.style.display = "none";
    ui.readout.style.display = "none";
  }
  function demoActions() {
    return DEMO_ORDER.map(function (id) {
      return { label: "Test GPS in " + DEMO_SHORT[id], fn: function () { setDemo(id); } };
    });
  }
  function setDemo(which) {
    var d = DEMO[which];
    if (!d) return;
    state.demo = which;
    state.locating = true;
    ui.locate.classList.add("on");
    onPosition({ lat: d.lat, lng: d.lng, acc: d.acc, ts: Date.now(), demo: which });
    toast("Demo GPS: " + d.label + ". Tap 📍 again to go back to your real location.", null, 5000);
    flyChapter(which);
  }
  function onPosition(p) {
    var first = !state.me;
    state.me = p;
    ui.locate.textContent = p.demo ? "📍 Demo GPS" : "📍 GPS On";
    ui.jump.style.display = "";
    updateReadout();
    if (first && !p.demo && !inKoreaJapan(p.lat, p.lng)) {
      var nc = nearestCity(p.lat, p.lng);
      toast("📍 Found you — you're about " + fmtDist(nc.dist) + " from " + nc.city.label + ", outside Korea & Japan. Your blue dot shows on the World Route view. Want to preview it on the trip map?", demoActions(), 0);
    }
    if (state.sharing) maybeSendLive();
  }
  function updateReadout() {
    if (!state.me) { ui.readout.style.display = "none"; return; }
    var p = state.me;
    var nc = nearestCity(p.lat, p.lng);
    var where = nc.dist < 25000 ? "in " + nc.city.label : fmtDist(nc.dist) + " from " + nc.city.label;
    ui.readout.innerHTML = "<b style='color:#4DA3FF'>" + (p.demo ? "Demo location" : "You") + "</b> · " + where +
      "<br><span style='opacity:.75'>" + p.lat.toFixed(5) + ", " + p.lng.toFixed(5) + (p.acc ? " · ±" + Math.round(p.acc) + " m" : "") + "</span>";
    ui.readout.style.display = "block";
  }
  function chapterButtons() {
    return $all("button").filter(function (b) {
      var t = (b.textContent || "").trim();
      var label = t.split(" · ")[0];
      return CHAPTER_LABELS[label] && /·/.test(t) && b.style.position !== "absolute";
    });
  }
  function flyChapter(id) {
    var btns = chapterButtons();
    for (var i = 0; i < btns.length; i++) {
      var label = (btns[i].textContent || "").trim().split(" · ")[0];
      if (CHAPTER_LABELS[label] === id) { btns[i].click(); return true; }
    }
    return false;
  }
  function jumpToMe() {
    if (!state.me) return;
    var p = state.me;
    if (!inKoreaJapan(p.lat, p.lng)) { flyChapter("world"); toast("Jumped to the World Route view — you're outside Korea & Japan right now."); return; }
    var nc = nearestCity(p.lat, p.lng);
    flyChapter(nc.city.id);
    toast("Jumped to the " + nc.city.label + " view — your blue dot is " + fmtDist(nc.dist) + " from its center.");
  }

  // ---------------------------------------------------------------- navigation links
  function appleMapsUrl(lat, lng, name) {
    return "https://maps.apple.com/?daddr=" + lat + "," + lng + "&dirflg=w" + (name ? "&q=" + encodeURIComponent(name) : "");
  }
  function googleMapsUrl(lat, lng, mode) { return "https://www.google.com/maps/dir/?api=1&destination=" + lat + "," + lng + "&travelmode=" + (mode || "transit"); }
  function isMobileMapDevice() {
    var ua = navigator.userAgent || "";
    return /Android|iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  // ---------------------------------------------------------------- on-demand OSRM walking route layer
  var WALK_ORIGINS = {
    seoul: { lat: 37.5600276, lng: 126.9795778, label: "L'Escape Hotel", hub: { lat: 37.5636, lng: 126.9827, label: "Myeongdong" } },
    kyoto: { lat: 35.00272, lng: 135.77311, label: "Kyoto Granbell", hub: { lat: 35.0044, lng: 135.7745, label: "Gion & Pontocho" } },
    fuji: { lat: 35.4668243, lng: 138.8135153, label: "Bessho SASA", hub: { lat: 35.4982, lng: 138.7687, label: "Kawaguchiko Stn" } },
    tokyo: { lat: 35.6854, lng: 139.6908, label: "Park Hyatt Tokyo", hub: { lat: 35.6938, lng: 139.7034, label: "Shinjuku" } },
    osaka: { lat: 34.6687, lng: 135.5013, label: "Dotonbori", hub: { lat: 34.6873, lng: 135.5262, label: "Osaka Castle" } }
  };
  var routeBannerEl = null;

  function haversineMeters(lat1, lng1, lat2, lng2) {
    var R = 6371000, dLat = (lat2 - lat1) * Math.PI / 180, dLng = (lng2 - lng1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDist(m) {
    return m >= 1000 ? (m / 1000).toFixed(2) + " km" : Math.round(m) + " m";
  }

  function formatStep(step) {
    var m = step.maneuver || {};
    var type = m.type || "continue";
    var mod = m.modifier ? " " + m.modifier : "";
    var road = step.name ? " onto " + step.name : "";
    var dist = step.distance > 15 ? " (" + formatDist(step.distance) + ")" : "";
    if (type === "depart") return "Head" + mod + (step.name ? " on " + step.name : "") + dist;
    if (type === "arrive") return "Arrive at destination";
    if (type === "turn") return "Turn" + mod + road + dist;
    if (type === "end of road") return "At end of road, turn" + mod + road + dist;
    if (type === "fork") return "Keep" + mod + road + dist;
    return "Continue" + mod + road + dist;
  }

  function pickWalkOrigin(destLat, destLng, city) {
    if (state.me && isFinite(state.me.lat) && isFinite(state.me.lng)) {
      var dMe = haversineMeters(state.me.lat, state.me.lng, destLat, destLng);
      if (dMe <= 15000 && dMe >= 20) {
        return { lat: state.me.lat, lng: state.me.lng, label: state.me.demo ? "Test GPS" : "Live GPS" };
      }
    }
    var base = WALK_ORIGINS[city] || WALK_ORIGINS[nearestCity(destLat, destLng).city.id] || WALK_ORIGINS.kyoto;
    if (haversineMeters(base.lat, base.lng, destLat, destLng) < 35 && base.hub) {
      return { lat: base.hub.lat, lng: base.hub.lng, label: base.hub.label };
    }
    return { lat: base.lat, lng: base.lng, label: base.label };
  }

  function clearWalkRoute() {
    window.__kjWalkRoute = null;
    if (routeBannerEl) routeBannerEl.style.display = "none";
  }

  function ensureRouteBanner() {
    if (routeBannerEl && routeBannerEl.isConnected) return routeBannerEl;
    routeBannerEl = el("div", { "class": "kjgps kjgps-route-banner", "data-walk-route-banner": "true", role: "region", "aria-label": "Walking route" });
    ["click", "pointerdown", "touchstart", "wheel"].forEach(function (t) {
      routeBannerEl.addEventListener(t, function (e) { e.stopPropagation(); });
    });
    document.body.appendChild(routeBannerEl);
    return routeBannerEl;
  }

  function renderRouteBanner(route) {
    var box = ensureRouteBanner();
    box.textContent = "";
    var head = el("div", { "class": "kjgps-route-head" });
    head.appendChild(el("div", { "class": "kjgps-route-title", text: "Walking from " + route.fromLabel + " \u2192 " + route.toLabel }));
    box.appendChild(head);

    var meta = el("div", { "class": "kjgps-route-meta" });
    meta.appendChild(el("span", { text: "\u{1F6B6} " + route.walkMin + " min" }));
    meta.appendChild(el("span", { text: "\xB7 " + formatDist(route.distanceM) }));
    if (route.dashed) meta.appendChild(el("span", { text: "\xB7 Straight-line estimate" }));
    box.appendChild(meta);

    var actions = el("div", { "class": "kjgps-route-actions" });
    var stepsList = el("ol", { "class": "kjgps-route-steps" });
    (route.steps || []).forEach(function (s) {
      stepsList.appendChild(el("li", { text: s }));
    });
    if (route.steps && route.steps.length) {
      var toggleBtn = el("button", { type: "button", "class": "kjgps-route-pill", text: "Steps (" + route.steps.length + ") \u25BE" });
      toggleBtn.addEventListener("click", function () {
        var open = stepsList.classList.toggle("open");
        toggleBtn.textContent = "Steps (" + route.steps.length + ") " + (open ? "\u25B4" : "\u25BE");
      });
      actions.appendChild(toggleBtn);
    }
    var clearBtn = el("button", { type: "button", "class": "kjgps-route-pill clear", text: "Clear Route" });
    clearBtn.addEventListener("click", clearWalkRoute);
    actions.appendChild(clearBtn);
    box.appendChild(actions);
    if (route.steps && route.steps.length) box.appendChild(stepsList);
    box.style.display = "block";
  }

  function showWalkRoute(destLat, destLng, destName, city, btnEl) {
    var origin = pickWalkOrigin(destLat, destLng, city);
    if (btnEl) { btnEl.classList.add("loading"); btnEl.textContent = "Routing\u2026"; }
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : null;
    var url = "https://router.project-osrm.org/route/v1/foot/" +
      origin.lng + "," + origin.lat + ";" + destLng + "," + destLat +
      "?overview=full&geometries=geojson&steps=true";

    fetch(url, ctrl ? { signal: ctrl.signal } : undefined)
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (data) {
        if (timer) clearTimeout(timer);
        if (!data || !data.routes || !data.routes.length) throw new Error("No route");
        var rt = data.routes[0];
        var pts = (rt.geometry && rt.geometry.coordinates || []).map(function (c) { return [c[1], c[0]]; });
        if (pts.length < 2) throw new Error("Short geometry");
        var rawSteps = (rt.legs && rt.legs[0] && rt.legs[0].steps) || [];
        var steps = rawSteps.map(formatStep).filter(Boolean);
        var routeObj = {
          pts: pts,
          dashed: false,
          fromLabel: origin.label,
          toLabel: destName,
          distanceM: rt.distance || haversineMeters(origin.lat, origin.lng, destLat, destLng),
          walkMin: Math.max(1, Math.round((rt.distance || haversineMeters(origin.lat, origin.lng, destLat, destLng)) / 80)),
          steps: steps.length ? steps : ["Follow glowing street path to " + destName]
        };
        window.__kjWalkRoute = routeObj;
        renderRouteBanner(routeObj);
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        var straightM = haversineMeters(origin.lat, origin.lng, destLat, destLng);
        var estM = Math.round(straightM * 1.22);
        var routeObj = {
          pts: [[origin.lat, origin.lng], [destLat, destLng]],
          dashed: true,
          fromLabel: origin.label,
          toLabel: destName,
          distanceM: estM,
          walkMin: Math.max(1, Math.round(estM / 80)),
          steps: ["Offline/rate-limited estimate — follow glowing dashed line toward " + destName]
        };
        window.__kjWalkRoute = routeObj;
        renderRouteBanner(routeObj);
      })
      .finally(function () {
        if (btnEl && btnEl.isConnected) { btnEl.classList.remove("loading"); btnEl.textContent = "Show Walk Route"; }
      });
  }

  function navButtons(lat, lng, name, city) {
    name = String(name || "Destination");
    if (!city) city = nearestCity(lat, lng).city.id;
    var seoul = city === "seoul";
    var mobile = isMobileMapDevice();
    var wrap = el("div", { "class": "kjgps kjgps-nav", "data-gps-nav": "true", role: "group", "aria-label": "Navigate to " + name });
    function link(href, text, kind, external) {
      var attrs = { href: href, text: text, "class": "kjgps-nav-" + kind };
      if (external) { attrs.target = "_blank"; attrs.rel = "noopener"; }
      var a = el("a", attrs);
      wrap.appendChild(a);
      return a;
    }
    if (seoul) {
      var webUrl = "https://map.naver.com/p/search/" + encodeURIComponent(name);
      var appUrl = "nmap://route/walk?dlat=" + lat + "&dlng=" + lng + "&dname=" + encodeURIComponent(name) + "&appname=korea-japan-3d-map";
      var primary = link(mobile ? appUrl : webUrl, "Walk in Naver Map", "primary naver", !mobile);
      primary.title = "Walking directions to " + name + " in Naver Map";
      var web = null;
      if (mobile) {
        web = link(webUrl, "Web", "web", true);
        web.title = "Open " + name + " on Naver Map website";
        web.setAttribute("aria-label", "Open " + name + " on Naver Map website");
        primary.addEventListener("click", function (e) {
          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          var left = false;
          function changed() { if (document.hidden) left = true; }
          function leave() { left = true; }
          document.addEventListener("visibilitychange", changed);
          window.addEventListener("pagehide", leave);
          window.addEventListener("blur", leave);
          setTimeout(function () {
            document.removeEventListener("visibilitychange", changed);
            window.removeEventListener("pagehide", leave);
            window.removeEventListener("blur", leave);
            if (!left && !document.hidden && wrap.isConnected) web.classList.add("kjgps-nav-attention");
          }, 1200);
        });
      }
    } else {
      var apple = link(appleMapsUrl(lat, lng, name), "Apple Maps", "primary apple", true);
      apple.title = "Walking directions to " + name + " in Apple Maps";
    }
    var g = link(googleMapsUrl(lat, lng, seoul ? "transit" : "walking"), "Google Maps", "secondary", true);
    g.title = (seoul ? "Transit" : "Walking") + " directions to " + name + " in Google Maps";
    var walkBtn = el("button", { type: "button", "class": "kjgps-nav-walk", text: "Show Walk Route" });
    walkBtn.title = "Draw street-by-street walking route on this 3D map";
    walkBtn.addEventListener("click", function () { showWalkRoute(lat, lng, name, city, walkBtn); });
    wrap.appendChild(walkBtn);
    ["click", "dblclick", "auxclick", "pointerdown", "pointerup", "pointermove", "mousedown", "mouseup", "mousemove", "touchstart", "touchmove", "touchend", "wheel", "keydown"].forEach(function (type) {
      wrap.addEventListener(type, function (e) { e.stopPropagation(); });
    });
    return wrap;
  }
  function injectNavLinks() {
    $all("[data-nav-rendered]").forEach(function (slot) {
      if (slot.hasAttribute("data-pin-nav")) return;
      $all("[data-gps-nav]", slot).forEach(function (n) { n.remove(); });
      slot.removeAttribute("data-nav-rendered");
    });
    $all("[data-pin-nav]").forEach(function (slot) {
      var raw = slot.getAttribute("data-pin-nav");
      if (slot.getAttribute("data-nav-rendered") === raw && slot.querySelector("[data-gps-nav]")) return;
      var v;
      try { v = JSON.parse(raw); } catch (e) { return; }
      if (!v || !isFinite(v.lat) || !isFinite(v.lng)) return;
      slot.textContent = "";
      slot.appendChild(navButtons(v.lat, v.lng, v.name, v.city));
      slot.setAttribute("data-nav-rendered", raw);
    });
  }

  // ---------------------------------------------------------------- crew radar
  function toggleCrewPanel(force) {
    var show = force != null ? force : ui.panel.style.display === "none";
    ui.panel.style.display = show ? "block" : "none";
    ui.crewBtn.classList.toggle("on", show);
  }
  function renderCrewPanel() {
    var p = ui.panel;
    p.innerHTML = "";
    var head = el("div", { "class": "kjgps-row" }, "justify-content:space-between");
    head.appendChild(el("strong", { text: "👥 Crew Radar" }, "font-size:13px"));
    var close = el("button", { type: "button", "class": "kjgps-btn sm", text: "×", "aria-label": "Close Crew Radar" });
    close.onclick = function () { toggleCrewPanel(false); };
    head.appendChild(close);
    p.appendChild(head);

    if (!state.joined) {
      p.appendChild(el("div", { text: "Share check-ins with your crew, end-to-end encrypted with your trip passcode. No sign-up." }, "font-size:11.5px;opacity:.8;margin-top:4px;line-height:1.4"));
      p.appendChild(el("label", { text: "Who are you?" }));
      var sel = el("select", { "aria-label": "Your crew identity" });
      COUPLES.forEach(function (c) { sel.appendChild(el("option", { value: c.name, text: c.name })); });
      sel.appendChild(el("option", { value: "__custom", text: "Custom name…" }));
      p.appendChild(sel);
      var custom = el("input", { type: "text", placeholder: "Your name", maxlength: "32", "aria-label": "Custom name" });
      custom.style.marginTop = "6px";
      p.appendChild(custom);
      var saved = state.name;
      if (saved && COUPLES.some(function (c) { return c.name === saved; })) { sel.value = saved; custom.style.display = "none"; }
      else if (saved) { sel.value = "__custom"; custom.value = saved; }
      else custom.style.display = "none";
      sel.onchange = function () { custom.style.display = sel.value === "__custom" ? "block" : "none"; };

      p.appendChild(el("label", { text: "Status (optional)" }));
      var note = el("input", { type: "text", placeholder: "Grabbing drinks at Bar Cham", maxlength: "60", "aria-label": "Status" });
      note.value = state.note;
      p.appendChild(note);

      p.appendChild(el("label", { text: "Shared trip passcode" }));
      var pass = el("input", { type: "password", placeholder: "Trip passcode", autocomplete: "off", "aria-label": "Shared trip passcode" });
      pass.value = state.passcode || "";
      p.appendChild(pass);
      if (state.invited) p.appendChild(el("div", { text: "🔗 Passcode filled from your invite link." }, "font-size:11px;color:#52FFC8;margin-top:4px"));

      var join = el("button", { type: "button", "class": "kjgps-btn pink", text: "Join Crew Radar" }, "margin-top:9px;width:100%");
      join.onclick = function () {
        var nm = sel.value === "__custom" ? custom.value.trim() : sel.value;
        if (!nm) { toast("Pick or type your name first."); return; }
        var pc = pass.value.trim();
        if (pc.length < 4) { toast("Enter the shared trip passcode (at least 4 characters)."); return; }
        state.name = nm; state.note = note.value.trim(); state.passcode = pc;
        lsSet(LS.name, nm); lsSet(LS.note, state.note); lsSet(LS.pass, pc);
        joinCrew();
      };
      p.appendChild(join);
      return;
    }

    var me = el("div", { "class": "kjgps-row" }, "margin-top:6px");
    me.appendChild(el("span", { "class": "kjgps-dot" }, "background:" + colorFor(state.name)));
    me.appendChild(el("span", { text: "You: " + state.name }, "font-weight:700"));
    me.appendChild(el("span", { text: state.sharing ? "· sharing live" : "" , "data-crew-share-state": "true" }, "color:#52FFC8"));
    p.appendChild(me);

    var noteRow = el("input", { type: "text", placeholder: "Status (optional)", maxlength: "60", "aria-label": "Status" });
    noteRow.value = state.note;
    noteRow.style.marginTop = "6px";
    noteRow.onchange = function () { state.note = noteRow.value.trim(); lsSet(LS.note, state.note); };
    p.appendChild(noteRow);

    var ctl = el("div", { "class": "kjgps-row" }, "margin-top:8px");
    var live = el("button", { type: "button", "class": "kjgps-btn pink sm" + (state.sharing ? " on" : ""), text: state.sharing ? "Sharing Live ✓" : "Share Live" });
    live.onclick = function () { state.sharing ? stopSharing(false) : startSharing(); };
    var once = el("button", { type: "button", "class": "kjgps-btn sm", text: "Check In Once" });
    once.onclick = function () { checkInOnce(); };
    var stop = el("button", { type: "button", "class": "kjgps-btn sm", text: "Stop Sharing" });
    stop.onclick = function () { stopSharing(true); };
    ctl.appendChild(live); ctl.appendChild(once); ctl.appendChild(stop);
    p.appendChild(ctl);

    var list = el("div", { "data-crew-list": "true" }, "margin-top:8px");
    p.appendChild(list);
    renderCrewList();

    var foot = el("div", { "class": "kjgps-row" }, "margin-top:8px;justify-content:space-between");
    var invite = el("button", { type: "button", "class": "kjgps-btn sm", text: "Copy invite link" });
    invite.onclick = function () {
      var url = location.origin + location.pathname + "#crew=" + encodeURIComponent(state.passcode);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { toast("Invite link copied — text it to your crew."); }, function () { prompt("Copy this invite link:", url); });
      else prompt("Copy this invite link:", url);
    };
    var leave = el("button", { type: "button", "class": "kjgps-btn sm", text: "Leave / change passcode" });
    leave.onclick = function () { leaveCrew(); };
    foot.appendChild(invite); foot.appendChild(leave);
    p.appendChild(foot);
    p.appendChild(el("div", { "data-crew-status": "true", text: state.relayStatus || "" }, "font-size:10.5px;opacity:.7;margin-top:6px"));
  }
  function renderCrewList() {
    var list = ui.panel && $("[data-crew-list]", ui.panel);
    if (!list) return;
    var ids = Object.keys(state.crew).filter(function (id) { return !state.crew[id].gone && Date.now() - state.crew[id].ts < STALE_MS; });
    ids.sort(function (a, b) { return state.crew[b].ts - state.crew[a].ts; });
    list.innerHTML = "";
    if (!ids.length) { list.appendChild(el("div", { text: "No crew check-ins in the last 12 hours yet." }, "opacity:.7;font-size:11.5px;padding:6px 0")); return; }
    ids.forEach(function (id) {
      var c = state.crew[id];
      var item = el("div", { "class": "kjgps-crew-item" });
      item.appendChild(el("span", { "class": "kjgps-dot" }, "background:" + (c.color || colorFor(c.name))));
      var info = el("div", "", "flex:1;min-width:0");
      var dist = state.me ? " · " + fmtDist(haversine(state.me.lat, state.me.lng, c.lat, c.lng)) + " from you" : "";
      info.innerHTML = "<div style='font-weight:700'>" + esc(c.name) + (id === state.myId ? " (you)" : "") + " <span style='font-weight:500;opacity:.75'>· " + esc(fmtAgo(c.ts)) + "</span></div>" +
        (c.note ? "<div style='opacity:.85'>" + esc(c.note) + "</div>" : "") +
        "<div style='opacity:.65;font-size:11px'>" + esc(nearestCity(c.lat, c.lng).city.label + " area" + dist) + "</div>";
      if (id !== state.myId && typeof c.lat === "number" && typeof c.lng === "number" && isFinite(c.lat) && isFinite(c.lng)) {
        var korea = c.lat >= 33 && c.lat <= 38.7 && c.lng >= 124.5 && c.lng <= 129.7;
        var crewNav = navButtons(c.lat, c.lng, c.name, korea ? "seoul" : "other");
        crewNav.classList.add("kjgps-crew-nav");
        info.appendChild(crewNav);
      }
      item.appendChild(info);
      var fly = el("button", { type: "button", "class": "kjgps-btn sm", text: "Fly", "aria-label": "Fly to " + c.name });
      fly.onclick = function () {
        var nc = nearestCity(c.lat, c.lng);
        flyChapter(inKoreaJapan(c.lat, c.lng) ? nc.city.id : "world");
        toggleCrewPanel(false);
      };
      item.appendChild(fly);
      list.appendChild(item);
    });
  }

  async function joinCrew() {
    try {
      state.room = await deriveRoom(state.passcode);
    } catch (e) { toast("Encryption isn't available here (needs HTTPS)."); return; }
    state.joined = true;
    state.crew = {};
    state.seen = {};
    renderCrewPanel();
    await refreshHistory();
    startStreams();
    clearInterval(state.pollTimer);
    state.pollTimer = setInterval(refreshHistory, 15000);
    if (lsGet(LS.share) === "1") startSharing();
  }
  function leaveCrew() {
    stopSharing(false);
    closeStreams();
    clearInterval(state.pollTimer);
    state.joined = false; state.room = null; state.crew = {}; state.passcode = "";
    lsSet(LS.pass, null); lsSet(LS.share, null);
    renderCrewPanel();
  }
  function closeStreams() { state.sse.forEach(function (es) { try { es.close(); } catch (e) {} }); state.sse = []; }
  function startStreams() {
    closeStreams();
    if (typeof EventSource === "undefined") return;
    relays.forEach(function (relay) {
      try {
        var es = new EventSource(relay + "/" + state.room.topic + "/sse?since=12h");
        es.onmessage = function (ev) { try { handleRelayMessage(JSON.parse(ev.data)); } catch (e) {} };
        es.onerror = function () { /* polling keeps things fresh */ };
        state.sse.push(es);
      } catch (e) {}
    });
  }
  async function refreshHistory() {
    if (!state.room) return;
    var ok = 0;
    await Promise.all(relays.map(async function (relay) {
      try { var msgs = await pollRelay(relay, state.room.topic); ok++; for (var i = 0; i < msgs.length; i++) await handleRelayMessage(msgs[i]); }
      catch (e) {}
    }));
    setRelayStatus(ok ? "🔒 Encrypted · synced " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "⚠️ Can't reach the crew relay — retrying…");
    renderCrewList();
  }
  function setRelayStatus(s) {
    state.relayStatus = s;
    var e = ui.panel && $("[data-crew-status]", ui.panel);
    if (e) e.textContent = s;
  }
  async function handleRelayMessage(m) {
    if (!m || m.event !== "message" || !m.message || !state.room) return;
    if (state.seen[m.id]) return;
    state.seen[m.id] = 1;
    var obj = await decryptJSON(state.room.key, m.message, state.room.topic);
    if (!obj || !obj.id) return;
    var prev = state.crew[obj.id];
    if (prev && prev.ts > obj.ts) return;
    if (obj.gone) { state.crew[obj.id] = { gone: true, ts: obj.ts }; }
    else if (typeof obj.lat === "number" && typeof obj.lng === "number") {
      state.crew[obj.id] = { id: obj.id, name: String(obj.name || "Crew").slice(0, 32), color: obj.color, lat: obj.lat, lng: obj.lng, acc: obj.acc, note: String(obj.note || "").slice(0, 60), ts: obj.ts || (m.time * 1000) };
    }
    renderCrewList();
  }

  function myRecord() {
    var p = state.me;
    return { id: state.myId, name: state.name, color: colorFor(state.name), lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6), acc: Math.round(p.acc || 0), note: state.note, ts: Date.now() };
  }
  function ensurePosition() {
    return new Promise(function (resolve, reject) {
      if (state.me && (state.demo || Date.now() - state.me.ts < 60000)) return resolve(state.me);
      if (!navigator.geolocation) return reject(new Error("no geolocation"));
      navigator.geolocation.getCurrentPosition(function (pos) {
        onPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy || 0, ts: Date.now(), demo: false });
        if (!state.locating) { state.locating = true; ui.locate.classList.add("on"); }
        resolve(state.me);
      }, reject, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
    });
  }
  async function sendRecord(rec) {
    var body = await encryptJSON(state.room.key, rec, state.room.topic);
    await publish(state.room.topic, body);
    state.lastSent = Date.now();
    state.lastSentPos = { lat: rec.lat, lng: rec.lng };
    await handleRelayMessage({ event: "message", id: "local-" + rec.ts, message: body });
  }
  async function checkInOnce() {
    try {
      await ensurePosition();
      await sendRecord(myRecord());
      toast("✅ Checked in as " + state.name + " — encrypted and shared with your crew.");
      setRelayStatus("🔒 Encrypted · checked in " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
    } catch (e) {
      toast("Couldn't check in: " + (e && e.code === 1 ? "location permission denied." : (e && e.message) || "relay unreachable."));
    }
  }
  async function startSharing() {
    try { await ensurePosition(); } catch (e) { toast("Location is needed to share live."); return; }
    state.sharing = true;
    lsSet(LS.share, "1");
    try { await sendRecord(myRecord()); } catch (e) { toast("Couldn't reach the crew relay."); }
    if (!state.demo && navigator.geolocation && state.shareWatch == null) {
      state.shareWatch = navigator.geolocation.watchPosition(function (pos) {
        if (state.demo) return;
        onPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy || 0, ts: Date.now(), demo: false });
      }, function () {}, { enableHighAccuracy: true, maximumAge: 10000 });
    }
    renderCrewPanel();
  }
  function maybeSendLive() {
    if (!state.sharing || !state.room || !state.me) return;
    var moved = state.lastSentPos ? haversine(state.lastSentPos.lat, state.lastSentPos.lng, state.me.lat, state.me.lng) : Infinity;
    var age = Date.now() - state.lastSent;
    if (age < LIVE_MIN_INTERVAL) return;
    if (moved < 10 && age < 120000) return;
    sendRecord(myRecord()).catch(function () {});
  }
  async function stopSharing(announce) {
    state.sharing = false;
    lsSet(LS.share, null);
    if (state.shareWatch != null) { navigator.geolocation.clearWatch(state.shareWatch); state.shareWatch = null; }
    if (announce && state.room) {
      try {
        await sendRecord({ id: state.myId, name: state.name, gone: true, ts: Date.now() });
        delete state.crew[state.myId];
        toast("Stopped sharing — your pin was removed from the crew radar.");
      } catch (e) {}
    }
    renderCrewPanel();
  }

  // ---------------------------------------------------------------- marker rendering
  function markerFor(key, cls) {
    var m = ui.markers[key];
    if (!m) {
      m = el("div", { "class": "kjgps-marker", "data-gps-marker": key });
      ui.layer.appendChild(m);
      ui.markers[key] = m;
    }
    return m;
  }
  function drawMe(m, x, y, radiusPx, demo) {
    if (!m.firstChild) {
      var ring = el("div", { "data-acc": "true" }, "position:absolute;left:0;top:0;border-radius:50%;background:rgba(45,140,255,.16);border:1px solid rgba(77,163,255,.55);transform:translate(-50%,-50%)");
      var pulse = el("div", "", "position:absolute;left:0;top:0;width:22px;height:22px;border-radius:50%;background:rgba(45,140,255,.55);animation:kjgpsPulse 1.8s ease-out infinite");
      var dot = el("div", "", "position:absolute;left:0;top:0;width:16px;height:16px;border-radius:50%;background:#2D8CFF;border:3px solid #fff;box-shadow:0 0 14px rgba(45,140,255,.95);transform:translate(-50%,-50%)");
      var lab = el("div", { "class": "kjgps-label", "data-lab": "true" }, "");
      lab.style.border = "1px solid #4DA3FF"; lab.style.color = "#BFD9FF";
      m.appendChild(ring); m.appendChild(pulse); m.appendChild(dot); m.appendChild(lab);
    }
    var ringEl = m.children[0];
    var r = Math.max(10, Math.min(400, radiusPx || 0));
    ringEl.style.width = ringEl.style.height = (r * 2) + "px";
    m.children[3].textContent = demo ? "Demo · You" : "You";
    m.style.transform = "translate(" + x + "px," + y + "px)";
  }
  function drawCrew(m, c, x, y) {
    var col = c.color || colorFor(c.name);
    if (!m.firstChild) {
      m.appendChild(el("div", "", "position:absolute;left:0;top:0;width:18px;height:18px;border-radius:50% 50% 50% 0;transform:translate(-50%,-100%) rotate(-45deg);border:2px solid #fff;box-shadow:0 0 12px rgba(0,0,0,.6)"));
      var lab = el("div", { "class": "kjgps-label" });
      lab.style.bottom = "26px";
      m.appendChild(lab);
    }
    m.children[0].style.background = col;
    m.children[1].style.border = "1px solid " + col;
    m.children[1].style.color = "#F2F7FF";
    m.children[1].textContent = c.name + " · " + fmtAgo(c.ts) + (c.note ? " · " + c.note : "");
    m.style.transform = "translate(" + x + "px," + y + "px)";
  }
  function renderMarkers() {
    if (!ui.layer) return;
    var cc = currentCamera();
    var used = {};
    if (cc) {
      var cam = cc.cam, w = cc.w, h = cc.h;
      if (state.me) {
        var g = toGlobalXY(state.me.lat, state.me.lng);
        var p = project(g[0], g[1], 0, cam, w, h);
        if (p.ok && p.x > -40 && p.x < w + 40 && p.y > -40 && p.y < h + 40) {
          var m = markerFor("me");
          m.style.display = "";
          drawMe(m, p.x, p.y, (state.me.acc || 0) * p.scale, state.me.demo);
          used.me = 1;
        }
      }
      Object.keys(state.crew).forEach(function (id) {
        var c = state.crew[id];
        if (c.gone || Date.now() - c.ts > STALE_MS) return;
        if (id === state.myId && state.me) return; // own blue dot already shown
        var gg = toGlobalXY(c.lat, c.lng);
        var q = project(gg[0], gg[1], 0, cam, w, h);
        if (!q.ok || q.x < -60 || q.x > w + 60 || q.y < -60 || q.y > h + 60) return;
        var mk = markerFor("crew-" + id);
        mk.style.display = "";
        drawCrew(mk, c, q.x, q.y);
        used["crew-" + id] = 1;
      });
    }
    Object.keys(ui.markers).forEach(function (k) { if (!used[k]) ui.markers[k].style.display = "none"; });
  }

  // ---------------------------------------------------------------- boot
  var mounted = false;
  function loop() {
    if (!mounted) return;
    try { renderMarkers(); } catch (e) {}
    requestAnimationFrame(loop);
  }
  function mount(opts) {
    opts = opts || {};
    if (opts.relays && opts.relays.length) relays = opts.relays.slice();
    if (mounted) return api;
    if (!buildUI()) {
      // viewport not rendered yet (React still booting)
      var tries = 0;
      var t = setInterval(function () {
        tries++;
        if (buildUI() || tries > 100) { clearInterval(t); if (ui.root) afterMount(); }
      }, 150);
      mounted = true;
      return api;
    }
    mounted = true;
    afterMount();
    return api;
  }
  function afterMount() {
    ui.markers = {};
    var invite = readInvite();
    var savedPass = lsGet(LS.pass);
    if (invite) { state.passcode = invite; state.invited = true; }
    else if (savedPass) state.passcode = savedPass;
    renderCrewPanel();
    if (invite) toggleCrewPanel(true);
    else if (savedPass && state.name) { joinCrew(); }
    injectNavLinks();
    var mo = new MutationObserver(function () { injectNavLinks(); });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-pin-nav"] });
    setInterval(function () { renderCrewList(); updateReadout(); }, 30000);
    requestAnimationFrame(loop);
  }

  var api = {
    mount: mount,
    setCameraProvider: function (fn) { cameraProvider = fn; lastFit.sig = null; },
    getCamera: function () { return lastCam ? { cam: lastCam, err: lastFit.err, anchors: lastFit.anchors } : null; },
    navButtons: navButtons,
    showWalkRoute: showWalkRoute,
    clearWalkRoute: clearWalkRoute,
    appleMapsUrl: appleMapsUrl,
    googleMapsUrl: googleMapsUrl,
    setDemo: setDemo,
    deriveRoom: deriveRoom,
    encryptJSON: encryptJSON,
    decryptJSON: decryptJSON,
    project: project,
    toGlobalXY: toGlobalXY,
    couples: COUPLES.map(function (c) { return c.name; }),
    _state: state,
    version: "1.0.0"
  };
  window.WorldMapGpsRadar = api;

  var current = document.currentScript;
  if (!(current && current.hasAttribute("data-manual"))) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { mount(); });
    else mount();
  }
})();

