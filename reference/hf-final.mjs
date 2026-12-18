import { readFileSync, writeFileSync } from "node:fs";
import { traceWalls } from "/sessions/compassionate-intelligent-mayer/mnt/App/packages/measure-core/src/rasterTrace.ts";

const W = 1210, H = 610;
const full = new Uint8ClampedArray(readFileSync("/tmp/hf/elev1.raw"));
const OUT = "/sessions/compassionate-intelligent-mayer/mnt/outputs/hill-farm-elevation-DRAFT-SCALE-UNVERIFIED.dxf";

/* Existing file, as segments. */
const t = readFileSync(OUT, "utf8").split(/\r?\n/);
let segs = []; let i = 0;
while (i < t.length) {
  if (t[i] === "LINE") { const v = {}; let j = i + 1;
    while (j < t.length && t[j] !== "0") { v[t[j]] = t[j + 1]; j += 2; }
    segs.push({ x1: +v["10"], y1: +v["20"], x2: +v["11"], y2: +v["21"] }); i = j;
  } else i++;
}
const before = segs.length;

/* Trace one rectangle of the page, in image coordinates, and return
   DXF-space segments. */
function region(x0, y0, x1, y1, opts) {
  const w = x1 - x0, h = y1 - y0;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = ((y + y0) * W + (x + x0)) * 4, d = (y * w + x) * 4;
      data[d] = full[s]; data[d+1] = full[s+1]; data[d+2] = full[s+2]; data[d+3] = 255;
    }
  const plan = traceWalls({ width: w, height: h, data }, 1, opts);
  const out = [];
  for (const loop of plan.loops)
    for (let k = 0; k < loop.length; k++) {
      const a = loop[k], b = loop[(k + 1) % loop.length];
      if (Math.hypot(b.x - a.x, b.y - a.y) <= 0.5) continue;
      /* traceWalls flips y within its own box; put it back on the page. */
      out.push({ x1: a.x + x0, y1: (H - y0 - h) + a.y, x2: b.x + x0, y2: (H - y0 - h) + b.y });
    }
  return out;
}

const inBox = (s, bx) =>
  Math.min(s.x1,s.x2) >= bx[0] && Math.max(s.x1,s.x2) <= bx[2] &&
  Math.min(s.y1,s.y2) >= bx[1] && Math.max(s.y1,s.y2) <= bx[3];
const len = s => Math.hypot(s.x2-s.x1, s.y2-s.y1);

/* ── 1. Left lean-to ─────────────────────────────────────────────
   The roofline is a hairline: present in the page, but its pixels sit
   either side of the 128 threshold, so the walk broke it into specks
   the area filter then dropped. Trace it on its own at a threshold
   that admits a grey pixel. */
const leanBoxImg = [55, 290, 265, 435];                       // image coords
const leanBoxDxf = [55, H - 435, 265, H - 290];               // DXF coords
const leanBefore = segs.filter(s => inBox(s, leanBoxDxf)).length;
const leanNew = region(...leanBoxImg, { darkness: 175, minAreaPx: 8, minSpanPx: 10, tolerancePx: 1.2, snapDeg: 4 });
/* Only lines the old pass missed. */
const near = (a, b) => Math.hypot(a.x1-b.x1,a.y1-b.y1) < 2.5 && Math.hypot(a.x2-b.x2,a.y2-b.y2) < 2.5;
const leanAdd = leanNew.filter(n => !segs.some(o => near(n, o)));
segs = segs.concat(leanAdd);

/* ── 2. Porch gable ──────────────────────────────────────────────
   The gable is a grey mass with white framing, not line work. At 128
   the grey read as background and only its edge specks survived. Above
   the grey, the mass is solid and its outline is the gable; the white
   struts and the diamond become clean holes inside it. */
const porchImg = [545, 322, 712, 415];
const porchDxf = [545, H - 415, 712, H - 322];
const porchRemoved = segs.filter(s => inBox(s, porchDxf)).length;
segs = segs.filter(s => !inBox(s, porchDxf));
const porchNew = region(...porchImg, { darkness: 200, minAreaPx: 12, minSpanPx: 6, tolerancePx: 1.0, snapDeg: 4 });
segs = segs.concat(porchNew);

/* ── 3. Eaves band ───────────────────────────────────────────────
   Dashes along the eaves: short segments lying on a long horizontal. */
const longH = segs.filter(s => Math.abs(s.y1-s.y2) < 0.8 && Math.abs(s.x1-s.x2) > 120);
const onEaves = s => len(s) < 6 && longH.some(L =>
  Math.abs((s.y1+s.y2)/2 - L.y1) < 3.5 &&
  (s.x1+s.x2)/2 > Math.min(L.x1,L.x2) - 2 && (s.x1+s.x2)/2 < Math.max(L.x1,L.x2) + 2);
const eavesFrag = segs.filter(onEaves).length;
segs = segs.filter(s => !onEaves(s));

/* ── Write ───────────────────────────────────────────────────── */
const n = v => (Math.round(v*10)/10).toFixed(1);
const rows = segs.map(s =>
  "0\nLINE\n8\nA-ELEV-TRACED\n10\n"+n(s.x1)+"\n20\n"+n(s.y1)+"\n30\n0\n11\n"+n(s.x2)+"\n21\n"+n(s.y2)+"\n31\n0");
let minX = Infinity, maxY = -Infinity;
for (const s of segs) { minX = Math.min(minX,s.x1,s.x2); maxY = Math.max(maxY,s.y1,s.y2); }
rows.push("0\nTEXT\n8\nA-ELEV-NOTE\n10\n"+n(minX)+"\n20\n"+n(maxY+40)+
  "\n30\n0\n40\n20.0\n1\nDRAFT TRACE - UNSCALED. SOURCE SHEET STATES 1:100. VERIFY POSITIONS AND DIMENSIONS IN CAD.");
writeFileSync(OUT, [
  "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC",
  "0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n2",
  "0\nLAYER\n2\nA-ELEV-TRACED\n70\n0\n62\n7\n6\nCONTINUOUS",
  "0\nLAYER\n2\nA-ELEV-NOTE\n70\n0\n62\n1\n6\nCONTINUOUS",
  "0\nENDTAB\n0\nENDSEC","0\nSECTION\n2\nENTITIES",...rows,"0\nENDSEC\n0\nEOF",
].join("\n")+"\n");

console.log("lean-to:   had", leanBefore, "in box, added", leanAdd.length);
console.log("porch:     removed", porchRemoved, "added", porchNew.length);
console.log("eaves:     removed", eavesFrag, "dash fragments");
console.log("total:", before, "->", segs.length, "LINE, 1 TEXT");

/* Overlay for looking at. */
const b64 = readFileSync("/tmp/hf/elev1.png").toString("base64");
const d = segs.map(s=>`M ${s.x1.toFixed(1)} ${(H-s.y1).toFixed(1)} L ${s.x2.toFixed(1)} ${(H-s.y2).toFixed(1)}`).join(" ");
writeFileSync("/sessions/compassionate-intelligent-mayer/mnt/outputs/hf-final-overlay.html",
`<div style="background:#fff;padding:8px"><svg viewBox="0 0 ${W} ${H}" style="width:100%"><image href="data:image/png;base64,${b64}" x="0" y="0" width="${W}" height="${H}" opacity="0.28"/><path d="${d}" fill="none" stroke="#c00" stroke-width="1.1"/></svg></div>`);
