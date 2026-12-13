/* TM Measure — drawing generator, bundled.
 *
 * DO NOT EDIT. Generated from packages/measure-core by
 * `npm run generator`. Paste into the Apps Script project
 * alongside apps-script-COMPLETE.js, as a second file.
 *
 * Exposes TMGEN.packFromEmail / packFromSubmission / packFromBrief.
 * Built 2026-12-13.
 */
"use strict";
var TMGEN = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // packages/measure-core/src/serverEntry.ts
  var serverEntry_exports = {};
  __export(serverEntry_exports, {
    bytesToBase64: () => bytesToBase64,
    packFromBrief: () => packFromBrief,
    packFromEmail: () => packFromEmail,
    packFromSubmission: () => packFromSubmission
  });

  // packages/measure-core/src/strokeFont.ts
  var UNITS_PER_EM = 10;
  var ADVANCE = 5.9;
  var G = {
    " ": [],
    "0": [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 6], [3, 7], [1, 7], [0, 6], [0, 1]]],
    "1": [[[1, 5], [2, 7], [2, 0]], [[0, 0], [4, 0]]],
    "2": [[[0, 6], [1, 7], [3, 7], [4, 6], [4, 5], [0, 1], [0, 0], [4, 0]]],
    "3": [[[0, 7], [4, 7], [2, 4]], [[2, 4], [3, 4], [4, 3], [4, 1], [3, 0], [1, 0], [0, 1]]],
    "4": [[[3, 0], [3, 7], [0, 2], [4, 2]]],
    "5": [[[4, 7], [0, 7], [0, 4], [3, 4], [4, 3], [4, 1], [3, 0], [1, 0], [0, 1]]],
    "6": [[[4, 6], [3, 7], [1, 7], [0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 3], [3, 4], [1, 4], [0, 3]]],
    "7": [[[0, 7], [4, 7], [1, 0]]],
    "8": [[[1, 4], [0, 5], [0, 6], [1, 7], [3, 7], [4, 6], [4, 5], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0], [3, 0], [4, 1], [4, 3], [3, 4]]],
    "9": [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 6], [3, 7], [1, 7], [0, 6], [0, 4], [1, 3], [3, 3], [4, 4]]],
    A: [[[0, 0], [2, 7], [4, 0]], [[0.8, 2.6], [3.2, 2.6]]],
    B: [[[0, 0], [0, 7], [3, 7], [4, 6], [4, 5], [3, 4], [0, 4]], [[3, 4], [4, 3], [4, 1], [3, 0], [0, 0]]],
    C: [[[4, 6], [3, 7], [1, 7], [0, 6], [0, 1], [1, 0], [3, 0], [4, 1]]],
    D: [[[0, 0], [0, 7], [3, 7], [4, 6], [4, 1], [3, 0], [0, 0]]],
    E: [[[4, 7], [0, 7], [0, 0], [4, 0]], [[0, 4], [3, 4]]],
    F: [[[4, 7], [0, 7], [0, 0]], [[0, 4], [3, 4]]],
    G: [[[4, 6], [3, 7], [1, 7], [0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 3], [2, 3]]],
    H: [[[0, 0], [0, 7]], [[4, 0], [4, 7]], [[0, 4], [4, 4]]],
    I: [[[1, 0], [3, 0]], [[2, 0], [2, 7]], [[1, 7], [3, 7]]],
    J: [[[4, 7], [4, 1], [3, 0], [1, 0], [0, 1]]],
    K: [[[0, 0], [0, 7]], [[4, 7], [0, 3]], [[1.4, 4.1], [4, 0]]],
    L: [[[0, 7], [0, 0], [4, 0]]],
    M: [[[0, 0], [0, 7], [2, 4], [4, 7], [4, 0]]],
    N: [[[0, 0], [0, 7], [4, 0], [4, 7]]],
    O: [[[1, 0], [3, 0], [4, 1], [4, 6], [3, 7], [1, 7], [0, 6], [0, 1], [1, 0]]],
    P: [[[0, 0], [0, 7], [3, 7], [4, 6], [4, 5], [3, 4], [0, 4]]],
    Q: [[[1, 0], [3, 0], [4, 1], [4, 6], [3, 7], [1, 7], [0, 6], [0, 1], [1, 0]], [[2.5, 1.6], [4.2, -0.2]]],
    R: [[[0, 0], [0, 7], [3, 7], [4, 6], [4, 5], [3, 4], [0, 4]], [[2, 4], [4, 0]]],
    S: [[[4, 6], [3, 7], [1, 7], [0, 6], [0, 5], [1, 4], [3, 4], [4, 3], [4, 1], [3, 0], [1, 0], [0, 1]]],
    T: [[[0, 7], [4, 7]], [[2, 7], [2, 0]]],
    U: [[[0, 7], [0, 1], [1, 0], [3, 0], [4, 1], [4, 7]]],
    V: [[[0, 7], [2, 0], [4, 7]]],
    W: [[[0, 7], [1, 0], [2, 3.5], [3, 0], [4, 7]]],
    X: [[[0, 0], [4, 7]], [[0, 7], [4, 0]]],
    Y: [[[0, 7], [2, 4], [4, 7]], [[2, 4], [2, 0]]],
    Z: [[[0, 7], [4, 7], [0, 0], [4, 0]]],
    a: [[[4, 4], [4, 0]], [[1, 4], [3, 4], [4, 3]], [[4, 1], [3, 2], [1, 2], [0, 1], [1, 0], [3, 0], [4, 1]]],
    b: [[[0, 7], [0, 0]], [[0, 1], [1, 0], [3, 0], [4, 1], [4, 3], [3, 4], [1, 4], [0, 3]]],
    c: [[[4, 3], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0], [3, 0], [4, 1]]],
    d: [[[4, 7], [4, 0]], [[4, 3], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0], [3, 0], [4, 1]]],
    e: [[[0, 2], [4, 2], [4, 3], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0], [3, 0], [4, 1]]],
    f: [[[1, 0], [1, 6], [2, 7], [3.4, 7]], [[0, 4], [3, 4]]],
    g: [[[4, 4], [4, -1], [3, -2], [1, -2], [0, -1]], [[4, 3], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0], [3, 0], [4, 1]]],
    h: [[[0, 7], [0, 0]], [[0, 3], [1, 4], [3, 4], [4, 3], [4, 0]]],
    i: [[[2, 4], [2, 0]], [[2, 5.5], [2, 6.2]], [[1, 0], [3, 0]]],
    j: [[[3, 4], [3, -1], [2, -2], [1, -2], [0, -1]], [[3, 5.5], [3, 6.2]]],
    k: [[[0, 7], [0, 0]], [[3.4, 4], [0, 1.4]], [[1.3, 2.4], [4, 0]]],
    l: [[[1, 7], [1, 1], [2, 0]]],
    m: [[[0, 4], [0, 0]], [[0, 3], [0.8, 4], [1.4, 4], [2, 3], [2, 0]], [[2, 3], [2.6, 4], [3.4, 4], [4, 3], [4, 0]]],
    n: [[[0, 4], [0, 0]], [[0, 3], [1, 4], [3, 4], [4, 3], [4, 0]]],
    o: [[[1, 0], [3, 0], [4, 1], [4, 3], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0]]],
    p: [[[0, 4], [0, -2]], [[0, 1], [1, 0], [3, 0], [4, 1], [4, 3], [3, 4], [1, 4], [0, 3]]],
    q: [[[4, 4], [4, -2]], [[4, 3], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0], [3, 0], [4, 1]]],
    r: [[[0, 4], [0, 0]], [[0, 3], [1, 4], [3, 4]]],
    s: [[[4, 3], [3, 4], [1, 4], [0, 3.3], [1, 2.2], [3, 1.8], [4, 1], [3, 0], [1, 0], [0, 1]]],
    t: [[[1, 7], [1, 1], [2, 0], [3, 0]], [[0, 4], [3, 4]]],
    u: [[[0, 4], [0, 1], [1, 0], [3, 0], [4, 1]], [[4, 4], [4, 0]]],
    v: [[[0, 4], [2, 0], [4, 4]]],
    w: [[[0, 4], [1, 0], [2, 2.4], [3, 0], [4, 4]]],
    x: [[[0, 0], [4, 4]], [[0, 4], [4, 0]]],
    y: [[[0, 4], [2, 0]], [[4, 4], [1, -2]]],
    z: [[[0, 4], [4, 4], [0, 0], [4, 0]]],
    ".": [[[1.7, 0], [2.3, 0]]],
    ",": [[[2.3, 0.4], [1.6, -0.9]]],
    ":": [[[2, 1], [2, 1.5]], [[2, 3], [2, 3.5]]],
    ";": [[[2, 3], [2, 3.5]], [[2.3, 0.4], [1.6, -0.9]]],
    "+": [[[0.5, 3], [3.5, 3]], [[2, 1.5], [2, 4.5]]],
    "-": [[[0.5, 3], [3.5, 3]]],
    "\u2014": [[[0, 3], [4.8, 3]]],
    "\u2013": [[[0.2, 3], [4, 3]]],
    "/": [[[0, 0], [4, 7]]],
    "\\": [[[0, 7], [4, 0]]],
    "(": [[[3, 7], [1, 5], [1, 2], [3, 0]]],
    ")": [[[1, 7], [3, 5], [3, 2], [1, 0]]],
    "[": [[[3, 7], [1, 7], [1, 0], [3, 0]]],
    "]": [[[1, 7], [3, 7], [3, 0], [1, 0]]],
    "\xD7": [[[0.8, 1.6], [3.2, 4.4]], [[0.8, 4.4], [3.2, 1.6]]],
    "=": [[[0.5, 2.2], [3.5, 2.2]], [[0.5, 3.8], [3.5, 3.8]]],
    /*
     * The at-sign, drawn with fewer strokes than it had.
     *
     * It was a fourteen-point path crowding an inner bowl against
     * an outer ring, and in an email address set at 3 mm the two
     * merged into a blob between the words either side of it. An
     * open ring with a short tail and a plain bowl reads at that
     * size and is still unmistakably an at-sign.
     */
    "@": [
      [[3.6, 1.2], [2.4, 1.2], [2, 2], [2.4, 2.9], [3.4, 2.9], [3.6, 2], [3.6, 1.2]],
      [[3.6, 1.2], [4, 1.6], [4, 4.4], [3.2, 5.4], [1.2, 5.4], [0.2, 4.2], [0.2, 2], [1.2, 0.6], [3, 0.6]]
    ],
    "%": [[[0, 0], [4, 7]], [[0.3, 5.4], [1.5, 5.4], [1.5, 7], [0.3, 7], [0.3, 5.4]], [[2.5, 0], [3.7, 0], [3.7, 1.6], [2.5, 1.6], [2.5, 0]]],
    "'": [[[2, 6], [2, 7]]],
    '"': [[[1.4, 6], [1.4, 7]], [[2.6, 6], [2.6, 7]]],
    "!": [[[2, 2], [2, 7]], [[2, 0], [2, 0.5]]],
    "?": [[[0, 6], [1, 7], [3, 7], [4, 6], [4, 5], [2, 3.5], [2, 2]], [[2, 0], [2, 0.5]]],
    "&": [[[4, 0], [1, 4], [1, 6], [2, 7], [3, 6], [3, 5], [0, 2], [0, 1], [1, 0], [2.5, 0], [4, 2]]],
    "#": [[[1.2, 0], [1.8, 7]], [[2.6, 0], [3.2, 7]], [[0.3, 2], [4, 2]], [[0.5, 5], [4.2, 5]]]
  };
  G["\xB0"] = [
    Array.from({ length: 13 }, (_, i) => {
      const t = i / 12 * Math.PI * 2;
      return [2 + Math.cos(t) * 0.85, 5.9 + Math.sin(t) * 0.85];
    })
  ];
  function strokeTextWidth(value, heightMm) {
    return value.length * ADVANCE * (heightMm / UNITS_PER_EM);
  }
  function strokeText(value, x, y, heightMm) {
    var _a;
    const u = heightMm / UNITS_PER_EM;
    const out = [];
    let penX = x;
    for (const ch of value) {
      const glyph = (_a = G[ch]) != null ? _a : G[ch.toUpperCase()];
      if (glyph) {
        for (const poly of glyph) {
          out.push({
            points: poly.map(([gx, gy]) => [penX + gx * u, y + gy * u])
          });
        }
      }
      penX += ADVANCE * u;
    }
    return out;
  }

  // packages/measure-core/src/dxfPreview.ts
  function parseDxf(dxf) {
    const rows = dxf.split(/\r?\n/);
    const lines = [];
    const texts = [];
    let type = "";
    let g = {};
    const flush = () => {
      var _a, _b, _c;
      const num2 = (c) => {
        var _a2;
        return Number((_a2 = g[c]) != null ? _a2 : NaN);
      };
      if (type === "LINE") {
        const x1 = num2(10), y1 = num2(20), x2 = num2(11), y2 = num2(21);
        if ([x1, y1, x2, y2].every(Number.isFinite)) {
          lines.push({ layer: (_a = g[8]) != null ? _a : "0", x1, y1, x2, y2 });
        }
      } else if (type === "TEXT") {
        const x = num2(10), y = num2(20);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          texts.push({
            layer: (_b = g[8]) != null ? _b : "0",
            x,
            y,
            h: Number.isFinite(num2(40)) ? num2(40) : 100,
            value: (_c = g[1]) != null ? _c : ""
          });
        }
      }
      type = "";
      g = {};
    };
    for (let i = 0; i + 1 < rows.length; i += 2) {
      const code = Number(rows[i].trim());
      const value = rows[i + 1];
      if (!Number.isFinite(code)) continue;
      if (code === 0) {
        flush();
        type = value.trim();
        continue;
      }
      if (type) g[code] = value.trim();
    }
    flush();
    let bounds = null;
    const seen = (x, y) => {
      if (!bounds) bounds = { minX: x, minY: y, maxX: x, maxY: y };
      else {
        bounds.minX = Math.min(bounds.minX, x);
        bounds.minY = Math.min(bounds.minY, y);
        bounds.maxX = Math.max(bounds.maxX, x);
        bounds.maxY = Math.max(bounds.maxY, y);
      }
    };
    for (const l of lines) {
      seen(l.x1, l.y1);
      seen(l.x2, l.y2);
    }
    for (const t of texts) {
      seen(t.x, t.y - t.h * 0.25);
      seen(t.x + strokeTextWidth(t.value, t.h), t.y + t.h * 0.75);
    }
    return { lines, texts, bounds };
  }
  function colourFor(layer, theme = "dark") {
    if (theme === "paper") {
      if (/-DIMS/.test(layer)) return "#1f6f3f";
      if (/-NOTES|-COMPLIANCE/.test(layer)) return "#b00020";
      if (/-ELEV-NEW|-PROP-WALLS|-PROP-OPENINGS|-BEAMS/.test(layer)) return "#c0392b";
      if (/-HATCH/.test(layer)) return "#6b7280";
      return "#111111";
    }
    if (/-DIMS/.test(layer)) return "#4ade80";
    if (/-NOTES|-COMPLIANCE/.test(layer)) return "#ff4d4d";
    if (/-ELEV-NEW|-PROP-WALLS|-PROP-OPENINGS|-BEAMS/.test(layer)) return "#ff8f8f";
    if (/-NOTES|-COMPLIANCE|-TEXT/.test(layer)) return "#b9c0c8";
    return "#ffffff";
  }
  function commonExtent(dxfs) {
    let width = 0;
    let height = 0;
    for (const dxf of dxfs) {
      const { bounds } = parseDxf(dxf);
      if (!bounds) continue;
      const pad = Math.max((bounds.maxX - bounds.minX) * 0.04, 600);
      width = Math.max(width, bounds.maxX - bounds.minX + pad * 2);
      height = Math.max(height, bounds.maxY - bounds.minY + pad * 2);
    }
    return { width, height };
  }
  function dxfToSvg(dxf, opts = {}) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    const { lines, texts, bounds } = parseDxf(dxf);
    const width = (_a = opts.width) != null ? _a : 1200;
    const height = (_b = opts.height) != null ? _b : 800;
    const theme = (_c = opts.theme) != null ? _c : "dark";
    const bg = (_d = opts.background) != null ? _d : theme === "paper" ? "#ffffff" : "#13161a";
    const keep = (_e = opts.layerFilter) != null ? _e : (() => true);
    const ls = lines.filter((l) => keep(l.layer));
    const ts = texts.filter((t) => keep(t.layer));
    if (!bounds || ls.length === 0 && ts.length === 0) {
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${bg}"/></svg>`;
    }
    const pad = Math.max((bounds.maxX - bounds.minX) * 0.04, 600);
    const fitW = bounds.maxX - bounds.minX + pad * 2;
    const fitH = bounds.maxY - bounds.minY + pad * 2;
    const w = Math.max((_g = (_f = opts.viewExtent) == null ? void 0 : _f.width) != null ? _g : 0, fitW);
    const h = Math.max((_i = (_h = opts.viewExtent) == null ? void 0 : _h.height) != null ? _i : 0, fitH);
    const minX = bounds.minX - pad - (w - fitW) / 2;
    const minY = bounds.minY - pad - (h - fitH) / 2;
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const stroke = Math.max(w, h) / 1400;
    const body = [];
    for (const l of ls) {
      body.push(
        `<line x1="${l.x1.toFixed(1)}" y1="${(-l.y1).toFixed(1)}" x2="${l.x2.toFixed(1)}" y2="${(-l.y2).toFixed(1)}" stroke="${colourFor(l.layer, theme)}" stroke-width="${stroke.toFixed(2)}" />`
      );
    }
    const asPaths = (_j = opts.textAsPaths) != null ? _j : true;
    for (const t of ts) {
      if (!t.value) continue;
      const col = colourFor(t.layer, theme);
      if (!asPaths) {
        body.push(
          `<text x="${t.x.toFixed(1)}" y="${(-t.y).toFixed(1)}" font-family="monospace" font-size="${t.h.toFixed(1)}" fill="${colourFor(t.layer, theme)}" xml:space="preserve">${esc(t.value)}</text>`
        );
        continue;
      }
      const pen = t.h * 0.06;
      for (const seg of strokeText(t.value, t.x, t.y, t.h)) {
        const pts = seg.points.map(([px, py]) => `${px.toFixed(1)},${(-py).toFixed(1)}`).join(" ");
        body.push(
          `<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="${pen.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" />`
        );
      }
    }
    if (opts.scaleBar) {
      const target = w / 6;
      const steps = [1e3, 2e3, 5e3, 1e4, 2e4, 5e4];
      const barMm = steps.reduce((best, s) => s <= target ? s : best, 1e3);
      const x0 = minX + pad * 0.5;
      const y0 = minY + pad * 0.5;
      const tick = Math.max(h / 90, 60);
      const col = theme === "paper" ? "#333333" : "#b9c0c8";
      const sw = (stroke * 2).toFixed(2);
      body.push(
        `<line x1="${x0}" y1="${-y0}" x2="${x0 + barMm}" y2="${-y0}" stroke="${col}" stroke-width="${sw}" />`,
        `<line x1="${x0}" y1="${-(y0 - tick / 2)}" x2="${x0}" y2="${-(y0 + tick / 2)}" stroke="${col}" stroke-width="${sw}" />`,
        `<line x1="${x0 + barMm}" y1="${-(y0 - tick / 2)}" x2="${x0 + barMm}" y2="${-(y0 + tick / 2)}" stroke="${col}" stroke-width="${sw}" />`,
        `<text x="${x0.toFixed(1)}" y="${(-(y0 + tick)).toFixed(1)}" font-family="monospace" font-size="${(tick * 1.4).toFixed(0)}" fill="${col}">${barMm / 1e3} m</text>`
      );
    }
    const aspect = w / h;
    const boxW = Math.min(width, height * aspect);
    const boxH = boxW / aspect;
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${boxW.toFixed(0)}" height="${boxH.toFixed(0)}" viewBox="${minX.toFixed(1)} ${(-(minY + h)).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}">`,
      `<rect x="${minX.toFixed(1)}" y="${(-(minY + h)).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${bg}"/>`,
      `<g>`,
      ...body,
      `</g>`,
      `</svg>`
    ].join("");
  }

  // packages/measure-core/src/elevationChecks.ts
  var MIN_TEXT_MM = 150;
  function textBox(t) {
    return {
      x0: t.x,
      x1: t.x + strokeTextWidth(t.value, t.h),
      y0: t.y - t.h * 0.25,
      y1: t.y + t.h * 0.75
    };
  }
  function checkLabels(subjects) {
    const problems = [];
    for (const { name, dxf } of subjects) {
      const { texts } = parseDxf(dxf);
      if (!texts.length) {
        problems.push(`${name}: no labels at all`);
        continue;
      }
      const empty = texts.filter((t) => !t.value.trim());
      if (empty.length) problems.push(`${name}: ${empty.length} empty labels`);
      const small = texts.filter((t) => t.h < MIN_TEXT_MM);
      if (small.length) {
        problems.push(
          `${name}: ${small.length} labels under ${MIN_TEXT_MM} mm, smallest "${small.sort((a, b) => a.h - b.h)[0].value}"`
        );
      }
      const svg = dxfToSvg(dxf, { width: 1200, height: 800, theme: "paper" });
      const vb = /viewBox="([^"]+)"/.exec(svg);
      if (!vb) {
        problems.push(`${name}: the SVG has no viewBox`);
        continue;
      }
      const [vx, vy, vw, vh] = vb[1].split(" ").map(Number);
      if (!svg.includes("<polyline")) {
        problems.push(`${name}: nothing was drawn into the SVG`);
      }
      for (const t of texts) {
        const b = textBox(t);
        if (b.x0 < vx || b.x1 > vx + vw || -b.y1 < vy || -b.y0 > vy + vh) {
          problems.push(`${name}: "${t.value}" falls outside the view`);
        }
      }
    }
    return {
      id: "labels",
      title: "Labels present, legible and inside the view",
      passed: !problems.length,
      problems
    };
  }
  function checkDimensions(subjects) {
    const problems = [];
    for (const { name, dxf } of subjects) {
      const { texts } = parseDxf(dxf);
      const overalls = texts.filter((t) => /^\d+ overall$/.test(t.value));
      if (overalls.length < 2) {
        problems.push(`${name}: ${overalls.length} overall dimensions, expected 2`);
        continue;
      }
      const across = overalls.reduce((a, b) => a.y < b.y ? a : b);
      const up = overalls.reduce((a, b) => a.x > b.x ? a : b);
      const figures = texts.filter((t) => /^\d+$/.test(t.value));
      const horizontal = figures.filter((t) => t.y < -200 && t.y > across.y - 400 && t.h >= MIN_TEXT_MM).map((t) => Number(t.value));
      const vertical = figures.filter((t) => t.x > up.x - 6e3 && t.x < up.x && t.y > -200).map((t) => Number(t.value));
      const sumH = horizontal.reduce((a, b) => a + b, 0);
      const sumV = vertical.reduce((a, b) => a + b, 0);
      const wantH = Number(across.value.split(" ")[0]);
      const wantV = Number(up.value.split(" ")[0]);
      if (horizontal.length && sumH !== wantH) {
        problems.push(`${name}: widths ${horizontal.join("+")} = ${sumH}, not ${wantH}`);
      }
      if (vertical.length && sumV !== wantV) {
        problems.push(`${name}: heights ${vertical.join("+")} = ${sumV}, not ${wantV}`);
      }
    }
    return {
      id: "dimensions",
      title: "Dimension chains reconcile with their totals",
      passed: !problems.length,
      problems
    };
  }
  function checkScaleBar(subjects) {
    const problems = [];
    for (const { name, dxf } of subjects) {
      const { lines, texts } = parseDxf(dxf);
      const ROUND = [1e3, 2e3, 5e3, 1e4, 2e4, 5e4];
      const bars = lines.filter(
        (l) => l.layer === "A-ELEV-DIMS" && l.y1 === l.y2 && l.y1 < -2e3 && ROUND.includes(Math.round(Math.abs(l.x2 - l.x1)))
      );
      if (bars.length !== 1) {
        problems.push(`${name}: ${bars.length} scale bars, expected 1`);
        continue;
      }
      const barMm = Math.round(Math.abs(bars[0].x2 - bars[0].x1));
      if (texts.some((t) => t.value === "SCALE")) {
        if (!texts.some((t) => t.value === String(barMm))) {
          problems.push(
            `${name}: the bar measures ${barMm} and nothing says so`
          );
        }
      } else {
        if (barMm !== 5e3) {
          problems.push(`${name}: a ${barMm} bar with no length against it`);
        }
        const numerals = texts.filter((t) => /^[0-5]$/.test(t.value)).map((t) => t.value);
        for (const want of ["0", "1", "2", "3", "4", "5"]) {
          if (!numerals.includes(want)) {
            problems.push(`${name}: the scale bar is missing its "${want}"`);
            break;
          }
        }
      }
    }
    return {
      id: "scale",
      title: "One graphic scale bar per view, numbered",
      passed: !problems.length,
      problems
    };
  }
  function checkOneScale(subjects) {
    var _a, _b;
    const problems = [];
    const levels = /* @__PURE__ */ new Map();
    for (const { name, dxf } of subjects) {
      for (const t of parseDxf(dxf).texts) {
        const m = /^(RIDGE|EAVES|GF FFL|FF FFL|DPC) \+/.exec(t.value);
        if (!m) continue;
        const byValue = (_a = levels.get(m[1])) != null ? _a : /* @__PURE__ */ new Map();
        const views = (_b = byValue.get(t.value)) != null ? _b : [];
        if (!views.includes(name)) views.push(name);
        byValue.set(t.value, views);
        levels.set(m[1], byValue);
      }
    }
    for (const [level, byValue] of levels) {
      if (byValue.size > 1) {
        const shown = [...byValue].map(([value, views]) => `${value} on ${views.join(", ")}`).join("; ");
        problems.push(`${level} differs between views: ${shown}`);
      }
    }
    return {
      id: "one-scale",
      title: "All views agree about the house",
      passed: !problems.length,
      problems
    };
  }
  function checkDxf(subjects, minLines) {
    const problems = [];
    for (const { name, dxf } of subjects) {
      if (!dxf.startsWith("0\nSECTION")) problems.push(`${name}: no opening section`);
      if (!dxf.trimEnd().endsWith("EOF")) problems.push(`${name}: no EOF`);
      if (!/\$INSUNITS\n70\n4/.test(dxf)) problems.push(`${name}: units are not millimetres`);
      for (const layer of ["A-ELEV-WALL", "A-ELEV-GLAZ", "A-ELEV-DIMS"]) {
        if (!dxf.includes(`2
${layer}`)) problems.push(`${name}: ${layer} is not in the table`);
      }
      if (!/370\n50/.test(dxf)) problems.push(`${name}: no 0.50 mm lineweight on any layer`);
      const { lines } = parseDxf(dxf);
      if (lines.length < minLines) problems.push(`${name}: only ${lines.length} lines`);
    }
    return {
      id: "dxf",
      title: "DXF opens with the layer table and lineweights",
      passed: !problems.length,
      problems
    };
  }
  function checkInsideBorder(sheet) {
    const problems = [];
    if (sheet) {
      const { lines, texts } = parseDxf(sheet.dxf);
      const frame = lines.filter((l) => l.layer === "A-ELEV-TITLE");
      if (!frame.length) {
        problems.push("the sheet has no border");
      } else {
        const x0 = Math.min(...frame.map((l) => Math.min(l.x1, l.x2)));
        const x1 = Math.max(...frame.map((l) => Math.max(l.x1, l.x2)));
        const y0 = Math.min(...frame.map((l) => Math.min(l.y1, l.y2)));
        const y1 = Math.max(...frame.map((l) => Math.max(l.y1, l.y2)));
        for (const t of texts) {
          const b = textBox(t);
          if (b.x0 < x0 || b.x1 > x1 || b.y0 < y0 || b.y1 > y1) {
            problems.push(`"${t.value}" is outside the border`);
          }
        }
        for (const l of lines) {
          if (Math.min(l.x1, l.x2) < x0 || Math.max(l.x1, l.x2) > x1) {
            problems.push(`a line on ${l.layer} crosses the border`);
            break;
          }
        }
      }
    }
    return {
      id: "border",
      title: "Nothing on the sheet falls outside the border",
      passed: !problems.length,
      problems
    };
  }
  function checkTitleBlock(sheet) {
    const problems = [];
    if (sheet) {
      const joined = parseDxf(sheet.dxf).texts.map((t) => t.value).join(" | ");
      const wanted = [
        ["the site", /PROJECT/],
        ["what the drawing shows", /ELEVATIONS/],
        ["the scale and paper", /1:\d+ @ A\d/],
        ["a drawing number", /DRAWING NUMBER/],
        ["a revision", /REVISION/],
        ["a date", /\d{4}-\d{2}-\d{2}/],
        ["the practice", /TM Architectural Designs Ltd/]
      ];
      for (const [what, re] of wanted) {
        if (!re.test(joined)) problems.push(`the title block is missing ${what}`);
      }
    }
    return {
      id: "title-block",
      title: "The title block is complete",
      passed: !problems.length,
      problems
    };
  }
  function checkRasterLegibility(subjects, minPx = 7) {
    const problems = [];
    for (const { name, svg, dxf } of subjects) {
      const box2 = /viewBox="([^"]+)"/.exec(svg);
      const wAttr = /<svg[^>]*\swidth="([\d.]+)"/.exec(svg);
      if (!box2 || !wAttr) {
        problems.push(`${name}: the SVG has no box to measure`);
        continue;
      }
      const units = Number(box2[1].split(" ")[2]);
      const pxPerUnit = Number(wAttr[1]) / units;
      const texts = parseDxf(dxf).texts;
      if (!texts.length) continue;
      const smallest = texts.reduce((a, b) => a.h < b.h ? a : b);
      const px = smallest.h * pxPerUnit;
      if (px < minPx) {
        problems.push(
          `${name}: "${smallest.value}" renders ${px.toFixed(1)} px tall, under ${minPx}`
        );
      }
    }
    return {
      id: "raster",
      title: "The smallest text survives being rasterised",
      passed: !problems.length,
      problems
    };
  }
  function checkElevations(views, sheet = null, opts = {}) {
    var _a;
    const plain = ((_a = opts.style) != null ? _a : "annotated") === "plain";
    const results = [
      checkLabels(sheet ? [...views, sheet] : views),
      ...plain ? [] : [checkDimensions(views)],
      checkScaleBar(views),
      ...plain ? [] : [checkOneScale(views)],
      checkDxf(sheet ? [...views, sheet] : views, plain ? 18 : 100),
      checkInsideBorder(sheet),
      checkTitleBlock(sheet)
    ];
    const failures = results.filter((r) => !r.passed);
    return { results, failures, passed: !failures.length };
  }
  function reportLines(report) {
    const out = [];
    for (const r of report.results) {
      out.push(`${r.passed ? "PASS" : "FAIL"}  ${r.title}`);
      for (const p of r.problems) out.push(`        ${p}`);
    }
    out.push(
      report.passed ? "All checks passed." : `${report.failures.length} of ${report.results.length} checks failed.`
    );
    return out;
  }

  // packages/measure-core/src/elevationSheet.ts
  var ELEVATION_LAYERS = [
    { name: "A-ELEV-WALL", colour: 7, lineweightMm: 0.5 },
    { name: "A-ELEV-ROOF", colour: 7, lineweightMm: 0.25 },
    { name: "A-ELEV-GLAZ", colour: 7, lineweightMm: 0.25 },
    { name: "A-ELEV-DIMS", colour: 3, lineweightMm: 0.13 },
    { name: "A-ELEV-ANNO", colour: 1, lineweightMm: 0.13 },
    { name: "A-ELEV-HATCH", colour: 8, lineweightMm: 0.13 },
    { name: "A-ELEV-SERV", colour: 4, lineweightMm: 0.25 }
  ];
  var pair = (code, value) => code + "\n" + value;
  var mm = (v) => v / 1e3;
  var MIN_TEXT = 150;
  var CHAR_W = MIN_TEXT / 1e3 * 0.59;
  function line(layer, a, b) {
    return [
      pair(0, "LINE"),
      pair(8, layer),
      pair(10, (a[0] * 1e3).toFixed(1)),
      pair(20, (a[1] * 1e3).toFixed(1)),
      pair(30, "0.0"),
      pair(11, (b[0] * 1e3).toFixed(1)),
      pair(21, (b[1] * 1e3).toFixed(1)),
      pair(31, "0.0")
    ].join("\n");
  }
  function rawText(layer, at, heightMm, value) {
    return [
      pair(0, "TEXT"),
      pair(8, layer),
      pair(10, (at[0] * 1e3).toFixed(1)),
      pair(20, (at[1] * 1e3).toFixed(1)),
      pair(30, "0.0"),
      pair(40, heightMm.toFixed(1)),
      pair(1, value.replace(/\n/g, " "))
    ].join("\n");
  }
  function dashed(layer, a, b, dashM = 0.12) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return [];
    const steps = Math.max(1, Math.floor(len / (dashM * 2)));
    const out = [];
    for (let i = 0; i < steps; i += 1) {
      const t0 = i * 2 * dashM / len;
      const t1 = Math.min((i * 2 + 1) * dashM / len, 1);
      out.push(
        line(
          layer,
          [a[0] + dx * t0, a[1] + dy * t0],
          [a[0] + dx * t1, a[1] + dy * t1]
        )
      );
    }
    return out;
  }
  function brickHatch(x0, y0, x1, y1, holes) {
    const out = [];
    const course = mm(300);
    for (let y = y0 + course; y < y1; y += course) {
      let runs = [[x0, x1]];
      for (const h of holes) {
        if (y <= h.y0 || y >= h.y1) continue;
        const next = [];
        for (const [a, b] of runs) {
          if (h.x1 <= a || h.x0 >= b) {
            next.push([a, b]);
            continue;
          }
          if (h.x0 > a) next.push([a, h.x0]);
          if (h.x1 < b) next.push([h.x1, b]);
        }
        runs = next;
      }
      for (const [a, b] of runs) {
        if (b - a > 0.15) out.push(line("A-ELEV-HATCH", [a, y], [b, y]));
      }
    }
    return out;
  }
  function tileHatch(left, right, apexL, apexR) {
    const out = [];
    const rise = Math.min(apexL[1], apexR[1]) - left[1];
    if (rise <= 0) return out;
    const gauge = mm(300);
    const rows = Math.max(1, Math.floor(rise / gauge));
    for (let r = 1; r <= rows; r += 1) {
      const t = r * gauge / rise;
      out.push(
        line(
          "A-ELEV-HATCH",
          [left[0] + (apexL[0] - left[0]) * t, left[1] + (apexL[1] - left[1]) * t],
          [right[0] + (apexR[0] - right[0]) * t, right[1] + (apexR[1] - right[1]) * t]
        )
      );
    }
    return out;
  }
  function opening(o) {
    var _a, _b;
    const out = [];
    const f = mm(70);
    const box2 = (layer, a, b, c, d) => {
      out.push(
        line(layer, [a, b], [c, b]),
        line(layer, [c, b], [c, d]),
        line(layer, [c, d], [a, d]),
        line(layer, [a, d], [a, b])
      );
    };
    box2("A-ELEV-GLAZ", o.u0, o.sillM, o.u1, o.headM);
    box2("A-ELEV-GLAZ", o.u0 + f, o.sillM + f, o.u1 - f, o.headM - f);
    const over = mm(50);
    const cill = mm(50);
    if (o.sillM > cill + 1e-3) out.push(
      line("A-ELEV-GLAZ", [o.u0 - over, o.sillM], [o.u1 + over, o.sillM]),
      line("A-ELEV-GLAZ", [o.u0 - over, o.sillM - cill], [o.u1 + over, o.sillM - cill]),
      line("A-ELEV-GLAZ", [o.u0 - over, o.sillM], [o.u0 - over, o.sillM - cill]),
      line("A-ELEV-GLAZ", [o.u1 + over, o.sillM], [o.u1 + over, o.sillM - cill])
    );
    if (!o.plain) {
      const lOver = mm(80);
      const d = mm(70);
      out.push(
        line("A-ELEV-GLAZ", [o.u0 - lOver, o.headM], [o.u1 + lOver, o.headM]),
        line("A-ELEV-GLAZ", [o.u0 - lOver, o.headM + d], [o.u1 + lOver, o.headM + d])
      );
    }
    if (o.kind === "garage") {
      if (o.detail === "modern") return out;
      const board = (_a = o.boardM) != null ? _a : 0.3;
      const rise = o.arched ? Math.min(0.2, (o.u1 - o.u0) * 0.07) : 0;
      const spring = o.headM - f - rise;
      if (o.arched) {
        const half = (o.u1 - o.u0) / 2 - f;
        const r = (half * half + rise * rise) / (2 * rise);
        const cx = (o.u0 + o.u1) / 2;
        const cy = spring - (r - rise);
        const span = Math.asin(half / r);
        const steps = 20;
        for (let i = 0; i < steps; i += 1) {
          const a0 = Math.PI / 2 - span + 2 * span * i / steps;
          const a1 = Math.PI / 2 - span + 2 * span * (i + 1) / steps;
          out.push(
            line(
              "A-ELEV-GLAZ",
              [cx - r * Math.cos(a0), cy + r * Math.sin(a0)],
              [cx - r * Math.cos(a1), cy + r * Math.sin(a1)]
            )
          );
        }
      }
      for (let x = o.u0 + f + board; x < o.u1 - f - 0.02; x += board) {
        const dx = Math.abs(x - (o.u0 + o.u1) / 2);
        const half = (o.u1 - o.u0) / 2 - f;
        const top = o.arched ? spring + rise * Math.sqrt(Math.max(0, 1 - (dx / half) ** 2)) : o.headM - f;
        out.push(line("A-ELEV-GLAZ", [x, o.sillM + f], [x, top]));
      }
      return out;
    }
    if (o.kind === "sash") {
      const mid = (o.sillM + o.headM) / 2;
      out.push(
        // The meeting rail, which is deeper than a glazing bar.
        line("A-ELEV-GLAZ", [o.u0 + f, mid - mm(30)], [o.u1 - f, mid - mm(30)]),
        line("A-ELEV-GLAZ", [o.u0 + f, mid + mm(30)], [o.u1 - f, mid + mm(30)])
      );
      const panes = o.style === "sash-6over6" ? 3 : o.style === "sash-1over1" ? 1 : 2;
      for (let i = 1; i < panes; i += 1) {
        const bar = o.u0 + (o.u1 - o.u0) * i / panes;
        out.push(
          line("A-ELEV-GLAZ", [bar, o.sillM + f], [bar, mid - mm(30)]),
          line("A-ELEV-GLAZ", [bar, mid + mm(30)], [bar, o.headM - f])
        );
      }
      if (o.style === "sash-6over6") {
        const lower = o.sillM + f + (mid - mm(30) - o.sillM - f) / 2;
        const upper = mid + mm(30) + (o.headM - f - mid - mm(30)) / 2;
        out.push(
          line("A-ELEV-GLAZ", [o.u0 + f, lower], [o.u1 - f, lower]),
          line("A-ELEV-GLAZ", [o.u0 + f, upper], [o.u1 - f, upper])
        );
      }
      out.push(
        line("A-ELEV-GLAZ", [o.u0 + f, mid - mm(90)], [o.u0 + f + mm(45), mid - mm(90)]),
        line("A-ELEV-GLAZ", [o.u1 - f - mm(45), mid - mm(90)], [o.u1 - f, mid - mm(90)])
      );
      return out;
    }
    const lights = Math.max(1, Math.round((o.u1 - o.u0) / 0.7));
    if (o.kind === "casement" || o.kind === "fixed") {
      for (let i = 1; i < lights; i += 1) {
        const x = o.u0 + (o.u1 - o.u0) * i / lights;
        out.push(line("A-ELEV-GLAZ", [x, o.sillM + f], [x, o.headM - f]));
      }
    }
    const lightW = (o.u1 - o.u0) / lights;
    if (o.kind === "casement" && !o.plain) {
      if (lightW >= 0.45) {
        const i = o.hinge === "right" ? lights - 1 : 0;
        const a = o.u0 + lightW * i + f;
        const b = a + lightW - 2 * f;
        const apexX = o.hinge === "right" ? b : a;
        const farX = o.hinge === "right" ? a : b;
        const mid = (o.sillM + o.headM) / 2;
        out.push(
          ...dashed("A-ELEV-ANNO", [farX, o.sillM + f], [apexX, mid], 0.1),
          ...dashed("A-ELEV-ANNO", [apexX, mid], [farX, o.headM - f], 0.1)
        );
      }
    } else if (o.kind === "sliding" || o.kind === "bifold") {
      const leaves = (_b = o.panels) != null ? _b : o.kind === "bifold" ? 3 : 2;
      for (let i = 1; i < leaves; i += 1) {
        const x = o.u0 + (o.u1 - o.u0) * i / leaves;
        out.push(
          line("A-ELEV-GLAZ", [x - mm(25), o.sillM + f], [x - mm(25), o.headM - f]),
          line("A-ELEV-GLAZ", [x + mm(25), o.sillM + f], [x + mm(25), o.headM - f])
        );
      }
      if (!o.plain) {
        const y = (o.sillM + o.headM) / 2;
        out.push(
          line("A-ELEV-ANNO", [o.u0 + 0.2, y], [o.u1 - 0.2, y]),
          line("A-ELEV-ANNO", [o.u1 - 0.2, y], [o.u1 - 0.35, y + 0.08]),
          line("A-ELEV-ANNO", [o.u1 - 0.2, y], [o.u1 - 0.35, y - 0.08])
        );
      }
    }
    if (lightW >= 0.4 && !o.plain) {
      for (let i = 0; i < lights; i += 1) {
        const a = o.u0 + lightW * i + f * 2;
        const b = a + lightW - f * 4;
        if (b <= a) continue;
        const lo = o.kind === "door" || o.kind === "bifold" ? o.sillM + (o.headM - o.sillM) * 0.38 + f * 2 : o.sillM + f * 2;
        const hi = o.headM - f * 2;
        const span = Math.min(b - a, (hi - lo) * 0.55);
        out.push(line("A-ELEV-HATCH", [a, hi - span], [a + span, hi]));
      }
    }
    if (o.kind === "door" && o.style === "victorian" && o.detail !== "modern") {
      const h = o.headM - o.sillM;
      const transom = o.headM - Math.min(0.45, h * 0.2);
      const inset = mm(110);
      const midRail = o.sillM + h * 0.52;
      const centre = (o.u0 + o.u1) / 2;
      out.push(
        // Transom, and the fanlight over it in three lights.
        line("A-ELEV-GLAZ", [o.u0 + f, transom], [o.u1 - f, transom]),
        line("A-ELEV-GLAZ", [o.u0 + f, transom - mm(50)], [o.u1 - f, transom - mm(50)]),
        line("A-ELEV-GLAZ", [o.u0 + (o.u1 - o.u0) / 3, transom], [o.u0 + (o.u1 - o.u0) / 3, o.headM - f]),
        line("A-ELEV-GLAZ", [o.u1 - (o.u1 - o.u0) / 3, transom], [o.u1 - (o.u1 - o.u0) / 3, o.headM - f])
      );
      const panel = (x0, y0, x1, y1) => out.push(
        line("A-ELEV-GLAZ", [x0, y0], [x1, y0]),
        line("A-ELEV-GLAZ", [x1, y0], [x1, y1]),
        line("A-ELEV-GLAZ", [x1, y1], [x0, y1]),
        line("A-ELEV-GLAZ", [x0, y1], [x0, y0])
      );
      const top0 = midRail + inset;
      const top1 = transom - mm(50) - inset;
      const bot0 = o.sillM + inset;
      const bot1 = midRail - inset;
      panel(o.u0 + inset, top0, centre - inset / 2, top1);
      panel(centre + inset / 2, top0, o.u1 - inset, top1);
      panel(o.u0 + inset, bot0, centre - inset / 2, bot1);
      panel(centre + inset / 2, bot0, o.u1 - inset, bot1);
    } else if (o.kind === "door" && o.style === "six-panel") {
      const h = o.headM - o.sillM;
      const inset = mm(110);
      const centre = (o.u0 + o.u1) / 2;
      const bands = [
        [o.sillM + inset, o.sillM + h * 0.28],
        [o.sillM + h * 0.34, o.sillM + h * 0.72],
        [o.sillM + h * 0.78, o.headM - inset]
      ];
      for (const [y0, y1] of bands) {
        for (const [x0, x1] of [
          [o.u0 + inset, centre - inset / 2],
          [centre + inset / 2, o.u1 - inset]
        ]) {
          out.push(
            line("A-ELEV-GLAZ", [x0, y0], [x1, y0]),
            line("A-ELEV-GLAZ", [x1, y0], [x1, y1]),
            line("A-ELEV-GLAZ", [x1, y1], [x0, y1]),
            line("A-ELEV-GLAZ", [x0, y1], [x0, y0])
          );
        }
      }
    } else if (o.kind === "door" && o.style === "half-glazed") {
      const h = o.headM - o.sillM;
      const rail = o.sillM + h * 0.45;
      const centre = (o.u0 + o.u1) / 2;
      const mid = rail + (o.headM - rail) / 2;
      out.push(
        line("A-ELEV-GLAZ", [o.u0 + f, rail], [o.u1 - f, rail]),
        line("A-ELEV-GLAZ", [centre, rail], [centre, o.headM - f]),
        line("A-ELEV-GLAZ", [o.u0 + f, mid], [o.u1 - f, mid])
      );
    } else if (o.kind === "door") {
      const rail = o.sillM + (o.headM - o.sillM) * 0.38;
      out.push(line("A-ELEV-GLAZ", [o.u0 + f, rail], [o.u1 - f, rail]));
    }
    if (o.style === "casement-toplight") {
      const head = o.headM - f - Math.min(0.45, (o.headM - o.sillM) * 0.28);
      out.push(line("A-ELEV-GLAZ", [o.u0 + f, head], [o.u1 - f, head]));
    }
    if (o.kind === "door" && !o.plain) {
      const step = mm(150);
      out.push(
        line("A-ELEV-GLAZ", [o.u0 - step, o.sillM], [o.u1 + step, o.sillM]),
        line("A-ELEV-GLAZ", [o.u0 - step, o.sillM - mm(60)], [o.u1 + step, o.sillM - mm(60)]),
        line("A-ELEV-GLAZ", [o.u0 - step, o.sillM], [o.u0 - step, o.sillM - mm(60)]),
        line("A-ELEV-GLAZ", [o.u1 + step, o.sillM], [o.u1 + step, o.sillM - mm(60)])
      );
      const handleX = o.hinge === "right" ? o.u0 + mm(150) : o.u1 - mm(150);
      const handleY = o.sillM + 1;
      out.push(
        line("A-ELEV-GLAZ", [handleX, handleY - mm(60)], [handleX, handleY + mm(60)])
      );
    }
    return out;
  }
  function bargeBoard(a, b, depthM = 0.18) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = dy / len * depthM;
    const ny = -dx / len * depthM;
    return [line("A-ELEV-ROOF", [a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny])];
  }
  function chimney(atX, baseY, widthM = 0.9, aboveM = 0.95) {
    const h = aboveM;
    const x0 = atX - widthM / 2;
    const x1 = atX + widthM / 2;
    const top = baseY + h;
    const cap = 0.1;
    return [
      line("A-ELEV-WALL", [x0, baseY], [x0, top]),
      line("A-ELEV-WALL", [x1, baseY], [x1, top]),
      // Corbelled cap, oversailing the stack both sides.
      line("A-ELEV-WALL", [x0 - 0.07, top], [x1 + 0.07, top]),
      line("A-ELEV-WALL", [x0 - 0.07, top], [x0 - 0.07, top + cap]),
      line("A-ELEV-WALL", [x1 + 0.07, top], [x1 + 0.07, top + cap]),
      line("A-ELEV-WALL", [x0 - 0.07, top + cap], [x1 + 0.07, top + cap]),
      // One pot.
      line("A-ELEV-ROOF", [atX - 0.13, top + cap], [atX - 0.13, top + cap + 0.32]),
      line("A-ELEV-ROOF", [atX + 0.13, top + cap], [atX + 0.13, top + cap + 0.32]),
      line("A-ELEV-ROOF", [atX - 0.13, top + cap + 0.32], [atX + 0.13, top + cap + 0.32])
    ];
  }
  function simpleRoofOverhang(spec) {
    var _a, _b;
    const detail = (_a = spec.detailLevel) != null ? _a : spec.plain === true ? "plain" : "detailed";
    return ((_b = spec.simpleRoof) != null ? _b : detail !== "detailed") ? 0.3 : 0.2;
  }
  function buildElevationView(spec) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s;
    const out = [];
    const tScale = (_a = spec.textScale) != null ? _a : 1;
    const charW = CHAR_W * tScale;
    const text4 = (layer, at, heightMm, value) => rawText(layer, at, heightMm * tScale, value);
    const W = spec.widthM;
    const span = (_b = spec.spanM) != null ? _b : W;
    const pitch = (_c = spec.pitchDeg) != null ? _c : spec.ridgeM && spec.ridgeM > spec.eavesM ? Math.atan((spec.ridgeM - spec.eavesM) * 2 / span) * 180 / Math.PI : 0;
    const ridge = (_d = spec.ridgeM) != null ? _d : spec.roof === "flat" || spec.roof === "mono" ? spec.eavesM : spec.eavesM + span / 2 * Math.tan(pitch * Math.PI / 180);
    const eavesSide = ((_e = spec.roofView) != null ? _e : "gable-end") === "eaves-side";
    const wallTopM = eavesSide ? spec.eavesM - mm(245) : spec.eavesM;
    out.push(
      line("A-ELEV-WALL", [0, 0], [0, wallTopM]),
      line("A-ELEV-WALL", [W, 0], [W, wallTopM])
    );
    const o = simpleRoofOverhang(spec);
    const view = (_f = spec.roofView) != null ? _f : "gable-end";
    const detail = (_g = spec.detailLevel) != null ? _g : spec.plain === true ? "plain" : "detailed";
    const plain = detail !== "detailed";
    const rainwater = true;
    const figures = detail !== "plain";
    const simpleRoof = (_h = spec.simpleRoof) != null ? _h : plain;
    const hipped = spec.roof === "hipped" && ridge > spec.eavesM;
    const hipInset = hipped && view === "eaves-side" ? Math.min(
      (ridge - spec.eavesM) / Math.tan(pitch * Math.PI / 180),
      (W + 2 * o) * 0.45
    ) : 0;
    const ridgeL = -o + hipInset;
    const ridgeR = W + o - hipInset;
    if (spec.roof !== "flat" && spec.roof !== "mono" && view === "eaves-side") {
      out.push(
        line("A-ELEV-WALL", [-o, spec.eavesM], [W + o, spec.eavesM]),
        line("A-ELEV-WALL", [ridgeL, ridge], [ridgeR, ridge]),
        ...simpleRoof ? [] : tileHatch(
          [-o, spec.eavesM],
          [W + o, spec.eavesM],
          [ridgeL, ridge],
          [ridgeR, ridge]
        )
      );
      if (hipped) {
        out.push(
          line("A-ELEV-WALL", [-o, spec.eavesM], [ridgeL, ridge]),
          line("A-ELEV-WALL", [W + o, spec.eavesM], [ridgeR, ridge])
        );
      } else {
        out.push(
          line("A-ELEV-WALL", [-o, spec.eavesM], [-o, ridge]),
          line("A-ELEV-WALL", [W + o, spec.eavesM], [W + o, ridge])
        );
      }
    } else if (spec.roof === "gable") {
      out.push(
        line("A-ELEV-WALL", [-o, spec.eavesM], [W / 2, ridge]),
        line("A-ELEV-WALL", [W / 2, ridge], [W + o, spec.eavesM]),
        ...simpleRoof ? [] : tileHatch([-o, spec.eavesM], [W + o, spec.eavesM], [W / 2, ridge], [W / 2, ridge])
      );
    } else if (spec.roof === "hipped") {
      const inset = W * 0.25;
      out.push(
        line("A-ELEV-WALL", [-o, spec.eavesM], [inset, ridge]),
        line("A-ELEV-ROOF", [inset, ridge], [W - inset, ridge]),
        line("A-ELEV-WALL", [W - inset, ridge], [W + o, spec.eavesM]),
        ...simpleRoof ? [] : tileHatch([-o, spec.eavesM], [W + o, spec.eavesM], [inset, ridge], [W - inset, ridge])
      );
    } else if (spec.roof === "mono") {
      out.push(
        line("A-ELEV-WALL", [-o, spec.eavesM], [W + o, ridge]),
        ...simpleRoof ? [] : tileHatch([-o, spec.eavesM], [W + o, spec.eavesM], [-o, ridge], [W + o, ridge])
      );
    } else {
      out.push(line("A-ELEV-WALL", [-o, spec.eavesM], [W + o, spec.eavesM]));
    }
    if (simpleRoof) {
      const across = eavesSide ? [
        line("A-ELEV-ROOF", [-o, spec.eavesM - mm(180)], [W + o, spec.eavesM - mm(180)])
      ] : [];
      out.push(
        line("A-ELEV-WALL", [-o, spec.eavesM], [W + o, spec.eavesM]),
        ...across,
        line("A-ELEV-ROOF", [-o, spec.eavesM], [-o, spec.eavesM - mm(180)]),
        line("A-ELEV-ROOF", [W + o, spec.eavesM], [W + o, spec.eavesM - mm(180)]),
        ...rainwater ? [
          ...eavesSide ? [
            line("A-ELEV-ROOF", [-o, spec.eavesM - mm(245)], [W + o, spec.eavesM - mm(245)])
          ] : [],
          line("A-ELEV-ROOF", [-o, spec.eavesM - mm(180)], [-o, spec.eavesM - mm(245)]),
          line("A-ELEV-ROOF", [W + o, spec.eavesM - mm(180)], [W + o, spec.eavesM - mm(245)])
        ] : []
      );
      if (ridge > spec.eavesM) {
        if (view === "eaves-side") {
          out.push(
            line("A-ELEV-ROOF", [ridgeL, ridge - mm(100)], [ridgeR, ridge - mm(100)]),
            line("A-ELEV-ROOF", [ridgeL, ridge + mm(60)], [ridgeR, ridge + mm(60)]),
            line("A-ELEV-ROOF", [ridgeL, ridge], [ridgeL, ridge + mm(60)]),
            line("A-ELEV-ROOF", [ridgeR, ridge], [ridgeR, ridge + mm(60)]),
            ...hipped ? [] : [
              line("A-ELEV-ROOF", [-o + 0.1, spec.eavesM], [-o + 0.1, ridge]),
              line("A-ELEV-ROOF", [W + o - 0.1, spec.eavesM], [W + o - 0.1, ridge])
            ]
          );
        } else if (spec.roof === "gable") {
          out.push(
            ...bargeBoard([-o, spec.eavesM], [W / 2, ridge]),
            ...bargeBoard([W / 2, ridge], [W + o, spec.eavesM]),
            // The ridge tile, seen end-on.
            line("A-ELEV-ROOF", [W / 2 - 0.16, ridge], [W / 2 + 0.16, ridge]),
            line("A-ELEV-ROOF", [W / 2 - 0.16, ridge], [W / 2 - 0.16, ridge + mm(70)]),
            line("A-ELEV-ROOF", [W / 2 + 0.16, ridge], [W / 2 + 0.16, ridge + mm(70)]),
            line("A-ELEV-ROOF", [W / 2 - 0.16, ridge + mm(70)], [W / 2 + 0.16, ridge + mm(70)])
          );
        } else if (spec.roof === "hipped") {
          const inset = W * 0.25;
          out.push(
            ...bargeBoard([-o, spec.eavesM], [inset, ridge]),
            ...bargeBoard([W - inset, ridge], [W + o, spec.eavesM]),
            line("A-ELEV-ROOF", [inset, ridge - mm(120)], [W - inset, ridge - mm(120)])
          );
        }
      } else if (spec.roof === "mono") {
        out.push(...bargeBoard([-o, spec.eavesM], [W + o, ridge]));
      }
    } else {
      out.push(
        line("A-ELEV-ROOF", [-o, spec.eavesM], [W + o, spec.eavesM]),
        line("A-ELEV-ROOF", [-o, spec.eavesM - mm(200)], [W + o, spec.eavesM - mm(200)]),
        line("A-ELEV-ROOF", [-o, spec.eavesM - mm(265)], [W + o, spec.eavesM - mm(265)]),
        line("A-ELEV-ROOF", [-o, spec.eavesM], [-o, spec.eavesM - mm(200)]),
        line("A-ELEV-ROOF", [W + o, spec.eavesM], [W + o, spec.eavesM - mm(200)])
      );
    }
    if (simpleRoof) {
    } else if (ridge > spec.eavesM && view === "eaves-side") {
      out.push(line("A-ELEV-ROOF", [ridgeL, ridge - mm(100)], [ridgeR, ridge - mm(100)]));
    } else if (ridge > spec.eavesM) {
      const half = spec.roof === "hipped" ? W * 0.25 : W / 2;
      out.push(
        line("A-ELEV-ROOF", [-o, spec.eavesM + mm(100)], [half, ridge + mm(100)]),
        line(
          "A-ELEV-ROOF",
          [spec.roof === "hipped" ? W - half : half, ridge + mm(100)],
          [W + o, spec.eavesM + mm(100)]
        )
      );
      if (spec.roof === "gable") {
        out.push(line("A-ELEV-ROOF", [half - 0.3, ridge], [half + 0.3, ridge]));
      }
    }
    if (spec.chimney && ridge > spec.eavesM) {
      const stackW = 0.9;
      const drop = view === "eaves-side" ? 0 : stackW / 2 * Math.tan(pitch * Math.PI / 180);
      const at = view === "eaves-side" ? W * 0.72 : W / 2;
      out.push(...chimney(at, ridge - drop, stackW, 0.95 + drop));
    }
    if (plain) {
      out.push(
        line("A-ELEV-WALL", [-0.6, 0], [W + 0.6, 0]),
        // The damp course, which is where the doors sit.
        line("A-ELEV-ROOF", [-0.06, spec.dpcM], [W + 0.06, spec.dpcM])
      );
    } else {
      out.push(line("A-ELEV-WALL", [-1.5, 0], [W + 1.5, 0]));
      for (let x = -1.4; x < W + 1.5; x += 0.35) {
        out.push(line("A-ELEV-HATCH", [x, 0], [x - 0.18, -0.18]));
      }
    }
    const hiddenByWing = (op) => {
      var _a2;
      return ((_a2 = spec.wings) != null ? _a2 : []).some(
        (w) => op.u1 > w.u0 + 1e-6 && op.u0 < w.u1 - 1e-6 && op.sillM < w.eavesM - 1e-6
      );
    };
    for (const op of spec.openings) {
      if (hiddenByWing(op)) continue;
      out.push(...opening({ ...op, plain, detail }));
    }
    for (const wing of (_i = spec.wings) != null ? _i : []) {
      if (!(wing.u1 > wing.u0 && wing.eavesM > 0)) continue;
      const wEaves = wing.eavesM;
      const wRidge = (_j = wing.ridgeM) != null ? _j : wEaves;
      const wRoof = (_k = wing.roof) != null ? _k : wRidge > wEaves ? "gable" : "flat";
      const wo = 0.15;
      out.push(
        // Returns to the ground, and the face between them.
        line("A-ELEV-WALL", [wing.u0, 0], [wing.u0, wEaves]),
        line("A-ELEV-WALL", [wing.u1, 0], [wing.u1, wEaves]),
        line("A-ELEV-WALL", [wing.u0, 0], [wing.u1, 0])
      );
      if (wRoof === "flat") {
        out.push(
          line("A-ELEV-WALL", [wing.u0 - wo, wEaves], [wing.u1 + wo, wEaves]),
          line("A-ELEV-ROOF", [wing.u0 - wo, wEaves - mm(140)], [wing.u1 + wo, wEaves - mm(140)]),
          line("A-ELEV-ROOF", [wing.u0 - wo, wEaves], [wing.u0 - wo, wEaves - mm(140)]),
          line("A-ELEV-ROOF", [wing.u1 + wo, wEaves], [wing.u1 + wo, wEaves - mm(140)])
        );
      } else if (wRoof === "gable") {
        const mid2 = (wing.u0 + wing.u1) / 2;
        out.push(
          line("A-ELEV-WALL", [wing.u0 - wo, wEaves], [mid2, wRidge]),
          line("A-ELEV-WALL", [mid2, wRidge], [wing.u1 + wo, wEaves]),
          line("A-ELEV-ROOF", [wing.u0 - wo, wEaves - mm(180)], [wing.u1 + wo, wEaves - mm(180)])
        );
      } else {
        const up = wRoof === "lean-to-right";
        out.push(
          line(
            "A-ELEV-WALL",
            [wing.u0 - wo, up ? wEaves : wRidge],
            [wing.u1 + wo, up ? wRidge : wEaves]
          ),
          // The low eaves, with a fascia under it.
          line(
            "A-ELEV-ROOF",
            [up ? wing.u0 - wo : wing.u1 + wo, wEaves - mm(180)],
            [up ? wing.u0 - wo : wing.u1 + wo, wEaves]
          )
        );
      }
      for (const op of (_l = wing.openings) != null ? _l : []) {
        out.push(...opening({ ...op, plain, detail }));
      }
      if (wing.label) {
        const at = (wing.u0 + wing.u1) / 2 - wing.label.length * CHAR_W / 2;
        out.push(text4("A-ELEV-ANNO", [at, wEaves + 0.35], MIN_TEXT, wing.label));
      }
    }
    if (detail === "detailed" && spec.openings.length > 1) {
      const ground = [...spec.openings].filter((p) => p.sillM < spec.eavesM / 2).sort((a, b) => a.u0 - b.u0);
      for (let i = 0; i < ground.length - 1; i += 1) {
        const gap = ground[i + 1].u0 - ground[i].u1;
        if (gap < 0.3 || gap > 1.2) continue;
        const top = Math.max(ground[i].headM, ground[i + 1].headM) + 0.12;
        for (const x of [ground[i].u1 + 0.06, ground[i + 1].u0 - 0.06]) {
          out.push(line("A-ELEV-ROOF", [x, 0], [x, top]));
        }
      }
    }
    const door = spec.canopy ? spec.openings.find((op) => op.kind === "door") : void 0;
    let canopyHole = null;
    if (door) {
      const cx = (door.u0 + door.u1) / 2;
      const y0 = door.headM + 0.35;
      const y1 = door.headM + 0.75;
      out.push(
        line("A-ELEV-ROOF", [cx - 1, y0], [cx + 1, y0]),
        line("A-ELEV-ROOF", [cx - 1, y0], [cx - 0.75, y1]),
        line("A-ELEV-ROOF", [cx + 1, y0], [cx + 0.75, y1]),
        line("A-ELEV-ROOF", [cx - 0.75, y1], [cx + 0.75, y1])
      );
      canopyHole = { x0: cx - 1, y0: y0 - 0.06, x1: cx + 1, y1 };
    }
    const reveal = mm(110);
    const holes = spec.openings.map((op) => ({
      x0: op.u0 - reveal,
      y0: op.sillM - (op.kind === "door" ? mm(90) : mm(110)),
      x1: op.u1 + reveal,
      y1: op.headM + mm(110)
    }));
    if (canopyHole) holes.push(canopyHole);
    const labelHole = (x, y, chars) => {
      holes.push({
        x0: x - 0.05,
        y0: y - 0.04,
        x1: x + chars * charW,
        y1: y + 0.16
      });
    };
    for (const x of rainwater ? (_m = spec.rwpAt) != null ? _m : [] : []) {
      const top = spec.eavesM - mm(330);
      const onWing = ((_n = spec.wings) != null ? _n : []).filter((w) => x > w.u0 - 0.1 && x < w.u1 + 0.1).reduce((h, w) => Math.max(h, w.eavesM), 0);
      const foot = onWing > 0 ? onWing + 0.12 : 0.3;
      const bore = mm(68);
      out.push(
        line("A-ELEV-SERV", [x, foot], [x, top]),
        line("A-ELEV-SERV", [x + bore, foot], [x + bore, top]),
        // Swan neck off the gutter outlet.
        line("A-ELEV-SERV", [x, top], [x - mm(90), spec.eavesM - mm(200)]),
        line("A-ELEV-SERV", [x + bore, top], [x - mm(22), spec.eavesM - mm(200)])
      );
      for (let y = foot + 0.6; y < top - 0.2; y += 1.8) {
        out.push(
          line("A-ELEV-SERV", [x - mm(45), y], [x + bore + mm(45), y]),
          line("A-ELEV-SERV", [x - mm(45), y], [x - mm(45), y + mm(60)]),
          line("A-ELEV-SERV", [x + bore + mm(45), y], [x + bore + mm(45), y + mm(60)])
        );
      }
      const shoe = onWing > 0 ? onWing + 0.02 : 0.06;
      out.push(
        line("A-ELEV-SERV", [x, foot], [x - mm(130), shoe]),
        line("A-ELEV-SERV", [x + bore, foot], [x - mm(62), shoe]),
        line("A-ELEV-SERV", [x - mm(130), shoe], [x - mm(62), shoe])
      );
      if (figures) {
        const nearRight = x > W / 2;
        const lx = nearRight ? x - 0.62 : x + 0.22;
        out.push(text4("A-ELEV-ANNO", [lx, 0.6], MIN_TEXT, "RWP"));
        labelHole(lx, 0.6, 3);
      }
    }
    if (spec.svpAt != null && !plain) {
      const sx = spec.svpAt;
      out.push(
        line("A-ELEV-SERV", [sx, 0], [sx, spec.eavesM + 0.6]),
        line("A-ELEV-SERV", [sx + 0.11, 0], [sx + 0.11, spec.eavesM + 0.6]),
        // The open terminal, drawn so the vent is unmistakable.
        line("A-ELEV-SERV", [sx - 0.07, spec.eavesM + 0.6], [sx + 0.18, spec.eavesM + 0.6])
      );
      const sLabel = "SVP 110";
      const slx = sx > W / 2 ? sx - 0.1 - sLabel.length * charW : sx + 0.22;
      out.push(text4("A-ELEV-ANNO", [slx, 1.25], MIN_TEXT, sLabel));
      labelHole(slx, 1.25, sLabel.length);
    }
    if (spec.flueAt != null && !plain) {
      const fx = spec.flueAt;
      out.push(
        line("A-ELEV-SERV", [fx, 2.2], [fx + 0.25, 2.2]),
        line("A-ELEV-SERV", [fx, 2.35], [fx + 0.25, 2.35]),
        line("A-ELEV-SERV", [fx + 0.25, 2.2], [fx + 0.25, 2.35])
      );
      const label = "Boiler flue";
      const lw = label.length * charW;
      let lx = fx + 0.125 - lw / 2;
      const leftEdge = Math.max(
        0,
        ...spec.openings.filter((p) => p.u1 <= fx).map((p) => p.u1)
      );
      const rightEdge = Math.min(
        W,
        ...spec.openings.filter((p) => p.u0 >= fx + 0.25).map((p) => p.u0)
      );
      lx = Math.max(leftEdge + 0.1, Math.min(lx, rightEdge - lw - 0.1));
      out.push(text4("A-ELEV-ANNO", [lx, 1.78], MIN_TEXT, label));
      labelHole(lx, 1.78, label.length);
    }
    if (!plain) out.push(...brickHatch(0, 0, W, spec.eavesM, holes));
    let chainX = W + 0.6;
    if (figures) {
      const datumX = W + 2;
      const levels = [
        [0, "GL +0.000"],
        [spec.dpcM, `DPC +${spec.dpcM.toFixed(3)}`],
        [spec.groundFflM, `GF FFL +${spec.groundFflM.toFixed(3)}`]
      ];
      if (spec.firstFflM != null) levels.push([spec.firstFflM, `FF FFL +${spec.firstFflM.toFixed(3)}`]);
      levels.push([spec.eavesM, `EAVES +${spec.eavesM.toFixed(3)}`]);
      if (ridge > spec.eavesM) levels.push([ridge, `RIDGE +${ridge.toFixed(3)}`]);
      const sorted = [...levels].sort((a, b) => a[0] - b[0]);
      let lastY = -Infinity;
      let step2 = 0;
      let maxStep = 0;
      for (const [y, label] of sorted) {
        step2 = y - lastY < 0.35 ? step2 + 1 : 0;
        maxStep = Math.max(maxStep, step2);
        lastY = y;
        const lx = datumX + step2 * 1.7;
        out.push(...dashed("A-ELEV-DIMS", [-0.6, y], [datumX, y]));
        out.push(
          line("A-ELEV-DIMS", [datumX, y], [datumX + 0.18, y + 0.1]),
          line("A-ELEV-DIMS", [datumX + 0.18, y + 0.1], [datumX + 0.18, y - 0.1]),
          line("A-ELEV-DIMS", [datumX + 0.18, y - 0.1], [datumX, y]),
          // Ground level reads above its own line, not into the hatch.
          text4("A-ELEV-DIMS", [lx + 0.28, y === 0 ? -0.33 : y - 0.05], MIN_TEXT + 10, label)
        );
        if (step2) out.push(line("A-ELEV-DIMS", [datumX + 0.18, y], [lx + 0.22, y]));
      }
      chainX = datumX + maxStep * 1.7 + 2.6;
      const raw = [0, spec.groundFflM, spec.firstFflM, spec.eavesM, ridge].filter((v) => v != null).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
      const stops = [];
      for (const y of raw) {
        if (stops.length && y - stops[stops.length - 1] < 0.3) {
          if (y === ridge) stops[stops.length - 1] = ridge;
          continue;
        }
        stops.push(y);
      }
      if (stops[0] !== 0) stops.unshift(0);
      if (stops[stops.length - 1] !== ridge) stops.push(ridge);
      out.push(line("A-ELEV-DIMS", [chainX, stops[0]], [chainX, stops[stops.length - 1]]));
      for (const y of stops) {
        out.push(line("A-ELEV-DIMS", [chainX - 0.12, y], [chainX + 0.12, y]));
      }
      for (let i = 0; i < stops.length - 1; i += 1) {
        const span2 = stops[i + 1] - stops[i];
        out.push(
          text4("A-ELEV-DIMS", [chainX + 0.18, (stops[i] + stops[i + 1]) / 2], MIN_TEXT, (span2 * 1e3).toFixed(0))
        );
      }
      out.push(
        line("A-ELEV-DIMS", [chainX + 1.2, 0], [chainX + 1.2, ridge]),
        line("A-ELEV-DIMS", [chainX + 1.08, 0], [chainX + 1.32, 0]),
        line("A-ELEV-DIMS", [chainX + 1.08, ridge], [chainX + 1.32, ridge]),
        text4("A-ELEV-DIMS", [chainX + 1.38, ridge / 2], MIN_TEXT + 20, `${(ridge * 1e3).toFixed(0)} overall`)
      );
      if (pitch > 0.5 && view === "gable-end") {
        const px = W * 0.18;
        const py = spec.eavesM + 0.15;
        const run = 1;
        const rise = run * Math.tan(pitch * Math.PI / 180);
        out.push(
          line("A-ELEV-DIMS", [px, py], [px + run, py]),
          line("A-ELEV-DIMS", [px + run, py], [px + run, py + rise]),
          line("A-ELEV-DIMS", [px, py], [px + run, py + rise]),
          text4("A-ELEV-DIMS", [px + run + 0.2, py + rise / 2], MIN_TEXT + 40, `${pitch.toFixed(0)}\xB0`)
        );
      }
      const m = (_o = spec.materials) != null ? _o : {};
      const CHAR = charW;
      const leader = (from, to, label, side) => {
        const shoulder = side === "right" ? 0.45 : -0.45;
        const end = [to[0] + shoulder, to[1]];
        const textX = side === "right" ? end[0] + 0.1 : end[0] - 0.1 - label.length * CHAR;
        out.push(
          line("A-ELEV-ANNO", from, to),
          line("A-ELEV-ANNO", to, end),
          text4("A-ELEV-ANNO", [textX, to[1] + 0.06], MIN_TEXT, label)
        );
      };
      leader(
        [W * 0.3, (spec.eavesM + ridge) / 2],
        [-1.4, ridge + 0.3],
        (_p = m.roof) != null ? _p : "Interlocking concrete roof tiles",
        "left"
      );
      leader(
        [W * 0.06, spec.eavesM * 0.62],
        [-1.4, spec.eavesM * 0.78],
        (_q = m.walls) != null ? _q : "Facing brickwork to match existing",
        "left"
      );
      if (pitch > 0.5 && view === "eaves-side") {
        leader(
          [W * 0.3, (spec.eavesM + ridge) / 2],
          [-1.4, ridge + 0.75],
          `Roof pitch ${pitch.toFixed(0)}\xB0 \u2014 see gable end`,
          "left"
        );
      }
      leader(
        view === "eaves-side" ? [W * 0.14, spec.eavesM - mm(230)] : [-o + 0.04, spec.eavesM - mm(130)],
        [-1.4, spec.eavesM + 0.45],
        "Gutter 100 wide \xD7 65 deep on 200 fascia, 68 dia. RWP",
        "left"
      );
      const lowest = [...spec.openings].filter((op) => op.kind !== "door").sort((a, b) => a.sillM - b.sillM)[0];
      if (lowest) {
        leader(
          [lowest.u0 + 0.1, (lowest.sillM + lowest.headM) / 2],
          [-1.4, lowest.sillM - 0.25],
          (_r = m.windows) != null ? _r : "White uPVC double-glazed casement windows",
          "left"
        );
      }
      {
        const dimY = -0.45;
        const stops2 = [0, W];
        for (const op of spec.openings.filter((p) => p.sillM < spec.eavesM / 2)) {
          stops2.push(Number(op.u0.toFixed(3)), Number(op.u1.toFixed(3)));
        }
        const across = [];
        for (const x of [...new Set(stops2)].filter((v) => v >= 0 && v <= W).sort((a, b) => a - b)) {
          if (across.length && x - across[across.length - 1] < 0.35) {
            if (x === W) across[across.length - 1] = W;
            continue;
          }
          across.push(x);
        }
        if (across[0] !== 0) across.unshift(0);
        if (across[across.length - 1] !== W) across.push(W);
        out.push(line("A-ELEV-DIMS", [0, dimY], [W, dimY]));
        for (const x of across) {
          out.push(line("A-ELEV-DIMS", [x, dimY - 0.12], [x, dimY + 0.12]));
        }
        for (let i = 0; i < across.length - 1; i += 1) {
          const span2 = across[i + 1] - across[i];
          out.push(
            text4(
              "A-ELEV-DIMS",
              [(across[i] + across[i + 1]) / 2 - span2 * 0.22, dimY + 0.08],
              MIN_TEXT,
              (span2 * 1e3).toFixed(0)
            )
          );
        }
        out.push(
          line("A-ELEV-DIMS", [0, dimY - 0.55], [W, dimY - 0.55]),
          line("A-ELEV-DIMS", [0, dimY - 0.67], [0, dimY - 0.43]),
          line("A-ELEV-DIMS", [W, dimY - 0.67], [W, dimY - 0.43]),
          text4(
            "A-ELEV-DIMS",
            [W / 2 - 0.6, dimY - 0.47],
            MIN_TEXT + 20,
            `${(W * 1e3).toFixed(0)} overall`
          )
        );
      }
    }
    const title = spec.orientation ? `${spec.name} (${spec.orientation})` : spec.name;
    out.push(text4("A-ELEV-ANNO", [0, -1.75], 200, title.toUpperCase()));
    if (spec.provisional) {
      out.push(
        text4(
          "A-ELEV-ANNO",
          [0, -2.55],
          200,
          "PRELIMINARY - DIMENSIONS ASSUMED, NOT SURVEYED"
        )
      );
    }
    if (spec.scaleNote !== false && figures) {
      out.push(text4("A-ELEV-DIMS", [0, -2.2], MIN_TEXT + 20, (_s = spec.scaleNote) != null ? _s : "1:100 @ A3"));
    }
    const by = -2.7;
    const bar = [1, 2, 5, 10, 20, 50].reduce(
      (best, m) => m <= Math.max(1, W) ? m : best,
      1
    );
    const mid = bar / 2;
    const step = bar >= 20 ? 5 : 1;
    out.push(
      text4("A-ELEV-ANNO", [mid - 2.5 * (MIN_TEXT / 1e3) * 0.59, by + 0.5], MIN_TEXT, "SCALE"),
      line("A-ELEV-DIMS", [0, by], [bar, by])
    );
    for (let i = 0; i <= bar; i += step) {
      const tall = i % (step * 5) === 0;
      out.push(
        line("A-ELEV-DIMS", [i, by - (tall ? 0.2 : 0.11)], [i, by + (tall ? 0.2 : 0.11)])
      );
    }
    out.push(
      line("A-ELEV-DIMS", [0, by], [0.3, by + 0.13]),
      line("A-ELEV-DIMS", [0, by], [0.3, by - 0.13]),
      line("A-ELEV-DIMS", [bar, by], [bar - 0.3, by + 0.13]),
      line("A-ELEV-DIMS", [bar, by], [bar - 0.3, by - 0.13]),
      text4(
        "A-ELEV-DIMS",
        [mid - 2.5 * (MIN_TEXT / 1e3) * 0.59, by - 0.52],
        MIN_TEXT,
        `${bar * 1e3}`
      )
    );
    return {
      rows: out,
      width: chainX + 3.6,
      height: ridge + 4.2
    };
  }
  function elevationLayerRows() {
    const out = [];
    for (const l of ELEVATION_LAYERS) {
      out.push(
        pair(0, "LAYER"),
        pair(2, l.name),
        pair(70, 0),
        pair(62, l.colour),
        pair(6, "CONTINUOUS"),
        // Lineweight in hundredths of a millimetre, as DXF carries it.
        pair(370, Math.round(l.lineweightMm * 100))
      );
    }
    return out;
  }

  // packages/measure-core/src/elevationTitleBlock.ts
  var pair2 = (code, value) => code + "\n" + value;
  function line2(layer, a, b) {
    return [
      pair2(0, "LINE"),
      pair2(8, layer),
      pair2(10, a[0].toFixed(1)),
      pair2(20, a[1].toFixed(1)),
      pair2(30, "0.0"),
      pair2(11, b[0].toFixed(1)),
      pair2(21, b[1].toFixed(1)),
      pair2(31, "0.0")
    ].join("\n");
  }
  function text(layer, at, heightMm, value) {
    return [
      pair2(0, "TEXT"),
      pair2(8, layer),
      pair2(10, at[0].toFixed(1)),
      pair2(20, at[1].toFixed(1)),
      pair2(30, "0.0"),
      pair2(40, heightMm.toFixed(1)),
      pair2(1, value.replace(/\n/g, " "))
    ].join("\n");
  }
  function shiftRows(rows, dx, dy) {
    return rows.map((row) => {
      const parts = row.split("\n");
      for (let i = 0; i + 1 < parts.length; i += 2) {
        const code = Number(parts[i]);
        const v = Number(parts[i + 1]);
        if (!Number.isFinite(v)) continue;
        if (code === 10 || code === 11) parts[i + 1] = (v + dx).toFixed(1);
        else if (code === 20 || code === 21) parts[i + 1] = (v + dy).toFixed(1);
      }
      return parts.join("\n");
    });
  }
  var textWidth = (s, h) => s.length * 0.59 * h;
  function rowsBounds(rows) {
    var _a;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const row of rows) {
      const p = row.split("\n");
      const isText = p[1] === "TEXT";
      const h = isText ? Number(p[p.indexOf("40") + 1]) : 0;
      const value = isText ? (_a = p[p.indexOf("1") + 1]) != null ? _a : "" : "";
      for (let i = 0; i + 1 < p.length; i += 2) {
        const code = Number(p[i]);
        const v = Number(p[i + 1]);
        if (!Number.isFinite(v)) continue;
        if (code === 10 || code === 11) {
          x0 = Math.min(x0, v);
          x1 = Math.max(x1, v + (isText ? textWidth(value, h) : 0));
        } else if (code === 20 || code === 21) {
          y0 = Math.min(y0, v - (isText ? h * 0.25 : 0));
          y1 = Math.max(y1, v + (isText ? h * 0.75 : 0));
        }
      }
    }
    return { x0, y0, x1, y1 };
  }
  function titleBlockRows(info, right, bottom) {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const W = 17e3;
    const rowH = 1500;
    const pad = 420;
    const rows = [];
    const x0 = right - W;
    const fields = [
      ["PROJECT", info.project || "\u2014"],
      ["DRAWING", (_a = info.title) != null ? _a : "PROPOSED ELEVATIONS"],
      [
        "SCALE",
        `${(_b = info.scale) != null ? _b : "1:100"} @ ${(_c = info.paper) != null ? _c : "A3"}`
      ],
      ["DATE", (_d = info.date) != null ? _d : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)]
    ];
    if (info.provisional) {
      fields.push(["STATUS", "PRELIMINARY - DIMENSIONS ASSUMED"]);
    }
    const H = rowH * (fields.length + 3);
    const y0 = bottom;
    rows.push(
      line2("A-ELEV-TITLE", [x0, y0], [right, y0]),
      line2("A-ELEV-TITLE", [right, y0], [right, y0 + H]),
      line2("A-ELEV-TITLE", [right, y0 + H], [x0, y0 + H]),
      line2("A-ELEV-TITLE", [x0, y0 + H], [x0, y0])
    );
    rows.push(
      line2("A-ELEV-TITLE", [x0, y0 + rowH * 2], [right, y0 + rowH * 2]),
      text(
        "A-ELEV-TITLE",
        [x0 + pad, y0 + rowH * 1.22],
        560,
        (_e = info.practice) != null ? _e : "TM Architectural Designs Ltd"
      ),
      text(
        "A-ELEV-TITLE",
        /*
         * The smallest string on the sheet, so it gets the most
         * room. At 360 it survived a vector print and closed up
         * on a downsampled raster; 420 with the pen following
         * the letter keeps it open at either.
         */
        [x0 + pad, y0 + pad + 180],
        420,
        (_f = info.contact) != null ? _f : "inquiries@tmdesignsltd.com"
      )
    );
    const numX = right - 5400;
    rows.push(
      line2("A-ELEV-TITLE", [numX, y0 + rowH * 2], [numX, y0 + rowH * 3]),
      line2("A-ELEV-TITLE", [x0, y0 + rowH * 3], [right, y0 + rowH * 3]),
      text("A-ELEV-TITLE", [x0 + pad, y0 + rowH * 2.66], 280, "DRAWING NUMBER"),
      text(
        "A-ELEV-TITLE",
        [x0 + pad, y0 + rowH * 2.14],
        480,
        (_g = info.drawingNumber) != null ? _g : "TM-000-EL"
      ),
      text("A-ELEV-TITLE", [numX + pad, y0 + rowH * 2.66], 280, "REVISION"),
      text("A-ELEV-TITLE", [numX + pad, y0 + rowH * 2.14], 480, (_h = info.revision) != null ? _h : "P1")
    );
    [...fields].reverse().forEach(([label, value], i) => {
      const y = y0 + rowH * (3 + i);
      if (i > 0) rows.push(line2("A-ELEV-TITLE", [x0, y], [right, y]));
      rows.push(
        text("A-ELEV-TITLE", [x0 + pad, y + rowH * 0.6], 280, label),
        text("A-ELEV-TITLE", [x0 + pad, y + rowH * 0.14], 420, value)
      );
    });
    return { rows, width: W, height: H };
  }
  function buildElevationSheet(specs, info) {
    const views = specs.map(
      (s) => buildElevationView({ ...s, scaleNote: false, textScale: 1.25 })
    );
    const gap = 3e3;
    const margin = 2500;
    const boxes = views.map((v) => rowsBounds(v.rows));
    const colW = [0, 0];
    const rowH = [0, 0];
    boxes.forEach((b, i) => {
      const c = i % 2;
      const r = Math.floor(i / 2);
      colW[c] = Math.max(colW[c], b.x1 - b.x0);
      rowH[r] = Math.max(rowH[r], b.y1 - b.y0);
    });
    const body = [];
    views.forEach((v, i) => {
      const c = i % 2;
      const r = Math.floor(i / 2);
      const b = boxes[i];
      const left = margin + (c === 1 ? colW[0] + gap : 0);
      const top = -(margin + (r === 1 ? rowH[0] + gap : 0));
      body.push(...shiftRows(v.rows, left - b.x0, top - b.y1));
    });
    const sheetW = margin * 2 + colW[0] + gap + colW[1];
    const sheetH = margin * 2 + rowH[0] + gap + rowH[1];
    const block = titleBlockRows(info, 0, 0);
    const width = Math.max(sheetW, block.width + margin * 2);
    const height = sheetH + block.height + gap;
    const border = [
      line2("A-ELEV-TITLE", [0, 0], [width, 0]),
      line2("A-ELEV-TITLE", [width, 0], [width, -height]),
      line2("A-ELEV-TITLE", [width, -height], [0, -height]),
      line2("A-ELEV-TITLE", [0, -height], [0, 0]),
      // An inner trim line, as a plotted sheet has.
      line2("A-ELEV-TITLE", [600, -600], [width - 600, -600]),
      line2("A-ELEV-TITLE", [width - 600, -600], [width - 600, -height + 600]),
      line2("A-ELEV-TITLE", [width - 600, -height + 600], [600, -height + 600]),
      line2("A-ELEV-TITLE", [600, -height + 600], [600, -600])
    ];
    const placedBlock = shiftRows(
      block.rows,
      width - 900,
      -height + 900
    );
    const layers = elevationLayerRows();
    const titleLayer = [
      pair2(0, "LAYER"),
      pair2(2, "A-ELEV-TITLE"),
      pair2(70, 0),
      pair2(62, 7),
      pair2(6, "CONTINUOUS"),
      pair2(370, 35)
    ];
    const count = layers.filter((r) => r === "0\nLAYER").length + 1;
    return [
      "0\nSECTION",
      "2\nHEADER",
      "9\n$INSUNITS",
      "70\n4",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nTABLES",
      "0\nTABLE",
      "2\nLAYER",
      `70
${count}`,
      ...layers,
      ...titleLayer,
      "0\nENDTAB",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nENTITIES",
      ...border,
      ...body,
      ...placedBlock,
      "0\nENDSEC",
      "0\nEOF"
    ].join("\n") + "\n";
  }

  // packages/measure-core/src/massing.ts
  function eavesOf(b, storeyHeightM, fflM) {
    var _a;
    return (_a = b.eavesM) != null ? _a : fflM + storeyHeightM * Math.max(1, b.storeys);
  }
  function ridgeOf(b, eaves, pitchDeg) {
    var _a, _b;
    const roof = (_a = b.roof) != null ? _a : "gable";
    if (roof === "flat") return eaves;
    const w = Math.abs(b.x1 - b.x0);
    const d = Math.abs(b.z1 - b.z0);
    const axis = (_b = b.ridgeAxis) != null ? _b : w >= d ? "x" : "z";
    const span = axis === "x" ? d : w;
    if (roof === "lean-to") return eaves + span * Math.tan(pitchDeg * Math.PI / 180) * 0.5;
    return eaves + span / 2 * Math.tan(pitchDeg * Math.PI / 180);
  }
  function project(mass, side, viewWidthM) {
    var _a, _b, _c, _d, _e;
    const storeyHeightM = (_a = mass.storeyHeightM) != null ? _a : 2.5;
    const pitchDeg = (_b = mass.pitchDeg) != null ? _b : 35;
    const dpcM = (_c = mass.dpcM) != null ? _c : 0.25;
    const fflM = dpcM + ((_d = mass.fflAboveDpcM) != null ? _d : 0.15);
    const out = [];
    for (const b of mass.blocks) {
      const x0 = Math.min(b.x0, b.x1);
      const x1 = Math.max(b.x0, b.x1);
      const z0 = Math.min(b.z0, b.z1);
      const z1 = Math.max(b.z0, b.z1);
      let u0;
      let u1;
      let depth;
      if (side === "front") {
        u0 = x0;
        u1 = x1;
        depth = z0;
      } else if (side === "rear") {
        u0 = viewWidthM - x1;
        u1 = viewWidthM - x0;
        depth = viewDepth(mass) - z1;
      } else if (side === "left") {
        u0 = viewWidthM - z1;
        u1 = viewWidthM - z0;
        depth = x0;
      } else {
        u0 = z0;
        u1 = z1;
        depth = viewWidth(mass) - x1;
      }
      const eaves = eavesOf(b, storeyHeightM, fflM);
      out.push({
        id: b.id,
        u0,
        u1,
        eavesM: eaves,
        ridgeM: ridgeOf(b, eaves, pitchDeg),
        roof: (_e = b.roof) != null ? _e : "gable",
        depthM: depth,
        label: b.label
      });
    }
    return out.sort((a, b) => b.depthM - a.depthM);
  }
  function viewWidth(mass) {
    if (!mass.blocks.length) return 0;
    return Math.max(...mass.blocks.map((b) => Math.max(b.x0, b.x1))) - Math.min(...mass.blocks.map((b) => Math.min(b.x0, b.x1)));
  }
  function viewDepth(mass) {
    if (!mass.blocks.length) return 0;
    return Math.max(...mass.blocks.map((b) => Math.max(b.z0, b.z1))) - Math.min(...mass.blocks.map((b) => Math.min(b.z0, b.z1)));
  }
  function principal(seen) {
    let best;
    for (const p of seen) {
      if (!best) {
        best = p;
        continue;
      }
      if (p.ridgeM > best.ridgeM + 1e-6) best = p;
      else if (Math.abs(p.ridgeM - best.ridgeM) < 1e-6 && p.u1 - p.u0 > best.u1 - best.u0) {
        best = p;
      }
    }
    return best;
  }
  function wingsFor(seen, principalId) {
    return seen.filter((p) => p.id !== principalId).map((p) => ({
      u0: p.u0,
      u1: p.u1,
      eavesM: p.eavesM,
      ridgeM: p.ridgeM,
      roof: p.roof === "flat" ? "flat" : p.roof === "lean-to" ? "lean-to-left" : "gable",
      label: p.label
    }));
  }

  // packages/measure-core/src/elevationSet.ts
  var ELEVATION_SIDES = ["front", "rear", "left", "right"];
  var COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  var LONG = {
    N: "NORTH",
    NE: "NORTH-EAST",
    E: "EAST",
    SE: "SOUTH-EAST",
    S: "SOUTH",
    SW: "SOUTH-WEST",
    W: "WEST",
    NW: "NORTH-WEST"
  };
  function orientationFor(side, front) {
    const i = COMPASS.indexOf(front);
    if (i < 0) return "";
    const turn = side === "front" ? 0 : side === "rear" ? 4 : side === "left" ? 2 : 6;
    return LONG[COMPASS[(i + turn) % 8]];
  }
  var TITLES = {
    front: "FRONT ELEVATION",
    rear: "REAR ELEVATION",
    left: "LEFT SIDE ELEVATION",
    right: "RIGHT SIDE ELEVATION"
  };
  function faceOpenings(side, widthM, storeys, storeyHeightM, fflM, eavesM) {
    const out = [];
    const count = Math.max(1, Math.round(widthM / 3));
    const centres = Array.from(
      { length: count },
      (_, i) => widthM * (i + 0.5) / count
    );
    const doorAt = side === "front" || side === "rear" ? centres.reduce(
      (best, c, i) => Math.abs(c - widthM / 2) < Math.abs(centres[best] - widthM / 2) ? i : best,
      0
    ) : -1;
    const lintelMm = 0.07;
    const gutterSoffit = eavesM - 0.265;
    const headCeiling = gutterSoffit - 0.45 - lintelMm;
    for (let f = 0; f < storeys; f += 1) {
      const floor = f * storeyHeightM;
      centres.forEach((c, i) => {
        const isDoor = f === 0 && i === doorAt;
        const w = isDoor ? side === "rear" ? 2.4 : 0.95 : 1.3;
        if (c - w / 2 < 0.4 || c + w / 2 > widthM - 0.4) return;
        const sillM = isDoor ? floor + fflM : floor + fflM + 0.9;
        const headM = Math.min(floor + fflM + 2.1, headCeiling);
        if (headM - sillM < 0.6) return;
        out.push({
          u0: c - w / 2,
          u1: c + w / 2,
          sillM,
          headM,
          kind: isDoor ? side === "rear" ? "sliding" : "door" : "casement",
          hinge: i % 2 === 0 ? "left" : "right"
        });
      });
    }
    return out;
  }
  function clearestPier(openings, widthM) {
    const edges = [0, widthM];
    for (const o of openings) edges.push(o.u0, o.u1);
    const sorted = [...new Set(edges)].sort((a, b) => a - b);
    let best = widthM / 2;
    let widest = 0;
    for (let i = 0; i < sorted.length - 1; i += 1) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (openings.some((o) => a >= o.u0 - 1e-6 && b <= o.u1 + 1e-6)) continue;
      if (b - a > widest) {
        widest = b - a;
        best = (a + b) / 2;
      }
    }
    return best;
  }
  function wingFor(side, house, viewWidthM) {
    var _a, _b, _c, _d;
    const ext = house.extension;
    if (!ext || ext.depthM <= 0) return [];
    const eaves = (_a = ext.eavesM) != null ? _a : 2.7;
    const roof = (_b = ext.roof) != null ? _b : "flat";
    const width = Math.min((_c = ext.widthM) != null ? _c : house.widthM, house.widthM);
    const offset = Math.max(0, Math.min((_d = ext.offsetM) != null ? _d : 0, house.widthM - width));
    if (side === "front") return [];
    if (side === "rear") {
      const u02 = house.widthM - offset - width;
      const doorW = Math.min(3.6, Math.max(1.8, width - 1.6));
      const centre = u02 + width / 2;
      const head = Math.min(eaves - 0.35, 2.1 + 0.4);
      return [{
        u0: u02,
        u1: u02 + width,
        eavesM: eaves,
        ridgeM: roof === "gable" ? eaves + width / 6 : eaves,
        roof: roof === "gable" ? "gable" : "flat",
        openings: [
          {
            u0: centre - doorW / 2,
            u1: centre + doorW / 2,
            sillM: 0.4,
            headM: head,
            kind: "bifold",
            panels: Math.max(3, Math.round(doorW / 0.9))
          }
        ],
        label: "PROPOSED EXTENSION"
      }];
    }
    const depth = Math.min(ext.depthM, viewWidthM);
    const atRearEnd = side === "left";
    const u0 = atRearEnd ? viewWidthM - depth : 0;
    return [{
      u0,
      u1: u0 + depth,
      eavesM: eaves,
      ridgeM: roof === "lean-to" ? eaves + 0.45 : eaves,
      // Falling away from the house, whichever end the house is.
      roof: roof === "lean-to" ? atRearEnd ? "lean-to-left" : "lean-to-right" : "flat",
      label: "PROPOSED EXTENSION"
    }];
  }
  function elevationSpecs(house) {
    var _a, _b, _c, _d, _e, _f, _g;
    const mass = ((_a = house.blocks) == null ? void 0 : _a.length) ? {
      blocks: house.blocks,
      storeyHeightM: house.storeyHeightM,
      pitchDeg: house.pitchDeg,
      dpcM: house.dpcM,
      fflAboveDpcM: house.fflAboveDpcM
    } : void 0;
    if (mass) {
      house = { ...house, widthM: viewWidth(mass), depthM: viewDepth(mass) };
    }
    const storeyHeightM = (_b = house.storeyHeightM) != null ? _b : 2.5;
    const pitchDeg = (_c = house.pitchDeg) != null ? _c : 35;
    const roof = (_d = house.roof) != null ? _d : "gable";
    const dpcM = (_e = house.dpcM) != null ? _e : 0.25;
    const groundFflM = dpcM + ((_f = house.fflAboveDpcM) != null ? _f : 0.15);
    const eavesM = groundFflM + storeyHeightM * house.storeys;
    const ridgeAlongWidth = house.widthM >= house.depthM;
    const spanM = ridgeAlongWidth ? house.depthM : house.widthM;
    const ridgeM = roof === "flat" || roof === "mono" ? eavesM : eavesM + spanM / 2 * Math.tan(pitchDeg * Math.PI / 180);
    const front = (_g = house.frontFaces) != null ? _g : "S";
    const base = {
      dpcM,
      groundFflM,
      firstFflM: house.storeys > 1 ? groundFflM + storeyHeightM : void 0,
      eavesM,
      ridgeM,
      pitchDeg,
      roof,
      spanM,
      materials: house.materials
    };
    const make = (side) => {
      var _a2;
      const isEnd = side === "left" || side === "right";
      const widthM = isEnd ? house.depthM : house.widthM;
      const roofView = ridgeAlongWidth === !isEnd ? "eaves-side" : "gable-end";
      const traced = (_a2 = house.faceOpenings) == null ? void 0 : _a2[side];
      const openings = traced && traced.length ? traced : faceOpenings(
        side,
        widthM,
        house.storeys,
        storeyHeightM,
        groundFflM,
        eavesM
      );
      const atGround = openings.filter((o) => o.sillM < groundFflM + storeyHeightM);
      const pier = clearestPier(atGround, widthM);
      return {
        ...base,
        name: TITLES[side],
        orientation: orientationFor(side, front),
        widthM,
        roofView,
        openings,
        /*
         * Gutters run along the eaves sides, so that is where the
         * downpipes are. A gable end gets one at the corner it
         * shares with the eaves run, not a pair of its own.
         */
        /*
         * Set in from the corner rather than on it.
         *
         * At 300 mm the pipe sat on top of the corner's own wall
         * line; 500 leaves daylight between the two so each reads
         * as itself, and is where a bracket can actually be fixed
         * clear of the return.
         */
        rwpAt: roofView === "eaves-side" ? [0.5, widthM - 0.57] : [widthM - 0.57],
        // The stack goes on a side wall, on a pier rather than glass.
        svpAt: side === "left" ? pier : void 0,
        flueAt: side === "front" ? pier : void 0,
        canopy: side === "front",
        /*
         * From the footprint where there is one, and from the
         * extension special case where there is not. The two are
         * not combined: a brief that describes its building as
         * blocks should describe the extension as a block too, and
         * letting both run would draw it twice.
         */
        wings: mass ? (() => {
          const seen = project(mass, side, widthM);
          const main = principal(seen);
          return main ? wingsFor(seen, main.id) : [];
        })() : wingFor(side, house, widthM),
        // Every house this practice draws has a stack on the ridge.
        chimney: true
      };
    };
    return {
      front: make("front"),
      rear: make("rear"),
      left: make("left"),
      right: make("right")
    };
  }
  function elevationDxf(spec) {
    const { rows } = buildElevationView(spec);
    const layers = elevationLayerRows();
    const count = layers.filter((r) => r === "0\nLAYER").length;
    return [
      "0\nSECTION",
      "2\nHEADER",
      "9\n$INSUNITS",
      "70\n4",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nTABLES",
      "0\nTABLE",
      "2\nLAYER",
      `70
${count}`,
      ...layers,
      "0\nENDTAB",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nENTITIES",
      ...rows,
      "0\nENDSEC",
      "0\nEOF"
    ].join("\n") + "\n";
  }
  function buildElevationPack(house, info, opts = {}) {
    var _a;
    const style = (_a = opts.style) != null ? _a : "plain";
    const plain = style === "plain";
    const base = elevationSpecs(house);
    const specs = {};
    const provisional = info.provisional === true;
    for (const side of ELEVATION_SIDES)
      specs[side] = { ...base[side], plain, provisional };
    const dxfs = {};
    for (const side of ELEVATION_SIDES) dxfs[side] = elevationDxf(specs[side]);
    const viewExtent = commonExtent(ELEVATION_SIDES.map((s) => dxfs[s]));
    const sides = {};
    for (const side of ELEVATION_SIDES) {
      sides[side] = {
        spec: specs[side],
        dxf: dxfs[side],
        svg: dxfToSvg(dxfs[side], {
          // Square bound: the box limits the longest edge, so a
          // landscape one would squeeze a tall drawing.
          width: 1800,
          height: 1800,
          theme: "paper",
          viewExtent
        })
      };
    }
    const sheetDxf = buildElevationSheet(
      ELEVATION_SIDES.map((s) => specs[s]),
      info
    );
    const sheet = {
      dxf: sheetDxf,
      svg: dxfToSvg(sheetDxf, { width: 3600, height: 3600, theme: "paper" })
    };
    const report = checkElevations(
      ELEVATION_SIDES.map((s) => ({ name: s, dxf: dxfs[s] })),
      { name: "sheet", dxf: sheetDxf },
      { style }
    );
    return { sides, sheet, report, style };
  }
  function garageFrontElevation(brief = {}) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m;
    const W = (_a = brief.widthM) != null ? _a : 9.6;
    const bays = Math.max(1, (_b = brief.doors) != null ? _b : 3);
    const doorH = (_c = brief.doorHeightM) != null ? _c : 2.25;
    const pier = (_d = brief.pierM) != null ? _d : 0.45;
    const depth = (_e = brief.depthM) != null ? _e : 6;
    const pitch = (_f = brief.pitchDeg) != null ? _f : 30;
    const roof = (_g = brief.roof) != null ? _g : "hipped";
    const eaves = doorH + ((_h = brief.overDoorM) != null ? _h : 0.3);
    const ridge = eaves + depth / 2 * Math.tan(pitch * Math.PI / 180);
    const doorW = (W - pier * (bays + 1)) / bays;
    const openings = [];
    for (let i = 0; i < bays; i += 1) {
      const u0 = pier + i * (doorW + pier);
      openings.push({
        u0,
        u1: u0 + doorW,
        sillM: 0,
        headM: doorH,
        kind: "garage",
        arched: (_i = brief.arched) != null ? _i : true,
        boardM: (_j = brief.boardM) != null ? _j : 0.3
      });
    }
    return {
      name: (_k = brief.name) != null ? _k : "FRONT ELEVATION",
      orientation: brief.orientation,
      widthM: W,
      spanM: depth,
      // A garage door runs to the slab, so there is no plinth to
      // draw above it and no damp course crossing the openings.
      dpcM: 0,
      groundFflM: 0.05,
      eavesM: eaves,
      ridgeM: ridge,
      pitchDeg: pitch,
      roof,
      roofView: "eaves-side",
      openings,
      detailLevel: (_l = brief.detailLevel) != null ? _l : "plain",
      chimney: false,
      /*
       * The callouts name what is actually there.
       *
       * The defaults are a house's — "white uPVC double-glazed
       * casement windows" — and on the detailed garage that
       * leader pointed at a boarded timber door and said so.
       */
      materials: {
        walls: "Facing brickwork",
        roof: "Plain clay tiles to match",
        windows: ((_m = brief.arched) != null ? _m : true) ? "Timber boarded garage doors, segmental heads" : "Sectional garage doors"
      }
    };
  }

  // packages/measure-core/src/floorPlanModel.ts
  var WALL_THICKNESS = {
    /** Cavity wall: 100 brick, 100 cavity, 100 block, plus finish. */
    external: 300,
    /** Solid masonry, as on most pre-war houses here. */
    externalSolid: 270,
    /** Studwork or blockwork partition. */
    internal: 100,
    /** A partition carrying something. */
    internalLoadBearing: 150
  };
  function treadsFor(lengthM, goingM = 0.25) {
    return Math.max(9, Math.min(16, Math.round(lengthM / goingM)));
  }
  function outlineWalls(widthM, depthM, thicknessM, status = "existing") {
    const w = widthM;
    const d = depthM;
    const mk = (a, b) => ({
      a,
      b,
      thicknessM,
      external: true,
      status
    });
    return [
      mk({ x: 0, z: d }, { x: w, z: d }),
      // south, front
      mk({ x: w, z: d }, { x: w, z: 0 }),
      // east
      mk({ x: w, z: 0 }, { x: 0, z: 0 }),
      // north, rear
      mk({ x: 0, z: 0 }, { x: 0, z: d })
      // west
    ];
  }
  function roomArea(r) {
    return Math.max(0, (r.x1 - r.x0) * (r.z1 - r.z0));
  }
  function housePlans(house) {
    var _a;
    const ext = (house.solidWalls ? WALL_THICKNESS.externalSolid : WALL_THICKNESS.external) / 1e3;
    const int = WALL_THICKNESS.internal / 1e3;
    const W = house.widthM;
    const D = house.depthM;
    const out = [];
    const ix0 = ext;
    const iz0 = ext;
    const ix1 = W - ext;
    const iz1 = D - ext;
    const hallW = Math.min(1.9, Math.max(1.1, W * 0.22));
    const hallX1 = ix0 + hallW;
    const splitZ = iz0 + (iz1 - iz0) * ((_a = house.stairAt) != null ? _a : 0.52);
    for (let floor = 0; floor < house.storeys; floor += 1) {
      const name = floor === 0 ? "GROUND FLOOR PLAN" : floor === 1 ? "FIRST FLOOR PLAN" : `FLOOR ${floor + 1} PLAN`;
      const walls = outlineWalls(W, D, ext);
      const openings = [];
      const rooms = [];
      const stairs = [];
      walls.push({
        a: { x: hallX1, z: iz0 },
        b: { x: hallX1, z: iz1 },
        thicknessM: int,
        external: false,
        status: "existing"
      });
      walls.push({
        a: { x: hallX1, z: splitZ },
        b: { x: ix1, z: splitZ },
        thicknessM: int,
        external: false,
        status: "existing"
      });
      if (floor === 0) {
        rooms.push(
          { name: "HALL", x0: ix0, z0: iz0, x1: hallX1, z1: iz1, status: "existing" },
          {
            name: "LIVING ROOM",
            x0: hallX1 + int,
            z0: splitZ + int,
            x1: ix1,
            z1: iz1,
            status: "existing"
          },
          {
            name: "KITCHEN / DINING",
            x0: hallX1 + int,
            z0: iz0,
            x1: ix1,
            z1: splitZ,
            status: "existing",
            fittings: true
          }
        );
        openings.push(
          {
            wall: 0,
            atM: hallW / 2,
            widthM: 0.9,
            kind: "door",
            hand: "right",
            swingInto: "right",
            status: "existing"
          },
          {
            wall: 2,
            atM: W - (hallX1 + (ix1 - hallX1) / 2) - 0.6,
            widthM: 1.2,
            kind: "sliding",
            status: "existing"
          }
        );
        if (house.storeys > 1) {
          const flight = Math.min(3.6, iz1 - splitZ);
          stairs.push({
            x0: ix0 + 0.05,
            z0: splitZ - 0.4,
            widthM: hallW - 0.1,
            lengthM: flight,
            direction: "up-south",
            label: "UP",
            treads: treadsFor(flight),
            status: "existing"
          });
        }
      } else {
        rooms.push(
          { name: "LANDING", x0: ix0, z0: iz0, x1: hallX1, z1: iz1, status: "existing" },
          {
            name: "BEDROOM 1",
            x0: hallX1 + int,
            z0: splitZ + int,
            x1: ix1,
            z1: iz1,
            status: "existing"
          },
          {
            name: "BEDROOM 2",
            x0: hallX1 + int,
            z0: iz0,
            x1: ix1,
            z1: splitZ,
            status: "existing"
          }
        );
        const bathD = Math.min(2.1, (splitZ - iz0) * 0.55);
        rooms[2] = { ...rooms[2], z0: iz0 + bathD + int };
        rooms.push({
          name: "BATHROOM",
          x0: hallX1 + int,
          z0: iz0,
          x1: ix1,
          z1: iz0 + bathD,
          status: "existing",
          fittings: true
        });
        walls.push({
          a: { x: hallX1, z: iz0 + bathD },
          b: { x: ix1, z: iz0 + bathD },
          thicknessM: int,
          external: false,
          status: "existing"
        });
        const flight = Math.min(3.6, iz1 - splitZ);
        stairs.push({
          x0: ix0 + 0.05,
          z0: splitZ - 0.4,
          widthM: hallW - 0.1,
          lengthM: flight,
          // The same flight, seen from the top: it goes down.
          direction: "up-south",
          label: "DN",
          treads: treadsFor(flight),
          status: "existing"
        });
      }
      const front = rooms.find((r) => r.z1 >= iz1 - 0.01 && r.name !== "HALL" && r.name !== "LANDING");
      const back = rooms.find((r) => r.z0 <= iz0 + 0.01 && r.name !== "HALL" && r.name !== "LANDING");
      if (front) {
        openings.push({
          wall: 0,
          atM: (front.x0 + front.x1) / 2 - 0.7,
          widthM: 1.4,
          kind: "window",
          status: "existing"
        });
      }
      if (back) {
        openings.push({
          wall: 2,
          atM: W - (back.x0 + back.x1) / 2 - 0.6,
          widthM: 1.2,
          kind: "window",
          status: "existing"
        });
      }
      openings.push({
        wall: 3,
        atM: (iz1 - iz0) * 0.45,
        widthM: 0.9,
        kind: "window",
        status: "existing"
      });
      rooms.filter((r) => r.name !== "HALL" && r.name !== "LANDING").forEach((r, i) => {
        openings.push({
          wall: 4,
          // the hall partition
          atM: (r.z0 + r.z1) / 2 - iz0 - 0.4,
          widthM: 0.8,
          kind: "door",
          hand: i % 2 === 0 ? "left" : "right",
          swingInto: "right",
          status: "existing"
        });
      });
      out.push({ name, widthM: W, depthM: D, walls, openings, rooms, stairs });
    }
    return out;
  }
  function proposedExtension(existing, ext) {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const extW = (_a = ext.widthM) != null ? _a : existing.widthM;
    const offset = (_b = ext.offsetM) != null ? _b : 0;
    const t = (_d = (_c = existing.walls.find((w) => w.external)) == null ? void 0 : _c.thicknessM) != null ? _d : 0.3;
    const openW = (_e = ext.openingWidthM) != null ? _e : Math.min(3, extW - 0.6);
    const walls = existing.walls.map((w) => ({ ...w }));
    const openings = existing.openings.map((o) => ({ ...o }));
    const rooms = existing.rooms.map((r) => ({ ...r }));
    const notes = [...(_f = existing.notes) != null ? _f : []];
    const rearIndex = walls.findIndex((w) => w.external && w.a.z === 0 && w.b.z === 0);
    if (rearIndex >= 0) {
      const centre = offset + extW / 2;
      openings.push({
        wall: rearIndex,
        // Rear wall runs east→west, so distance is measured back.
        atM: existing.widthM - centre - openW / 2,
        widthM: openW,
        kind: "opening",
        status: "proposed"
      });
      notes.push({
        at: { x: centre, z: 0.1 },
        text: `New structural opening ${(openW * 1e3).toFixed(0)} wide \u2014 steel over, padstones each end`,
        status: "proposed"
      });
    }
    const z0 = -ext.depthM;
    const mk = (a, b) => ({
      a,
      b,
      thicknessM: t,
      external: true,
      status: "proposed"
    });
    walls.push(
      mk({ x: offset, z: 0 }, { x: offset, z: z0 }),
      mk({ x: offset, z: z0 }, { x: offset + extW, z: z0 }),
      mk({ x: offset + extW, z: z0 }, { x: offset + extW, z: 0 })
    );
    openings.push({
      wall: walls.length - 2,
      atM: extW / 2 - 1.2,
      widthM: 2.4,
      kind: "bifold",
      status: "proposed"
    });
    rooms.push({
      name: (_g = ext.name) != null ? _g : "DINING",
      x0: offset + t,
      z0: z0 + t,
      x1: offset + extW - t,
      z1: 0,
      status: "proposed"
    });
    const count = (_h = ext.rooflights) != null ? _h : 2;
    const rooflights = [];
    if (count > 0) {
      const inset = 0.6;
      const span = extW - inset * 2;
      const each = span / (count + (count - 1) * 0.35);
      for (let i = 0; i < count; i += 1) {
        const x = offset + inset + i * each * 1.35;
        rooflights.push({
          x0: x,
          z0: z0 + 0.5,
          x1: x + each,
          z1: z0 + Math.min(1.2, ext.depthM * 0.35) + 0.5
        });
      }
      notes.push({
        // On the edge of the first rooflight, not in mid-air.
        at: { x: rooflights[0].x1, z: (rooflights[0].z0 + rooflights[0].z1) / 2 },
        text: `${count} no. rooflights over`,
        status: "proposed"
      });
    }
    notes.push({
      at: { x: offset + extW, z: z0 + 0.25 },
      text: "New RWP to soakaway, min. 5 m from building",
      status: "proposed"
    });
    return {
      ...existing,
      name: "PROPOSED GROUND FLOOR PLAN",
      depthM: existing.depthM + ext.depthM,
      walls,
      openings,
      rooms,
      rooflights,
      notes
    };
  }

  // packages/measure-core/src/blockPlan.ts
  var pair3 = (code, value) => code + "\n" + value;
  function line3(layer, a, b) {
    return [
      pair3(0, "LINE"),
      pair3(8, layer),
      pair3(10, (a[0] * 1e3).toFixed(1)),
      pair3(20, (-a[1] * 1e3).toFixed(1)),
      pair3(30, "0.0"),
      pair3(11, (b[0] * 1e3).toFixed(1)),
      pair3(21, (-b[1] * 1e3).toFixed(1)),
      pair3(31, "0.0")
    ].join("\n");
  }
  function text2(layer, at, h, value) {
    const out = [];
    for (const stroke of strokeText(value, at[0] * 1e3, -at[1] * 1e3, h)) {
      for (let i = 0; i < stroke.points.length - 1; i += 1) {
        const [x1, y1] = stroke.points[i];
        const [x2, y2] = stroke.points[i + 1];
        out.push(
          [
            pair3(0, "LINE"),
            pair3(8, layer),
            pair3(10, x1.toFixed(1)),
            pair3(20, y1.toFixed(1)),
            pair3(30, "0.0"),
            pair3(11, x2.toFixed(1)),
            pair3(21, y2.toFixed(1)),
            pair3(31, "0.0")
          ].join("\n")
        );
      }
    }
    return out;
  }
  function dashed2(layer, a, b) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const step = 1.2;
    const out = [];
    for (let d = 0; d < len; d += step) {
      const t0 = d / len;
      const t1 = Math.min(d + step * 0.6, len) / len;
      out.push(
        line3(
          layer,
          [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0],
          [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]
        )
      );
    }
    return out;
  }
  function buildBlockPlan(spec) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i;
    const rows = [];
    const blocks = spec.blocks;
    if (!blocks.length) {
      return { rows, widthM: 0, depthM: 0, boundaryKnown: false };
    }
    const bw = Math.max(...blocks.map((b2) => b2.x1));
    const bd = Math.max(...blocks.map((b2) => b2.z1));
    const b = (_a = spec.boundary) != null ? _a : {};
    const known = b.frontM != null || b.rearM != null || b.leftM != null || b.rightM != null;
    const front = (_b = b.frontM) != null ? _b : 0;
    const rear = (_c = b.rearM) != null ? _c : 0;
    const left = (_d = b.leftM) != null ? _d : 0;
    const right = (_e = b.rightM) != null ? _e : 0;
    const x0 = -left;
    const x1 = bw + right;
    const z0 = -front;
    const z1 = bd + rear;
    if (known) {
      const c = [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1]
      ];
      for (let i = 0; i < 4; i += 1) {
        rows.push(...dashed2("A-SITE-BDY", c[i], c[(i + 1) % 4]));
      }
    }
    const proposed = new Set((_f = spec.proposedIds) != null ? _f : []);
    for (const blk of blocks) {
      const c = [
        [blk.x0, blk.z0],
        [blk.x1, blk.z0],
        [blk.x1, blk.z1],
        [blk.x0, blk.z1]
      ];
      const layer = proposed.has(blk.id) ? "A-SITE-NEW" : "A-SITE-BLDG";
      for (let i = 0; i < 4; i += 1) {
        rows.push(line3(layer, c[i], c[(i + 1) % 4]));
      }
      if (proposed.has(blk.id)) {
        const step = 0.8;
        const w = blk.x1 - blk.x0;
        const d = blk.z1 - blk.z0;
        for (let o = -d; o < w; o += step) {
          const ax = Math.max(blk.x0, blk.x0 + o);
          const az = blk.z0 + Math.max(0, -o);
          const bx = Math.min(blk.x1, blk.x0 + o + d);
          const bz = blk.z0 + Math.min(d, w - o);
          if (bx > ax) rows.push(line3("A-SITE-NEW", [ax, az], [bx, bz]));
        }
      }
    }
    const H = 0.9;
    const note = (at, value) => rows.push(...text2("A-SITE-DIMS", at, H * 1e3, value));
    const mm2 = (m) => `${(m * 1e3).toFixed(0)}`;
    if (b.leftM != null) note([x0 + left / 2 - 0.9, bd / 2], mm2(b.leftM));
    if (b.rightM != null) note([bw + right / 2 - 0.9, bd / 2], mm2(b.rightM));
    if (b.frontM != null) note([bw / 2 - 0.9, z0 + front / 2], mm2(b.frontM));
    if (b.rearM != null) note([bw / 2 - 0.9, bd + rear / 2], mm2(b.rearM));
    const nx = x1 + 2.5;
    const nz = z0 + 1.5;
    const r = -((_g = spec.northDeg) != null ? _g : 0) * Math.PI / 180;
    const tip = [nx + Math.sin(r) * 1.6, nz - Math.cos(r) * 1.6];
    rows.push(
      line3("A-SITE-ANNO", [nx, nz], tip),
      line3("A-SITE-ANNO", tip, [nx + Math.sin(r + 2.6) * 0.5 + (tip[0] - nx) * 0.7, nz - Math.cos(r + 2.6) * 0.5 + (tip[1] - nz) * 0.7]),
      line3("A-SITE-ANNO", tip, [nx + Math.sin(r - 2.6) * 0.5 + (tip[0] - nx) * 0.7, nz - Math.cos(r - 2.6) * 0.5 + (tip[1] - nz) * 0.7])
    );
    rows.push(...text2("A-SITE-ANNO", [nx - 0.3, nz + 0.9], H * 1e3, "N"));
    const title = (_h = spec.name) != null ? _h : "BLOCK PLAN";
    rows.push(...text2("A-SITE-ANNO", [x0, z1 + 2.2], 1600, title));
    rows.push(
      ...text2("A-SITE-ANNO", [x0, z1 + 3.6], H * 1e3, (_i = spec.scaleNote) != null ? _i : "1:500 @ A3")
    );
    if (!known) {
      const msg = "SITE BOUNDARY NOT SURVEYED - NOT FOR SUBMISSION";
      rows.push(...text2("A-SITE-ANNO", [x0, z1 + 5], H * 1e3, msg));
    }
    const barZ = z1 + 6.4;
    rows.push(line3("A-SITE-DIMS", [x0, barZ], [x0 + 10, barZ]));
    for (let i = 0; i <= 5; i += 1) {
      rows.push(line3("A-SITE-DIMS", [x0 + i * 2, barZ - 0.4], [x0 + i * 2, barZ + 0.4]));
    }
    const label = "10m";
    rows.push(
      ...text2(
        "A-SITE-DIMS",
        [x0 + 5 - strokeTextWidth(label, H * 1e3) / 2e3, barZ + 1.4],
        H * 1e3,
        label
      )
    );
    return {
      rows,
      widthM: x1 - x0,
      depthM: z1 - z0,
      boundaryKnown: known
    };
  }
  function blockPlanLayerRows() {
    const layers = [
      ["A-SITE-BDY", 2, 0.5],
      ["A-SITE-BLDG", 7, 0.35],
      ["A-SITE-NEW", 1, 0.35],
      ["A-SITE-DIMS", 3, 0.13],
      ["A-SITE-ANNO", 7, 0.13]
    ];
    return layers.flatMap(([name, colour, lw]) => [
      "0\nLAYER",
      "2\n" + name,
      "70\n0",
      "62\n" + colour,
      "370\n" + Math.round(lw * 100),
      "6\nCONTINUOUS"
    ]);
  }
  function blockPlanDxf(spec) {
    const { rows } = buildBlockPlan(spec);
    const layers = blockPlanLayerRows();
    const count = layers.filter((r) => r === "0\nLAYER").length;
    return [
      "0\nSECTION",
      "2\nHEADER",
      "9\n$INSUNITS",
      "70\n4",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nTABLES",
      "0\nTABLE",
      "2\nLAYER",
      "70\n" + count,
      ...layers,
      "0\nENDTAB",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nENTITIES",
      ...rows,
      "0\nENDSEC",
      "0\nEOF"
    ].join("\n") + "\n";
  }

  // packages/measure-core/src/floorPlanSheet.ts
  var PLAN_LAYERS = [
    { name: "A-WALL-EXTR", colour: 7, lineweightMm: 0.5 },
    { name: "A-WALL-INTR", colour: 7, lineweightMm: 0.5 },
    { name: "A-WALL-DEMO", colour: 8, lineweightMm: 0.25 },
    { name: "A-WALL-NEW", colour: 1, lineweightMm: 0.5 },
    { name: "A-DOOR", colour: 7, lineweightMm: 0.25 },
    { name: "A-GLAZ", colour: 7, lineweightMm: 0.25 },
    { name: "A-FLOR-STRS", colour: 7, lineweightMm: 0.25 },
    { name: "A-FLOR-FIXT", colour: 8, lineweightMm: 0.13 },
    { name: "A-ANNO-DIMS", colour: 3, lineweightMm: 0.13 },
    { name: "A-ANNO-TEXT", colour: 1, lineweightMm: 0.13 },
    { name: "A-ANNO-HATC", colour: 8, lineweightMm: 0.13 }
  ];
  function planLayerRows() {
    const out = [];
    for (const l of PLAN_LAYERS) {
      out.push(
        pair4(0, "LAYER"),
        pair4(2, l.name),
        pair4(70, 0),
        pair4(62, l.colour),
        pair4(6, "CONTINUOUS"),
        pair4(370, Math.round(l.lineweightMm * 100))
      );
    }
    return out;
  }
  var pair4 = (code, value) => code + "\n" + value;
  var MIN_TEXT2 = 150;
  var CHAR_W2 = MIN_TEXT2 / 1e3 * 0.59;
  function line4(layer, a, b) {
    return [
      pair4(0, "LINE"),
      pair4(8, layer),
      pair4(10, (a.x * 1e3).toFixed(1)),
      pair4(20, (-a.z * 1e3).toFixed(1)),
      pair4(30, "0.0"),
      pair4(11, (b.x * 1e3).toFixed(1)),
      pair4(21, (-b.z * 1e3).toFixed(1)),
      pair4(31, "0.0")
    ].join("\n");
  }
  function text3(layer, at, heightMm, value) {
    return [
      pair4(0, "TEXT"),
      pair4(8, layer),
      pair4(10, (at.x * 1e3).toFixed(1)),
      pair4(20, (-at.z * 1e3).toFixed(1)),
      pair4(30, "0.0"),
      pair4(40, heightMm.toFixed(1)),
      pair4(1, value.replace(/\n/g, " "))
    ].join("\n");
  }
  function dashed3(layer, a, b, dashM = 0.15) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return [];
    const steps = Math.max(1, Math.floor(len / (dashM * 2)));
    const out = [];
    for (let i = 0; i < steps; i += 1) {
      const t0 = i * 2 * dashM / len;
      const t1 = Math.min((i * 2 + 1) * dashM / len, 1);
      out.push(
        line4(
          layer,
          { x: a.x + dx * t0, z: a.z + dz * t0 },
          { x: a.x + dx * t1, z: a.z + dz * t1 }
        )
      );
    }
    return out;
  }
  function arc(layer, c, r, from, to) {
    const out = [];
    const steps = Math.max(6, Math.round(Math.abs(to - from) / Math.PI * 24));
    for (let i = 0; i < steps; i += 1) {
      const t0 = from + (to - from) * i / steps;
      const t1 = from + (to - from) * (i + 1) / steps;
      out.push(
        line4(
          layer,
          { x: c.x + Math.cos(t0) * r, z: c.z + Math.sin(t0) * r },
          { x: c.x + Math.cos(t1) * r, z: c.z + Math.sin(t1) * r }
        )
      );
    }
    return out;
  }
  function wallGeom(w) {
    const dx = w.b.x - w.a.x;
    const dz = w.b.z - w.a.z;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    return { ux, uz, nx: -uz, nz: ux, lengthM: len };
  }
  var along = (w, g, d, off) => ({
    x: w.a.x + g.ux * d + g.nx * off,
    z: w.a.z + g.uz * d + g.nz * off
  });
  function layerFor(w) {
    if (w.status === "demolished") return "A-WALL-DEMO";
    if (w.status === "proposed") return "A-WALL-NEW";
    return w.external ? "A-WALL-EXTR" : "A-WALL-INTR";
  }
  function solidRuns(w, index, openings, len) {
    let runs = [[0, len]];
    for (const o of openings) {
      if (o.wall !== index || o.status === "demolished") continue;
      const next = [];
      for (const [a, b] of runs) {
        if (o.atM + o.widthM <= a || o.atM >= b) {
          next.push([a, b]);
          continue;
        }
        if (o.atM > a) next.push([a, o.atM]);
        if (o.atM + o.widthM < b) next.push([o.atM + o.widthM, b]);
      }
      runs = next;
    }
    return runs;
  }
  function wallHatch(w, g, from, to, layer) {
    const out = [];
    const step = 0.18;
    for (let d = from + step; d < to; d += step) {
      out.push(
        line4(
          layer,
          along(w, g, d, -w.thicknessM / 2),
          along(w, g, Math.min(d + w.thicknessM, to), w.thicknessM / 2)
        )
      );
    }
    return out;
  }
  function drawWall(w, index, openings, hatched = true) {
    const g = wallGeom(w);
    const half = w.thicknessM / 2;
    const layer = layerFor(w);
    const out = [];
    const runs = solidRuns(w, index, openings, g.lengthM);
    for (const [a, b] of runs) {
      const corners = [
        along(w, g, a, -half),
        along(w, g, b, -half),
        along(w, g, b, half),
        along(w, g, a, half)
      ];
      if (w.status === "demolished") {
        for (let i = 0; i < 4; i += 1) {
          out.push(...dashed3(layer, corners[i], corners[(i + 1) % 4]));
        }
        continue;
      }
      for (let i = 0; i < 4; i += 1) {
        out.push(line4(layer, corners[i], corners[(i + 1) % 4]));
      }
      out.push(
        ...hatched ? wallHatch(w, g, a, b, w.status === "proposed" ? "A-WALL-NEW" : "A-ANNO-HATC") : []
      );
    }
    return out;
  }
  function drawOpening(o, w) {
    const g = wallGeom(w);
    const half = w.thicknessM / 2;
    const out = [];
    const near = o.atM;
    const far = o.atM + o.widthM;
    if (o.status === "demolished") {
      out.push(
        ...dashed3("A-WALL-DEMO", along(w, g, near, -half), along(w, g, far, -half)),
        ...dashed3("A-WALL-DEMO", along(w, g, near, half), along(w, g, far, half))
      );
      return out;
    }
    out.push(
      line4("A-DOOR", along(w, g, near, -half), along(w, g, near, half)),
      line4("A-DOOR", along(w, g, far, -half), along(w, g, far, half))
    );
    if (o.kind === "window") {
      out.push(
        line4("A-GLAZ", along(w, g, near, -half), along(w, g, far, -half)),
        line4("A-GLAZ", along(w, g, near, half), along(w, g, far, half)),
        line4("A-GLAZ", along(w, g, near, 0), along(w, g, far, 0))
      );
      return out;
    }
    if (o.kind === "opening") {
      out.push(...dashed3("A-DOOR", along(w, g, near, 0), along(w, g, far, 0), 0.2));
      return out;
    }
    if (o.kind === "sliding" || o.kind === "bifold") {
      const panels = o.kind === "bifold" ? 4 : 2;
      for (let i = 0; i <= panels; i += 1) {
        const d = near + o.widthM * i / panels;
        out.push(line4("A-GLAZ", along(w, g, d, -0.04), along(w, g, d, 0.04)));
      }
      out.push(line4("A-GLAZ", along(w, g, near, 0), along(w, g, far, 0)));
      return out;
    }
    const side = o.swingInto === "left" ? 1 : -1;
    const hinge = o.hand === "left" ? near : far;
    const leafDir = o.hand === "left" ? 1 : -1;
    const hingePt = along(w, g, hinge, 0);
    const openPt = {
      x: hingePt.x + g.nx * side * o.widthM,
      z: hingePt.z + g.nz * side * o.widthM
    };
    out.push(line4("A-DOOR", hingePt, openPt));
    const a0 = Math.atan2(g.nz * side, g.nx * side);
    const a1 = Math.atan2(g.uz * leafDir, g.ux * leafDir);
    let sweep = a1 - a0;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    while (sweep < -Math.PI) sweep += Math.PI * 2;
    out.push(...arc("A-ANNO-HATC", hingePt, o.widthM, a0, a0 + sweep));
    return out;
  }
  function drawStairs(s, tScale = 1) {
    var _a;
    const out = [];
    const vertical = s.direction === "up-north" || s.direction === "up-south";
    const w = vertical ? s.widthM : s.lengthM;
    const d = vertical ? s.lengthM : s.widthM;
    const x1 = s.x0 + w;
    const z1 = s.z0 + d;
    out.push(
      line4("A-FLOR-STRS", { x: s.x0, z: s.z0 }, { x: x1, z: s.z0 }),
      line4("A-FLOR-STRS", { x: s.x0, z: z1 }, { x: x1, z: z1 }),
      line4("A-FLOR-STRS", { x: s.x0, z: s.z0 }, { x: s.x0, z: z1 }),
      line4("A-FLOR-STRS", { x: x1, z: s.z0 }, { x: x1, z: z1 })
    );
    for (let i = 1; i < s.treads; i += 1) {
      const t = i / s.treads;
      if (vertical) {
        const z = s.z0 + d * t;
        out.push(line4("A-FLOR-STRS", { x: s.x0, z }, { x: x1, z }));
      } else {
        const x = s.x0 + w * t;
        out.push(line4("A-FLOR-STRS", { x, z: s.z0 }, { x, z: z1 }));
      }
    }
    const cx = (s.x0 + x1) / 2;
    const cz = (s.z0 + z1) / 2;
    const up = s.direction === "up-north" ? -1 : 1;
    const label = (_a = s.label) != null ? _a : "UP";
    if (vertical) {
      const tail = { x: cx, z: cz - up * d * 0.34 };
      const head = { x: cx, z: cz + up * d * 0.34 };
      out.push(
        line4("A-ANNO-HATC", tail, head),
        line4("A-ANNO-HATC", head, { x: head.x - 0.11, z: head.z - up * 0.2 }),
        line4("A-ANNO-HATC", head, { x: head.x + 0.11, z: head.z - up * 0.2 }),
        text3(
          "A-ANNO-TEXT",
          { x: cx - CHAR_W2, z: tail.z - up * 0.26 },
          MIN_TEXT2,
          label
        )
      );
    } else {
      const dir = s.direction === "up-east" ? 1 : -1;
      const tail = { x: cx - dir * w * 0.34, z: cz };
      const head = { x: cx + dir * w * 0.34, z: cz };
      out.push(
        line4("A-ANNO-HATC", tail, head),
        line4("A-ANNO-HATC", head, { x: head.x - dir * 0.2, z: head.z - 0.11 }),
        line4("A-ANNO-HATC", head, { x: head.x - dir * 0.2, z: head.z + 0.11 }),
        text3("A-ANNO-TEXT", { x: tail.x - dir * 0.34, z: cz - 0.1 }, MIN_TEXT2 * tScale, label)
      );
    }
    return out;
  }
  function box(layer, x0, z0, x1, z1) {
    return [
      line4(layer, { x: x0, z: z0 }, { x: x1, z: z0 }),
      line4(layer, { x: x1, z: z0 }, { x: x1, z: z1 }),
      line4(layer, { x: x1, z: z1 }, { x: x0, z: z1 }),
      line4(layer, { x: x0, z: z1 }, { x: x0, z: z0 })
    ];
  }
  function circle(layer, c, r) {
    return arc(layer, c, r, 0, Math.PI * 2);
  }
  function drawFittings(name, x0, z0, x1, z1) {
    const L = "A-FLOR-FIXT";
    const out = [];
    const n = name.toUpperCase();
    if (/BATH/.test(n)) {
      out.push(...box(L, x0 + 0.05, z1 - 0.75, x0 + 1.75, z1 - 0.05));
      out.push(...box(L, x0 + 0.13, z1 - 0.67, x0 + 1.67, z1 - 0.13));
      out.push(...box(L, x1 - 0.5, z0 + 0.1, x1 - 0.05, z0 + 0.3));
      out.push(...circle(L, { x: x1 - 0.27, z: z0 + 0.52 }, 0.19));
      out.push(...box(L, x1 - 1.2, z0 + 0.05, x1 - 0.65, z0 + 0.45));
      out.push(...circle(L, { x: x1 - 0.92, z: z0 + 0.25 }, 0.16));
    } else if (/KITCHEN|UTILITY/.test(n)) {
      out.push(...box(L, x0 + 0.05, z0 + 0.05, x1 - 0.05, z0 + 0.65));
      out.push(...box(L, x0 + 0.9, z0 + 0.12, x0 + 1.8, z0 + 0.58));
      out.push(...circle(L, { x: x0 + 1.35, z: z0 + 0.35 }, 0.06));
      for (const [dx, dz] of [
        [2.3, 0.22],
        [2.6, 0.22],
        [2.3, 0.48],
        [2.6, 0.48]
      ]) {
        if (x0 + dx < x1 - 0.1) out.push(...circle(L, { x: x0 + dx, z: z0 + dz }, 0.08));
      }
    } else if (/WC|CLOAK/.test(n)) {
      out.push(...box(L, x0 + 0.1, z0 + 0.1, x0 + 0.55, z0 + 0.3));
      out.push(...circle(L, { x: x0 + 0.32, z: z0 + 0.52 }, 0.19));
    }
    return out;
  }
  function buildFloorPlanView(plan, opts = {}) {
    var _a, _b, _c, _d, _e, _f;
    const tScale = (_a = opts.textScale) != null ? _a : 1;
    const detail = (_b = opts.detailLevel) != null ? _b : "plain";
    const T = (h) => h * tScale;
    const charW = CHAR_W2 * tScale;
    const out = [];
    for (let i = 0; i < plan.walls.length; i += 1) {
      out.push(
        ...drawWall(plan.walls[i], i, plan.openings, detail === "detailed")
      );
    }
    for (const o of plan.openings) {
      const w = plan.walls[o.wall];
      if (w) out.push(...drawOpening(o, w));
    }
    for (const s of plan.stairs) out.push(...drawStairs(s, tScale));
    for (const r of plan.rooms) {
      if (r.status === "demolished") continue;
      const cx = (r.x0 + r.x1) / 2;
      let cz = (r.z0 + r.z1) / 2;
      const fouled = plan.stairs.find(
        (st) => {
          const vert = st.direction === "up-north" || st.direction === "up-south";
          const sw = vert ? st.widthM : st.lengthM;
          const sd = vert ? st.lengthM : st.widthM;
          return cx > st.x0 - 0.2 && cx < st.x0 + sw + 0.2 && cz > st.z0 - 0.6 && cz < st.z0 + sd + 0.6;
        }
      );
      if (fouled) {
        const vert = fouled.direction === "up-north" || fouled.direction === "up-south";
        const sd = vert ? fouled.lengthM : fouled.widthM;
        const above = fouled.z0 - r.z0;
        const below = r.z1 - (fouled.z0 + sd);
        cz = above > below ? r.z0 + Math.min(above / 2, 0.5) : r.z1 - Math.min(below / 2, 0.5);
      }
      const area = roomArea(r);
      out.push(
        text3("A-ANNO-TEXT", { x: cx - r.name.length * charW / 2, z: cz }, T(MIN_TEXT2 + 20), r.name),
        text3(
          "A-ANNO-TEXT",
          { x: cx - 2.5 * charW, z: cz + 0.38 * tScale },
          T(MIN_TEXT2),
          `${area.toFixed(1)} m2`
        ),
        ...detail === "plain" ? [] : [
          text3(
            "A-ANNO-DIMS",
            { x: cx - 5 * charW, z: cz + 0.72 * tScale },
            T(MIN_TEXT2),
            `${((r.x1 - r.x0) * 1e3).toFixed(0)} x ${((r.z1 - r.z0) * 1e3).toFixed(0)}`
          )
        ]
      );
      if (r.fittings) out.push(...drawFittings(r.name, r.x0, r.z0, r.x1, r.z1));
    }
    for (const r of (_c = plan.rooflights) != null ? _c : []) {
      const c = [
        { x: r.x0, z: r.z0 },
        { x: r.x1, z: r.z0 },
        { x: r.x1, z: r.z1 },
        { x: r.x0, z: r.z1 }
      ];
      for (let i = 0; i < 4; i += 1) {
        out.push(...dashed3("A-ANNO-HATC", c[i], c[(i + 1) % 4], 0.12));
      }
    }
    for (const n of detail === "detailed" ? (_d = plan.notes) != null ? _d : [] : []) {
      const to = { x: plan.widthM + 1.2, z: n.at.z };
      out.push(
        line4("A-ANNO-TEXT", n.at, to),
        line4("A-ANNO-TEXT", to, { x: to.x + 0.4, z: to.z }),
        text3("A-ANNO-TEXT", { x: to.x + 0.5, z: to.z - 0.06 }, T(MIN_TEXT2), n.text)
      );
    }
    const zBack = Math.min(0, ...plan.walls.map((w) => Math.min(w.a.z, w.b.z)));
    const zFront = Math.max(...plan.walls.map((w) => Math.max(w.a.z, w.b.z)));
    const W = plan.widthM;
    const frontOpenings = plan.openings.filter((o) => o.wall === 0 && o.status !== "demolished").flatMap((o) => [o.atM, o.atM + o.widthM]);
    const stops = [];
    for (const x of [0, ...frontOpenings, W].sort((a, b) => a - b)) {
      if (x < 0 || x > W) continue;
      if (stops.length && x - stops[stops.length - 1] < 0.35) {
        if (x === W) stops[stops.length - 1] = W;
        continue;
      }
      stops.push(x);
    }
    if (stops[0] !== 0) stops.unshift(0);
    if (stops[stops.length - 1] !== W) stops.push(W);
    const dimZ = zFront + 0.9;
    out.push(line4("A-ANNO-DIMS", { x: 0, z: dimZ }, { x: W, z: dimZ }));
    for (const x of stops) {
      out.push(line4("A-ANNO-DIMS", { x, z: dimZ - 0.12 }, { x, z: dimZ + 0.12 }));
    }
    for (let i = 0; i < stops.length - 1; i += 1) {
      const span = stops[i + 1] - stops[i];
      out.push(
        text3(
          "A-ANNO-DIMS",
          { x: (stops[i] + stops[i + 1]) / 2 - span * 0.2, z: dimZ - 0.12 },
          T(MIN_TEXT2),
          (span * 1e3).toFixed(0)
        )
      );
    }
    out.push(
      line4("A-ANNO-DIMS", { x: 0, z: dimZ + 0.65 }, { x: W, z: dimZ + 0.65 }),
      line4("A-ANNO-DIMS", { x: 0, z: dimZ + 0.53 }, { x: 0, z: dimZ + 0.77 }),
      line4("A-ANNO-DIMS", { x: W, z: dimZ + 0.53 }, { x: W, z: dimZ + 0.77 }),
      text3(
        "A-ANNO-DIMS",
        { x: W / 2 - 7 * charW, z: dimZ + 0.53 },
        T(MIN_TEXT2 + 20),
        `${(W * 1e3).toFixed(0)} overall`
      )
    );
    const depth = zFront - zBack;
    const chainX = W + (((_e = plan.notes) == null ? void 0 : _e.length) ? 9.2 : 1.1);
    const dimX = chainX + 1.5;
    const crossings = plan.walls.filter((w) => w.status !== "demolished" && Math.abs(w.a.z - w.b.z) < 0.01).flatMap((w) => [w.a.z - w.thicknessM / 2, w.a.z + w.thicknessM / 2]);
    const zStops = [];
    for (const z of [zBack, ...crossings, zFront].sort((a, b) => a - b)) {
      if (z < zBack - 1e-3 || z > zFront + 1e-3) continue;
      if (zStops.length && z - zStops[zStops.length - 1] < 0.35) {
        if (Math.abs(z - zFront) < 1e-3) zStops[zStops.length - 1] = zFront;
        continue;
      }
      zStops.push(z);
    }
    if (Math.abs(zStops[0] - zBack) > 1e-3) zStops.unshift(zBack);
    if (Math.abs(zStops[zStops.length - 1] - zFront) > 1e-3) zStops.push(zFront);
    out.push(line4("A-ANNO-DIMS", { x: chainX, z: zBack }, { x: chainX, z: zFront }));
    for (const z of zStops) {
      out.push(line4("A-ANNO-DIMS", { x: chainX - 0.12, z }, { x: chainX + 0.12, z }));
    }
    for (let i = 0; i < zStops.length - 1; i += 1) {
      const span = zStops[i + 1] - zStops[i];
      out.push(
        text3(
          "A-ANNO-DIMS",
          { x: chainX + 0.18, z: (zStops[i] + zStops[i + 1]) / 2 },
          T(MIN_TEXT2),
          (span * 1e3).toFixed(0)
        )
      );
    }
    out.push(
      line4("A-ANNO-DIMS", { x: dimX, z: zBack }, { x: dimX, z: zFront }),
      line4("A-ANNO-DIMS", { x: dimX - 0.12, z: zBack }, { x: dimX + 0.12, z: zBack }),
      line4("A-ANNO-DIMS", { x: dimX - 0.12, z: zFront }, { x: dimX + 0.12, z: zFront }),
      text3(
        "A-ANNO-DIMS",
        { x: dimX + 0.2, z: (zBack + zFront) / 2 },
        T(MIN_TEXT2 + 20),
        `${(depth * 1e3).toFixed(0)} overall`
      )
    );
    const nx = dimX + 1.6;
    const nz = zBack - 1;
    out.push(
      line4("A-ANNO-DIMS", { x: nx, z: nz + 0.75 }, { x: nx, z: nz - 0.75 }),
      line4("A-ANNO-DIMS", { x: nx, z: nz - 0.75 }, { x: nx - 0.25, z: nz - 0.2 }),
      line4("A-ANNO-DIMS", { x: nx, z: nz - 0.75 }, { x: nx + 0.25, z: nz - 0.2 }),
      line4("A-ANNO-DIMS", { x: nx - 0.25, z: nz - 0.2 }, { x: nx + 0.25, z: nz - 0.2 }),
      text3("A-ANNO-TEXT", { x: nx - 0.1, z: nz - 0.95 }, T(MIN_TEXT2 + 60), "N")
    );
    const titleZ = dimZ + 1.9;
    out.push(text3("A-ANNO-TEXT", { x: 0, z: titleZ }, T(260), plan.name.toUpperCase()));
    if (opts.provisional) {
      out.push(
        text3(
          "A-ANNO-TEXT",
          { x: 0, z: titleZ + 0.95 },
          T(260),
          "PRELIMINARY - ROOM LAYOUT INDICATIVE, NOT SURVEYED"
        )
      );
    }
    if (opts.scaleNote !== false) {
      out.push(
        text3("A-ANNO-DIMS", { x: 0, z: titleZ + 0.45 }, T(MIN_TEXT2 + 20), (_f = opts.scaleNote) != null ? _f : "1:100 @ A3")
      );
    }
    const barZ = titleZ + 1;
    const bar = [1, 2, 5, 10, 20, 50].reduce(
      (best, m) => m <= Math.max(1, W) ? m : best,
      1
    );
    const step = bar >= 20 ? 5 : 1;
    const charT = MIN_TEXT2 / 1e3 * 0.59 * tScale;
    out.push(
      text3("A-ANNO-TEXT", { x: bar / 2 - 2.5 * charT, z: barZ - 0.45 }, T(MIN_TEXT2), "SCALE"),
      line4("A-ANNO-DIMS", { x: 0, z: barZ }, { x: bar, z: barZ })
    );
    for (let i = 0; i <= bar; i += step) {
      const tall = i % (step * 5) === 0;
      out.push(
        line4("A-ANNO-DIMS", { x: i, z: barZ - (tall ? 0.2 : 0.11) }, { x: i, z: barZ + (tall ? 0.2 : 0.11) })
      );
    }
    out.push(
      line4("A-ANNO-DIMS", { x: 0, z: barZ }, { x: 0.3, z: barZ - 0.13 }),
      line4("A-ANNO-DIMS", { x: 0, z: barZ }, { x: 0.3, z: barZ + 0.13 }),
      line4("A-ANNO-DIMS", { x: bar, z: barZ }, { x: bar - 0.3, z: barZ - 0.13 }),
      line4("A-ANNO-DIMS", { x: bar, z: barZ }, { x: bar - 0.3, z: barZ + 0.13 }),
      text3("A-ANNO-DIMS", { x: bar / 2 - 2.5 * charT, z: barZ + 0.5 }, T(MIN_TEXT2), `${bar * 1e3}`)
    );
    return {
      rows: out,
      width: dimX + 14,
      height: barZ - zBack + 2.5
    };
  }
  function buildPlanSheet(plans, info) {
    const views = plans.map(
      (p) => buildFloorPlanView(p, { scaleNote: false, textScale: 1.25 })
    );
    const boxes = views.map((v) => rowsBounds(v.rows));
    const gap = 3500;
    const margin = 2500;
    const body = [];
    let cursor = margin;
    let tallest = 0;
    views.forEach((v, i) => {
      const b = boxes[i];
      body.push(...shiftRows(v.rows, cursor - b.x0, -margin - b.y1));
      cursor += b.x1 - b.x0 + gap;
      tallest = Math.max(tallest, b.y1 - b.y0);
    });
    const block = titleBlockRows(info, 0, 0);
    const width = Math.max(cursor - gap + margin, block.width + margin * 2);
    const height = margin * 2 + tallest + block.height + gap;
    const border = [
      line22("A-ANNO-TTLB", 0, 0, width, 0),
      line22("A-ANNO-TTLB", width, 0, width, -height),
      line22("A-ANNO-TTLB", width, -height, 0, -height),
      line22("A-ANNO-TTLB", 0, -height, 0, 0),
      line22("A-ANNO-TTLB", 600, -600, width - 600, -600),
      line22("A-ANNO-TTLB", width - 600, -600, width - 600, -height + 600),
      line22("A-ANNO-TTLB", width - 600, -height + 600, 600, -height + 600),
      line22("A-ANNO-TTLB", 600, -height + 600, 600, -600)
    ];
    const layers = planLayerRows();
    const titleLayer = [
      pair4(0, "LAYER"),
      pair4(2, "A-ANNO-TTLB"),
      pair4(70, 0),
      pair4(62, 7),
      pair4(6, "CONTINUOUS"),
      pair4(370, 35)
    ];
    return [
      "0\nSECTION",
      "2\nHEADER",
      "9\n$INSUNITS",
      "70\n4",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nTABLES",
      "0\nTABLE",
      "2\nLAYER",
      `70
${layers.filter((r) => r === "0\nLAYER").length + 1}`,
      ...layers,
      ...titleLayer,
      "0\nENDTAB",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nENTITIES",
      ...border,
      ...body,
      ...shiftRows(block.rows, width - 900, -height + 900),
      "0\nENDSEC",
      "0\nEOF"
    ].join("\n") + "\n";
  }
  function line22(layer, x0, y0, x1, y1) {
    return [
      pair4(0, "LINE"),
      pair4(8, layer),
      pair4(10, x0.toFixed(1)),
      pair4(20, y0.toFixed(1)),
      pair4(30, "0.0"),
      pair4(11, x1.toFixed(1)),
      pair4(21, y1.toFixed(1)),
      pair4(31, "0.0")
    ].join("\n");
  }
  function floorPlanDxf(plan, opts = {}) {
    const { rows } = buildFloorPlanView(plan, opts);
    const layers = planLayerRows();
    const count = layers.filter((r) => r === "0\nLAYER").length;
    return [
      "0\nSECTION",
      "2\nHEADER",
      "9\n$INSUNITS",
      "70\n4",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nTABLES",
      "0\nTABLE",
      "2\nLAYER",
      `70
${count}`,
      ...layers,
      "0\nENDTAB",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nENTITIES",
      ...rows,
      "0\nENDSEC",
      "0\nEOF"
    ].join("\n") + "\n";
  }

  // packages/measure-core/src/floorPlanChecks.ts
  var MIN_TEXT_MM2 = 150;
  var MIN_CORRIDOR_M = 0.9;
  function result(id, title, problems) {
    return { id, title, passed: !problems.length, problems };
  }
  function checkPerimeter(plans) {
    const problems = [];
    for (const plan of plans) {
      const ext = plan.walls.filter((w) => w.external && w.status !== "demolished");
      if (ext.length < 4) {
        problems.push(`${plan.name}: only ${ext.length} external walls`);
        continue;
      }
      const tol = 0.05;
      const ends = ext.flatMap((w) => [w.a, w.b]);
      const onAWall = (p) => ext.some((w) => {
        const dx = w.b.x - w.a.x;
        const dz = w.b.z - w.a.z;
        const l2 = dx * dx + dz * dz;
        if (l2 < 1e-9) return false;
        const t = ((p.x - w.a.x) * dx + (p.z - w.a.z) * dz) / l2;
        if (t <= 1e-3 || t >= 0.999) return false;
        return Math.hypot(p.x - (w.a.x + dx * t), p.z - (w.a.z + dz * t)) <= tol;
      });
      const loose = ends.filter(
        (p) => ends.filter((q) => Math.hypot(p.x - q.x, p.z - q.z) <= tol).length < 2 && !onAWall(p)
      );
      if (loose.length) {
        const p = loose[0];
        problems.push(
          `${plan.name}: the perimeter is open at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`
        );
      }
    }
    return result("perimeter", "External walls form a closed loop", problems);
  }
  function checkThickness(plans) {
    const problems = [];
    for (const plan of plans) {
      for (const w of plan.walls) {
        const t = w.thicknessM;
        if (w.external && (t < 0.25 || t > 0.35)) {
          problems.push(`${plan.name}: an external wall ${(t * 1e3).toFixed(0)} thick`);
        }
        if (!w.external && (t < 0.075 || t > 0.2)) {
          problems.push(`${plan.name}: a partition ${(t * 1e3).toFixed(0)} thick`);
        }
      }
    }
    return result("thickness", "Wall thicknesses are buildable", problems);
  }
  function checkClearances(plans) {
    const problems = [];
    for (const plan of plans) {
      for (const r of plan.rooms) {
        if (r.status === "demolished") continue;
        const w = r.x1 - r.x0;
        const d = r.z1 - r.z0;
        const narrow = Math.min(w, d);
        if (narrow < MIN_CORRIDOR_M) {
          problems.push(
            `${plan.name}: ${r.name} is only ${(narrow * 1e3).toFixed(0)} across`
          );
        }
        if (roomArea(r) < 1.2) {
          problems.push(`${plan.name}: ${r.name} is ${roomArea(r).toFixed(1)} m2`);
        }
      }
    }
    return result("clearances", "Rooms and corridors are usable widths", problems);
  }
  function checkRoomLabels(plans, dxfs) {
    const problems = [];
    plans.forEach((plan, i) => {
      const texts = parseDxf(dxfs[i]).texts;
      for (const r of plan.rooms) {
        if (r.status === "demolished") continue;
        if (!texts.some((t) => t.value === r.name)) {
          problems.push(`${plan.name}: ${r.name} has no label`);
        }
        const want = `${roomArea(r).toFixed(1)} m2`;
        if (!texts.some((t) => t.value === want)) {
          problems.push(`${plan.name}: ${r.name} has no area against it`);
        }
      }
      for (let a = 0; a < texts.length; a += 1) {
        for (let b = a + 1; b < texts.length; b += 1) {
          const dx = Math.abs(texts[a].x - texts[b].x);
          const dy = Math.abs(texts[a].y - texts[b].y);
          if (dy < 140 && dx < 400) {
            problems.push(
              `${plan.name}: "${texts[a].value}" and "${texts[b].value}" overlap`
            );
          }
        }
      }
    });
    return result("rooms", "Every room is named with its area", problems);
  }
  function checkDimensions2(plans, dxfs) {
    const problems = [];
    plans.forEach((plan, i) => {
      const texts = parseDxf(dxfs[i]).texts;
      const overalls = texts.filter((t) => /^\d+ overall$/.test(t.value));
      if (overalls.length < 2) {
        problems.push(`${plan.name}: ${overalls.length} overall dimensions, expected 2`);
        return;
      }
      const width = overalls.reduce((a, b) => a.x < b.x ? a : b);
      const chain = texts.filter(
        (t) => /^\d+$/.test(t.value) && // The chain sits on the width dimension's own line.
        Math.abs(t.y - width.y) < 700 && t.x < width.x + 2e4
      ).map((t) => Number(t.value));
      const sum = chain.reduce((a, b) => a + b, 0);
      const want = Number(width.value.split(" ")[0]);
      if (chain.length && sum !== want) {
        problems.push(`${plan.name}: ${chain.join("+")} = ${sum}, not ${want}`);
      }
      if (want !== Math.round(plan.widthM * 1e3)) {
        problems.push(
          `${plan.name}: dimensioned ${want} but the model is ${Math.round(plan.widthM * 1e3)}`
        );
      }
    });
    return result("dimensions", "Dimension chains reconcile with the overall", problems);
  }
  function checkNorthAndScale(plans, dxfs) {
    const problems = [];
    plans.forEach((plan, i) => {
      const { lines, texts } = parseDxf(dxfs[i]);
      if (!texts.some((t) => t.value === "N")) {
        problems.push(`${plan.name}: no north point`);
      }
      const ROUND = [1e3, 2e3, 5e3, 1e4, 2e4, 5e4];
      const bars = lines.filter(
        (l) => l.layer === "A-ANNO-DIMS" && l.y1 === l.y2 && ROUND.includes(Math.round(Math.abs(l.x2 - l.x1)))
      );
      if (bars.length !== 1) {
        problems.push(`${plan.name}: ${bars.length} scale bars, expected 1`);
      } else {
        const barMm = Math.round(Math.abs(bars[0].x2 - bars[0].x1));
        if (!texts.some((t) => t.value === "SCALE")) {
          problems.push(`${plan.name}: the bar is not labelled SCALE`);
        }
        if (!texts.some((t) => t.value === String(barMm))) {
          problems.push(`${plan.name}: the bar measures ${barMm} and nothing says so`);
        }
      }
    });
    return result("north-scale", "North point and a numbered scale bar", problems);
  }
  function checkLabels2(plans, dxfs) {
    const problems = [];
    plans.forEach((plan, i) => {
      const { texts } = parseDxf(dxfs[i]);
      if (!texts.length) {
        problems.push(`${plan.name}: no labels at all`);
        return;
      }
      const empty = texts.filter((t) => !t.value.trim());
      if (empty.length) problems.push(`${plan.name}: ${empty.length} empty labels`);
      const small = texts.filter((t) => t.h < MIN_TEXT_MM2);
      if (small.length) {
        problems.push(`${plan.name}: ${small.length} labels under ${MIN_TEXT_MM2} mm`);
      }
      const svg = dxfToSvg(dxfs[i], { width: 1200, height: 900, theme: "paper" });
      const vb = /viewBox="([^"]+)"/.exec(svg);
      if (!vb) {
        problems.push(`${plan.name}: the SVG has no viewBox`);
        return;
      }
      if (!svg.includes("<polyline")) problems.push(`${plan.name}: nothing drawn`);
      const [vx, vy, vw, vh] = vb[1].split(" ").map(Number);
      for (const t of texts) {
        const x1 = t.x + strokeTextWidth(t.value, t.h);
        if (t.x < vx || x1 > vx + vw || -t.y - t.h * 0.75 < vy || -t.y + t.h * 0.25 > vy + vh) {
          problems.push(`${plan.name}: "${t.value}" falls outside the view`);
        }
      }
    });
    return result("labels", "Labels present, legible and inside the view", problems);
  }
  function checkDxf2(plans, dxfs) {
    const problems = [];
    plans.forEach((plan, i) => {
      const dxf = dxfs[i];
      if (!dxf.startsWith("0\nSECTION")) problems.push(`${plan.name}: no opening section`);
      if (!dxf.trimEnd().endsWith("EOF")) problems.push(`${plan.name}: no EOF`);
      if (!/\$INSUNITS\n70\n4/.test(dxf)) problems.push(`${plan.name}: not in millimetres`);
      for (const layer of ["A-WALL-EXTR", "A-DOOR", "A-ANNO-DIMS", "A-ANNO-TEXT"]) {
        if (!dxf.includes(`2
${layer}`)) problems.push(`${plan.name}: ${layer} missing`);
      }
      if (!/370\n50/.test(dxf)) problems.push(`${plan.name}: no 0.50 mm lineweight`);
      const { lines } = parseDxf(dxf);
      if (lines.length < 80) problems.push(`${plan.name}: only ${lines.length} lines`);
    });
    return result("dxf", "DXF opens with the layer table and lineweights", problems);
  }
  function checkNoStrays(plans) {
    const problems = [];
    for (const plan of plans) {
      const xs = plan.walls.flatMap((w) => [w.a.x, w.b.x]);
      const zs = plan.walls.flatMap((w) => [w.a.z, w.b.z]);
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      const z0 = Math.min(...zs);
      const z1 = Math.max(...zs);
      if (x1 - x0 > plan.widthM * 1.5 + 1) {
        problems.push(
          `${plan.name}: walls span ${(x1 - x0).toFixed(1)} m across a ${plan.widthM} m building`
        );
      }
      if (z1 - z0 > plan.depthM * 1.5 + 1) {
        problems.push(
          `${plan.name}: walls span ${(z1 - z0).toFixed(1)} m deep on a ${plan.depthM} m building`
        );
      }
    }
    return result("strays", "No stray traces from the sheet", problems);
  }
  function checkFloorPlans(plans, dxfs) {
    const results = [
      checkPerimeter(plans),
      checkThickness(plans),
      checkClearances(plans),
      checkRoomLabels(plans, dxfs),
      checkDimensions2(plans, dxfs),
      checkNorthAndScale(plans, dxfs),
      checkLabels2(plans, dxfs),
      checkDxf2(plans, dxfs),
      checkNoStrays(plans)
    ];
    const failures = results.filter((r) => !r.passed);
    return { results, failures, passed: !failures.length };
  }

  // packages/measure-core/src/pdfSheet.ts
  var PT = 72 / 25.4;
  var PDF_PAPER_MM = {
    A4: [297, 210],
    A3: [420, 297],
    A2: [594, 420],
    A1: [841, 594],
    A0: [1189, 841]
  };
  function penFor(layer) {
    const mm2 = /-WALL|A-WALL/.test(layer) && !/-DEMO/.test(layer) ? 0.5 : /-ROOF|-GLAZ|-DOOR|-STRS|-SERV|-DEMO/.test(layer) ? 0.25 : 0.13;
    const rgb = /-DIMS/.test(layer) ? [0.12, 0.43, 0.25] : /-ANNO-TEXT|-NOTES|-WALL-NEW/.test(layer) ? [0.69, 0, 0.13] : [0.07, 0.07, 0.07];
    return { width: mm2 * PT, rgb };
  }
  var num = (v) => (Math.round(v * 100) / 100).toString();
  function pageFor(dxf, opts) {
    var _a, _b, _c, _d;
    const parsed = parseDxf(dxf);
    const bounds = parsed.bounds;
    const lines = [...parsed.lines];
    for (const t of parsed.texts) {
      if (!t.value.trim()) continue;
      for (const seg of strokeText(t.value, t.x, t.y, t.h)) {
        for (let i = 0; i + 1 < seg.points.length; i += 1) {
          lines.push({
            layer: t.layer,
            x1: seg.points[i][0],
            y1: seg.points[i][1],
            x2: seg.points[i + 1][0],
            y2: seg.points[i + 1][1]
          });
        }
      }
    }
    const paper = (_b = PDF_PAPER_MM[(_a = opts.paper) != null ? _a : "A3"]) != null ? _b : PDF_PAPER_MM.A3;
    const margin = ((_c = opts.marginMm) != null ? _c : 12) * PT;
    const contentW = bounds ? bounds.maxX - bounds.minX : 1;
    const contentH = bounds ? bounds.maxY - bounds.minY : 1;
    const portrait = contentH > contentW;
    const widthPt = (portrait ? paper[1] : paper[0]) * PT;
    const heightPt = (portrait ? paper[0] : paper[1]) * PT;
    if (!bounds || !lines.length) {
      return { stream: "", widthPt, heightPt };
    }
    const scale = Math.min(
      (widthPt - margin * 2) / contentW,
      (heightPt - margin * 2) / contentH
    );
    const dx = (widthPt - contentW * scale) / 2 - bounds.minX * scale;
    const dy = (heightPt - contentH * scale) / 2 - bounds.minY * scale;
    const byLayer = /* @__PURE__ */ new Map();
    for (const l of lines) {
      const list = (_d = byLayer.get(l.layer)) != null ? _d : [];
      list.push(l);
      byLayer.set(l.layer, list);
    }
    const out = ["1 J", "1 j"];
    for (const [layer, ls] of byLayer) {
      const pen = penFor(layer);
      out.push(
        `${num(pen.width)} w`,
        `${num(pen.rgb[0])} ${num(pen.rgb[1])} ${num(pen.rgb[2])} RG`
      );
      for (const l of ls) {
        out.push(
          `${num(l.x1 * scale + dx)} ${num(l.y1 * scale + dy)} m ${num(l.x2 * scale + dx)} ${num(l.y2 * scale + dy)} l`
        );
      }
      out.push("S");
    }
    return { stream: out.join("\n"), widthPt, heightPt };
  }
  function dxfToPdf(dxfs, opts = {}) {
    var _a;
    const pages = dxfs.map((d) => pageFor(d, opts));
    if (!pages.length) pages.push({ stream: "", widthPt: 842, heightPt: 595 });
    const objects = [];
    const add = (body2) => {
      objects.push(body2);
      return objects.length;
    };
    const catalogNo = add("<< /Type /Catalog /Pages 2 0 R >>");
    const pagesNo = add("");
    const kids = [];
    for (const p of pages) {
      const streamNo = add(
        `<< /Length ${p.stream.length} >>
stream
${p.stream}
endstream`
      );
      const pageNo = add(
        `<< /Type /Page /Parent ${pagesNo} 0 R /MediaBox [0 0 ${num(p.widthPt)} ${num(p.heightPt)}] /Contents ${streamNo} 0 R /Resources << >> >>`
      );
      kids.push(pageNo);
    }
    objects[pagesNo - 1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] >>`;
    const infoNo = add(
      `<< /Title (${((_a = opts.title) != null ? _a : "Drawing").replace(/[()\\]/g, "")}) /Producer (TM Architectural Designs) >>`
    );
    let body = "%PDF-1.4\n";
    const offsets = [];
    objects.forEach((obj, i) => {
      offsets.push(body.length);
      body += `${i + 1} 0 obj
${obj}
endobj
`;
    });
    const xref = body.length;
    body += `xref
0 ${objects.length + 1}
`;
    body += "0000000000 65535 f \n";
    for (const off of offsets) {
      body += `${String(off).padStart(10, "0")} 00000 n 
`;
    }
    body += `trailer
<< /Size ${objects.length + 1} /Root ${catalogNo} 0 R /Info ${infoNo} 0 R >>
startxref
${xref}
%%EOF
`;
    return body;
  }

  // packages/measure-core/src/drawingPack.ts
  function sheetNumber(base, code, sequence = 1) {
    const root = (base != null ? base : "TM-000").trim().replace(/[-_\s]*(EL|EX|FP|GA|SE)[-_\s]*\d*$/i, "").replace(/[-_\s]+$/, "");
    return `${root || "TM-000"}-${code}-${String(sequence).padStart(2, "0")}`;
  }
  var SHEET_BOX = { width: 3600, height: 3600 };
  var VIEW_BOX = { width: 1800, height: 1800 };
  var slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  function merge(parts) {
    const results = [];
    for (const { prefix, report } of parts) {
      for (const r of report.results) {
        results.push({ ...r, id: `${prefix}:${r.id}`, title: `${prefix} \u2014 ${r.title}` });
      }
    }
    const failures = results.filter((r) => !r.passed);
    return { results, failures, passed: !failures.length };
  }
  function buildDrawingPack(brief) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A;
    const detail = (_a = brief.detailLevel) != null ? _a : "plain";
    const files = [];
    const parts = [];
    const pack = {
      brief,
      report: { results: [], failures: [], passed: true },
      files
    };
    if (brief.building === "garage") {
      const g = (_b = brief.garage) != null ? _b : {};
      const front = garageFrontElevation({
        ...g,
        widthM: (_c = g.widthM) != null ? _c : brief.house.widthM,
        depthM: (_d = g.depthM) != null ? _d : brief.house.depthM,
        detailLevel: detail,
        name: "FRONT ELEVATION",
        orientation: "SOUTH"
      });
      const blank = (name, orientation, widthM, view) => ({
        ...front,
        name,
        orientation,
        widthM,
        roofView: view,
        openings: [],
        // A garage's flanks and back are brickwork; anything on
        // them would be invented.
        rwpAt: view === "eaves-side" ? [0.5, widthM - 0.57] : [widthM - 0.57],
        svpAt: void 0,
        flueAt: void 0
      });
      const depth = (_e = g.depthM) != null ? _e : brief.house.depthM;
      const specs = [
        front,
        blank("REAR ELEVATION", "NORTH", front.widthM, "eaves-side"),
        blank("LEFT SIDE ELEVATION", "WEST", depth, "gable-end"),
        blank("RIGHT SIDE ELEVATION", "EAST", depth, "gable-end")
      ];
      const dxfs = specs.map((sp) => elevationDxf(sp));
      const viewExtent = commonExtent(dxfs);
      const sides = {};
      ELEVATION_SIDES.forEach((side, i) => {
        sides[side] = {
          dxf: dxfs[i],
          svg: dxfToSvg(dxfs[i], { width: 1800, height: 1800, theme: "paper", viewExtent })
        };
        files.push(
          { name: `${side}-elevation.dxf`, kind: "dxf", body: dxfs[i], label: `${side} elevation` },
          { name: `${side}-elevation.svg`, kind: "svg", body: sides[side].svg, label: `${side} elevation` }
        );
      });
      const sheetDxf = buildElevationSheet(specs, {
        ...brief.info,
        drawingNumber: (_g = (_f = brief.numbers) == null ? void 0 : _f.elevations) != null ? _g : sheetNumber(brief.info.drawingNumber, "EL"),
        title: (_h = brief.info.title) != null ? _h : "PROPOSED ELEVATIONS"
      });
      const sheet = {
        dxf: sheetDxf,
        svg: dxfToSvg(sheetDxf, { width: 3600, height: 3600, theme: "paper" })
      };
      files.push(
        { name: "elevations-sheet.dxf", kind: "dxf", body: sheet.dxf, label: "Elevations sheet" },
        { name: "elevations-sheet.svg", kind: "svg", body: sheet.svg, label: "Elevations sheet" }
      );
      pack.elevations = { sides, sheet };
      parts.push({
        prefix: "Elevations",
        report: checkElevations(
          ELEVATION_SIDES.map((s, i) => ({ name: s, dxf: dxfs[i] })),
          { name: "sheet", dxf: sheetDxf },
          { style: detail === "detailed" ? "annotated" : "plain" }
        )
      });
    } else if (brief.type === "elevations" || brief.type === "full") {
      const built = buildElevationPack(
        /* The extension belongs to the building, not to the plans.
         * It reached housePlans() and stopped, so a pack showed the
         * proposed work on two sheets and an unaltered house on the
         * other two -- a planning application that cannot be
         * submitted. */
        { ...brief.house, extension: brief.extension ? {
          depthM: brief.extension.depthM,
          widthM: brief.extension.widthM,
          offsetM: brief.extension.offsetM
        } : void 0 },
        {
          ...brief.info,
          drawingNumber: (_j = (_i = brief.numbers) == null ? void 0 : _i.elevations) != null ? _j : sheetNumber(brief.info.drawingNumber, "EL"),
          title: (_k = brief.info.title) != null ? _k : "PROPOSED ELEVATIONS"
        },
        { style: detail === "detailed" ? "annotated" : "plain" }
      );
      const sides = {};
      for (const side of ELEVATION_SIDES) {
        sides[side] = { dxf: built.sides[side].dxf, svg: built.sides[side].svg };
        files.push(
          {
            name: `${side}-elevation.dxf`,
            kind: "dxf",
            body: built.sides[side].dxf,
            label: `${side} elevation`
          },
          {
            name: `${side}-elevation.svg`,
            kind: "svg",
            body: built.sides[side].svg,
            label: `${side} elevation`
          }
        );
      }
      files.push(
        {
          name: "elevations-sheet.dxf",
          kind: "dxf",
          body: built.sheet.dxf,
          label: "Elevations sheet"
        },
        {
          name: "elevations-sheet.svg",
          kind: "svg",
          body: built.sheet.svg,
          label: "Elevations sheet"
        }
      );
      pack.elevations = { sides, sheet: built.sheet };
      parts.push({ prefix: "Elevations", report: built.report });
      const proposedBlocks = new Set(
        (_l = brief.proposedIds) != null ? _l : brief.house.blocks ? [] : []
      );
      const existingBlocks = (_m = brief.house.blocks) == null ? void 0 : _m.filter(
        (b) => !proposedBlocks.has(b.id) && b.label !== "PROPOSED"
      );
      const somethingIsProposed = !!brief.extension || brief.house.blocks != null && existingBlocks != null && existingBlocks.length < brief.house.blocks.length;
      if (somethingIsProposed) {
        const existing = buildElevationPack(
          {
            ...brief.house,
            extension: void 0,
            blocks: (existingBlocks == null ? void 0 : existingBlocks.length) ? existingBlocks : brief.house.blocks
          },
          {
            ...brief.info,
            drawingNumber: sheetNumber(brief.info.drawingNumber, "EX"),
            title: "EXISTING ELEVATIONS"
          },
          { style: detail === "detailed" ? "annotated" : "plain" }
        );
        for (const side of ELEVATION_SIDES) {
          files.push(
            {
              name: `existing-${side}-elevation.dxf`,
              kind: "dxf",
              body: existing.sides[side].dxf,
              label: `Existing ${side} elevation`
            },
            {
              name: `existing-${side}-elevation.svg`,
              kind: "svg",
              body: existing.sides[side].svg,
              label: `Existing ${side} elevation`
            }
          );
        }
        files.push(
          {
            name: "existing-elevations-sheet.dxf",
            kind: "dxf",
            body: existing.sheet.dxf,
            label: "Existing elevations sheet"
          },
          {
            name: "existing-elevations-sheet.svg",
            kind: "svg",
            body: existing.sheet.svg,
            label: "Existing elevations sheet"
          }
        );
        parts.push({ prefix: "Existing elevations", report: existing.report });
      }
    }
    if (brief.type === "plans" || brief.type === "full") {
      const blocks = ((_n = brief.house.blocks) == null ? void 0 : _n.length) ? brief.house.blocks : [
        {
          id: "house",
          x0: 0,
          z0: 0,
          x1: brief.house.widthM,
          z1: brief.house.depthM,
          storeys: brief.house.storeys
        },
        ...brief.extension ? [
          {
            id: "extension",
            x0: (_o = brief.extension.offsetM) != null ? _o : 0,
            z0: brief.house.depthM,
            x1: ((_p = brief.extension.offsetM) != null ? _p : 0) + ((_q = brief.extension.widthM) != null ? _q : brief.house.widthM),
            z1: brief.house.depthM + brief.extension.depthM,
            storeys: 1
          }
        ] : []
      ];
      const dxf = blockPlanDxf({
        blocks,
        proposedIds: ((_r = brief.proposedIds) == null ? void 0 : _r.length) ? brief.proposedIds : brief.extension ? ["extension"] : blocks.filter((b) => b.label === "PROPOSED").map((b) => b.id),
        boundary: brief.boundary,
        northDeg: brief.northDeg,
        name: `BLOCK PLAN - ${brief.info.project}`.toUpperCase()
      });
      files.push({
        name: "block-plan.dxf",
        kind: "dxf",
        body: dxf,
        label: "Block plan"
      });
      files.push({
        name: "block-plan.svg",
        kind: "svg",
        body: dxfToSvg(dxf, { ...VIEW_BOX, theme: "paper" }),
        label: "Block plan"
      });
    }
    if (brief.building !== "garage" && (brief.type === "plans" || brief.type === "full")) {
      const plans = housePlans({
        widthM: brief.house.widthM,
        depthM: brief.house.depthM,
        storeys: brief.house.storeys,
        solidWalls: brief.house.solidWalls,
        stairAt: brief.house.stairAt
      });
      if (brief.extension) plans.push(proposedExtension(plans[0], brief.extension));
      const dxfs = plans.map(
        (p) => floorPlanDxf(p, {
          provisional: brief.info.provisional === true,
          detailLevel: detail
        })
      );
      const viewExtent = commonExtent(dxfs);
      const items = plans.map((p, i) => ({
        name: p.name,
        dxf: dxfs[i],
        svg: dxfToSvg(dxfs[i], {
          ...VIEW_BOX,
          theme: "paper",
          viewExtent
        })
      }));
      for (const item of items) {
        const base = slug(item.name);
        files.push(
          { name: `${base}.dxf`, kind: "dxf", body: item.dxf, label: item.name },
          { name: `${base}.svg`, kind: "svg", body: item.svg, label: item.name }
        );
      }
      const sheetDxf = buildPlanSheet(plans, {
        ...brief.info,
        drawingNumber: (_t = (_s = brief.numbers) == null ? void 0 : _s.plans) != null ? _t : sheetNumber(brief.info.drawingNumber, "FP"),
        /*
         * A pack's two sheets are not both "elevations". When the
         * brief names a title it is taken as the elevations' one,
         * since that is what the field is labelled on the page.
         */
        title: /PLAN/i.test((_u = brief.info.title) != null ? _u : "") ? brief.info.title : "PROPOSED FLOOR PLANS"
      });
      const sheet = {
        dxf: sheetDxf,
        svg: dxfToSvg(sheetDxf, { ...SHEET_BOX, theme: "paper" })
      };
      files.push(
        { name: "floor-plans-sheet.dxf", kind: "dxf", body: sheet.dxf, label: "Floor plans sheet" },
        { name: "floor-plans-sheet.svg", kind: "svg", body: sheet.svg, label: "Floor plans sheet" }
      );
      pack.plans = { items, sheet };
      parts.push({ prefix: "Plans", report: checkFloorPlans(plans, dxfs) });
    }
    if (brief.only) {
      const wantSides = brief.only.elevations;
      const wantPlans = (_v = brief.only.plans) == null ? void 0 : _v.map((p) => p.toLowerCase());
      const wantSheets = (_w = brief.only.sheets) != null ? _w : true;
      pack.files = files.filter((f) => {
        if (f.kind === "txt") return true;
        const base = f.name.replace(/\.(dxf|svg)$/, "");
        if (base.endsWith("-sheet")) return wantSheets;
        if (base.endsWith("-elevation")) {
          if (!wantSides) return true;
          return wantSides.some((s) => base === `${s}-elevation`);
        }
        if (!wantPlans) return true;
        return wantPlans.some((p) => base.includes(p));
      });
    }
    const rasterSubjects = [];
    if (pack.elevations) {
      rasterSubjects.push({
        name: "elevations sheet",
        svg: pack.elevations.sheet.svg,
        dxf: pack.elevations.sheet.dxf
      });
    }
    if (pack.plans) {
      rasterSubjects.push({
        name: "plans sheet",
        svg: pack.plans.sheet.svg,
        dxf: pack.plans.sheet.dxf
      });
    }
    const raster = checkRasterLegibility(rasterSubjects);
    pack.report = merge(parts);
    pack.report.results.push(raster);
    if (!raster.passed) pack.report.failures.push(raster);
    pack.report.passed = pack.report.failures.length === 0;
    const sheetDxfs = [];
    if (pack.elevations) sheetDxfs.push(pack.elevations.sheet.dxf);
    if (pack.plans) sheetDxfs.push(pack.plans.sheet.dxf);
    if (sheetDxfs.length && ((_y = (_x = brief.only) == null ? void 0 : _x.sheets) != null ? _y : true)) {
      pack.files.push({
        name: "drawing-pack.pdf",
        kind: "pdf",
        label: `Drawing pack (${sheetDxfs.length} sheet${sheetDxfs.length > 1 ? "s" : ""})`,
        body: dxfToPdf(sheetDxfs, {
          paper: (_z = brief.info.paper) != null ? _z : "A3",
          title: `${brief.info.project} \u2014 ${(_A = brief.info.drawingNumber) != null ? _A : ""}`.trim()
        })
      });
    }
    pack.files.push({
      name: "check-report.txt",
      kind: "txt",
      label: "Validation report",
      body: [
        brief.info.project || "Untitled site",
        `${brief.type} \u2014 ${detail}`,
        `${pack.files.length} drawing files`,
        "",
        ...reportLines(pack.report)
      ].join("\n") + "\n"
    });
    return pack;
  }

  // packages/measure-core/src/jobIntake.ts
  function sizesFromText(text4) {
    var _a;
    const found = [];
    const out = { found };
    if (!text4) return out;
    const pair5 = /(\d+(?:\.\d+)?)\s*(?:m|mm)?\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:m|mm)?/i.exec(text4);
    if (pair5) {
      const a = Number(pair5[1]);
      const b = Number(pair5[2]);
      const w = a > 100 ? a / 1e3 : a;
      const d = b > 100 ? b / 1e3 : b;
      if (w > 1 && w < 60 && d > 1 && d < 60) {
        out.widthM = w;
        out.depthM = d;
        found.push(`size ${w} x ${d} m read from the message`);
      }
    }
    if (/\b(garage|outbuilding|car\s?port|cart\s?lodge)\b/i.test(text4)) {
      const doors = /\b(single|double|triple|two|three|four|\d)\s*(?:bay|door|garage)/i.exec(text4);
      const word = (_a = doors == null ? void 0 : doors[1]) == null ? void 0 : _a.toLowerCase();
      const count = word && /^\d+$/.test(word) ? Number(word) : { single: 1, double: 2, two: 2, triple: 3, three: 3, four: 4 }[word != null ? word : ""];
      const tall = /doors?\s*(?:are\s*)?(\d{3,4})\s*(?:mm)?\s*(?:tall|high)/i.exec(text4);
      out.garage = {
        doors: count,
        doorHeightM: tall ? Number(tall[1]) / 1e3 : void 0
      };
      out.storeys = 1;
      found.push(
        `outbuilding${count ? ` with ${count} doors` : ""} read from the message \u2014 drawn as a garage, not a house`
      );
    }
    const counts = [...text4.matchAll(/\b(single|one|two|three)[-\s]?storey\b/gi)];
    for (const m of counts) {
      const after = text4.slice(m.index + m[0].length, m.index + m[0].length + 24);
      if (/\b(extension|addition|outrigger|rear|side)\b/i.test(after)) continue;
      const n = { single: 1, one: 1, two: 2, three: 3 }[m[1].toLowerCase()];
      if (n) {
        out.storeys = n;
        found.push(`${n} storey read from the message`);
        break;
      }
    }
    if (out.storeys === void 0 && counts.length) {
      found.push("storeys only mentioned for the extension, not the house");
    }
    return out;
  }
  var DEFAULTS = {
    widthM: 8.4,
    depthM: 6.2,
    storeys: 2,
    pitchDeg: 35,
    roof: "gable",
    frontFaces: "S"
  };
  function triggerFromEmail(job, settings = {}) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n;
    const read = sizesFromText((_a = job.body) != null ? _a : "");
    const assumptions = [...read.found];
    const house = {
      ...DEFAULTS,
      widthM: (_b = read.widthM) != null ? _b : DEFAULTS.widthM,
      depthM: (_c = read.depthM) != null ? _c : DEFAULTS.depthM,
      storeys: (_d = read.storeys) != null ? _d : DEFAULTS.storeys
    };
    if (read.widthM === void 0) {
      assumptions.push(
        `size not stated \u2014 drawn at ${house.widthM} x ${house.depthM} m, to be confirmed`
      );
    }
    if (read.storeys === void 0) {
      assumptions.push(`storeys not stated \u2014 drawn as ${house.storeys}`);
    }
    const garage = read.garage;
    return {
      source: "email",
      /*
       * Keyed on what the email contained, not just which job it
       * was. A thread that gains a reply with the real sizes in it
       * should produce a new drawing; the same thread read again
       * should not.
       */
      id: `email:${job.jobId}:${hash(`${(_e = job.address) != null ? _e : ""}|${(_f = job.body) != null ? _f : ""}`)}`,
      jobId: job.jobId,
      label: job.address || job.client || job.jobId,
      at: (_g = job.createdAt) != null ? _g : (/* @__PURE__ */ new Date()).toISOString(),
      assumptions,
      origins: {
        widthM: {
          value: house.widthM,
          source: read.widthM === void 0 ? "assumed" : "parsed",
          note: read.widthM === void 0 ? "no size in the message" : "read from the message"
        },
        depthM: {
          value: house.depthM,
          source: read.depthM === void 0 ? "assumed" : "parsed"
        },
        storeys: {
          value: house.storeys,
          source: read.storeys === void 0 ? "assumed" : "parsed"
        },
        pitchDeg: { value: (_h = house.pitchDeg) != null ? _h : 35, source: "assumed", note: "practice standard" },
        roof: { value: String(house.roof), source: "assumed" }
      },
      raw: {
        jobId: job.jobId,
        address: job.address,
        client: job.client,
        body: job.body,
        files: (_i = job.files) == null ? void 0 : _i.map((f) => f.name)
      },
      brief: {
        // A garage has no floor plan worth drawing.
        type: garage ? "elevations" : (_j = settings.type) != null ? _j : "full",
        detailLevel: (_k = settings.detailLevel) != null ? _k : "plain",
        building: garage ? "garage" : void 0,
        garage: garage ? { widthM: house.widthM, depthM: house.depthM, doors: garage.doors, doorHeightM: garage.doorHeightM } : void 0,
        house,
        info: {
          project: job.address || job.client || "Untitled site",
          drawingNumber: (_l = settings.numberBase) != null ? _l : `TM-${job.jobId.slice(0, 6)}`,
          revision: (_m = settings.revision) != null ? _m : "P1",
          paper: (_n = settings.paper) != null ? _n : "A3",
          /*
           * Any size nobody gave us makes the whole sheet
           * preliminary.
           *
           * Not "some of it is assumed" -- a drawing is one piece of
           * paper and it is either dimensioned from a survey or it
           * is not. A plan at the wrong width is wrong everywhere on
           * it, so a single unmeasured figure condemns the sheet,
           * and the stamp comes off when the figure is corrected on
           * the dashboard rather than when somebody decides it looks
           * about right.
           */
          provisional: read.widthM === void 0 || read.depthM === void 0
        }
      }
    };
  }
  function triggerFromSubmission(sub, settings = {}) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o;
    const assumptions = [];
    const house = {
      ...DEFAULTS,
      widthM: (_a = sub.widthM) != null ? _a : DEFAULTS.widthM,
      depthM: (_b = sub.depthM) != null ? _b : DEFAULTS.depthM,
      storeys: (_c = sub.storeys) != null ? _c : DEFAULTS.storeys,
      storeyHeightM: sub.storeyHeightM,
      pitchDeg: (_d = sub.pitchDeg) != null ? _d : DEFAULTS.pitchDeg,
      roof: (_e = sub.roof) != null ? _e : DEFAULTS.roof
    };
    if (sub.widthM === void 0 || sub.depthM === void 0) {
      assumptions.push(
        `footprint not measured \u2014 drawn at ${house.widthM} x ${house.depthM} m`
      );
    }
    if (sub.pitchDeg === void 0) {
      assumptions.push("roof pitch not measured \u2014 drawn at 35\xB0, the practice standard");
    }
    return {
      source: "app",
      /*
       * A submission has its own id, so the same one sent twice by
       * a phone with a bad signal is one run.
       */
      id: `app:${sub.submissionId}`,
      jobId: (_f = sub.jobId) != null ? _f : sub.submissionId,
      label: sub.address || sub.jobId || sub.submissionId,
      at: (_g = sub.submittedAt) != null ? _g : (/* @__PURE__ */ new Date()).toISOString(),
      assumptions,
      origins: {
        widthM: { value: house.widthM, source: sub.widthM === void 0 ? "assumed" : "measured" },
        depthM: { value: house.depthM, source: sub.depthM === void 0 ? "assumed" : "measured" },
        storeys: { value: house.storeys, source: sub.storeys === void 0 ? "assumed" : "measured" },
        pitchDeg: {
          value: (_h = house.pitchDeg) != null ? _h : 35,
          source: sub.pitchDeg === void 0 ? "assumed" : "measured",
          note: sub.pitchDeg === void 0 ? "practice standard" : void 0
        },
        roof: { value: String(house.roof), source: sub.roof ? "measured" : "assumed" },
        extensionDepthM: {
          value: (_i = sub.extensionDepthM) != null ? _i : 0,
          source: sub.extensionDepthM === void 0 ? "assumed" : "measured"
        }
      },
      raw: { ...sub },
      brief: {
        type: (_j = settings.type) != null ? _j : "full",
        detailLevel: (_k = settings.detailLevel) != null ? _k : "plain",
        house,
        extension: sub.extensionDepthM ? { depthM: sub.extensionDepthM } : void 0,
        info: {
          project: sub.address || sub.jobId || "Untitled site",
          drawingNumber: (_m = settings.numberBase) != null ? _m : `TM-${((_l = sub.jobId) != null ? _l : sub.submissionId).slice(0, 6)}`,
          revision: (_n = settings.revision) != null ? _n : "P1",
          paper: (_o = settings.paper) != null ? _o : "A3",
          /* A surveyor's submission carries its own sizes, so this
           * is normally false -- which is the point of the flag: it
           * distinguishes a measured job from a parsed one, and the
           * app is the only path that actually measures anything. */
          provisional: sub.widthM === void 0 || sub.depthM === void 0
        }
      }
    };
  }
  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  // packages/measure-core/src/zipPack.ts
  var CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let c = i;
      for (let k = 0; k < 8; k += 1) {
        c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();
  function crc32(bytes) {
    let c = 4294967295;
    for (let i = 0; i < bytes.length; i += 1) {
      c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ c >>> 8;
    }
    return (c ^ 4294967295) >>> 0;
  }
  function utf8(text4) {
    const out = [];
    for (let i = 0; i < text4.length; i += 1) {
      let c = text4.charCodeAt(i);
      if (c >= 55296 && c <= 56319 && i + 1 < text4.length) {
        const next = text4.charCodeAt(i + 1);
        if (next >= 56320 && next <= 57343) {
          c = (c - 55296) * 1024 + (next - 56320) + 65536;
          i += 1;
        }
      }
      if (c < 128) out.push(c);
      else if (c < 2048) out.push(192 | c >> 6, 128 | c & 63);
      else if (c < 65536)
        out.push(224 | c >> 12, 128 | c >> 6 & 63, 128 | c & 63);
      else
        out.push(
          240 | c >> 18,
          128 | c >> 12 & 63,
          128 | c >> 6 & 63,
          128 | c & 63
        );
    }
    return new Uint8Array(out);
  }
  function toBytes(entry) {
    if (entry.binary) {
      const out = new Uint8Array(entry.body.length);
      for (let i = 0; i < entry.body.length; i += 1) {
        out[i] = entry.body.charCodeAt(i) & 255;
      }
      return out;
    }
    return utf8(entry.body);
  }
  function makeZip(entries) {
    const chunks = [];
    const central = [];
    let offset = 0;
    const u16 = (v) => new Uint8Array([v & 255, v >> 8 & 255]);
    const u32 = (v) => new Uint8Array([v & 255, v >> 8 & 255, v >> 16 & 255, v >>> 24 & 255]);
    const join = (parts) => {
      const size = parts.reduce((a, p) => a + p.length, 0);
      const out = new Uint8Array(size);
      let at = 0;
      for (const p of parts) {
        out.set(p, at);
        at += p.length;
      }
      return out;
    };
    for (const entry of entries) {
      const name = utf8(entry.name);
      const body = toBytes(entry);
      const crc = crc32(body);
      const local = join([
        u32(67324752),
        u16(20),
        // version needed
        u16(0),
        // flags
        u16(0),
        // stored, not deflated
        u16(0),
        // time
        u16(0),
        // date
        u32(crc),
        u32(body.length),
        u32(body.length),
        u16(name.length),
        u16(0),
        name,
        body
      ]);
      chunks.push(local);
      central.push(
        join([
          u32(33639248),
          u16(20),
          // version made by
          u16(20),
          // version needed
          u16(0),
          u16(0),
          u16(0),
          u16(0),
          u32(crc),
          u32(body.length),
          u32(body.length),
          u16(name.length),
          u16(0),
          u16(0),
          u16(0),
          u16(0),
          u32(0),
          u32(offset),
          name
        ])
      );
      offset += local.length;
    }
    const directory = join(central);
    const end = join([
      u32(101010256),
      u16(0),
      u16(0),
      u16(entries.length),
      u16(entries.length),
      u32(directory.length),
      u32(offset),
      u16(0)
    ]);
    return join([...chunks, directory, end]);
  }
  function packZip(files) {
    return makeZip(
      files.map((f) => ({
        name: f.name,
        body: f.body,
        binary: f.kind === "pdf"
      }))
    );
  }

  // packages/measure-core/src/serverEntry.ts
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function bytesToBase64(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const a = bytes[i];
      const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
      const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
      out += B64[a >> 2];
      out += B64[(a & 3) << 4 | b >> 4];
      out += i + 1 < bytes.length ? B64[(b & 15) << 2 | c >> 6] : "=";
      out += i + 2 < bytes.length ? B64[c & 63] : "=";
    }
    return out;
  }
  function packFromBrief(brief) {
    var _a, _b, _c, _d, _e, _f;
    try {
      const pack = buildDrawingPack(brief);
      const files = [];
      for (const f of pack.files) {
        if (/\.svg$/i.test(f.name)) continue;
        if (/\.pdf$/i.test(f.name)) {
          const bytes = new Uint8Array(f.body.length);
          for (let i = 0; i < f.body.length; i += 1) {
            bytes[i] = f.body.charCodeAt(i) & 255;
          }
          files.push({ name: f.name, base64: bytesToBase64(bytes) });
        } else {
          files.push({ name: f.name, text: f.body });
        }
      }
      files.push({
        name: ((_b = (_a = brief.info) == null ? void 0 : _a.drawingNumber) != null ? _b : "TM-000") + "-pack.zip",
        base64: bytesToBase64(packZip(pack.files))
      });
      return {
        ok: true,
        jobId: (_d = (_c = brief.info) == null ? void 0 : _c.project) != null ? _d : "",
        project: (_f = (_e = brief.info) == null ? void 0 : _e.project) != null ? _f : "",
        files,
        passed: pack.report.passed,
        /* A failure is a title and the problems under it. Flattened
         * to lines here, because what reads this is a cell in a
         * spreadsheet and a note in a Drive folder. */
        failures: pack.report.failures.map(
          (f) => f.title + (f.problems.length ? ": " + f.problems.join("; ") : "")
        ),
        assumptions: []
      };
    } catch (err) {
      return {
        ok: false,
        jobId: "",
        project: "",
        files: [],
        passed: false,
        failures: [],
        assumptions: [],
        error: err instanceof Error ? err.message : String(err)
      };
    }
  }
  function packFromEmail(job) {
    const trigger = triggerFromEmail(job);
    const out = packFromBrief(trigger.brief);
    out.jobId = trigger.jobId;
    out.assumptions = trigger.assumptions;
    return out;
  }
  function packFromSubmission(sub) {
    const trigger = triggerFromSubmission(sub);
    const out = packFromBrief(trigger.brief);
    out.jobId = trigger.jobId;
    out.assumptions = trigger.assumptions;
    return out;
  }
  return __toCommonJS(serverEntry_exports);
})();
