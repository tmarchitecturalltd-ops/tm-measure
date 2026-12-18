/**
 * Hill Farm elevations 2, 3 and 4, by the same method as 1.
 *
 * The page is rendered at 150 dpi because that is what the
 * embedded tiles are: each is 993x877 at 150 ppi, so 150 dpi
 * maps one image pixel to one page pixel and resamples nothing.
 * Rendering higher invents detail and traces the invention.
 *
 * Each elevation gets two passes over the same crop -- the
 * sheet preset for the drawing, then the hairline preset for
 * the thin roof lines and cills the size filter drops -- merged
 * so the second does not duplicate the first.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  traceRegion, mergeSegments, segmentsToDxf, TRACE_PRESETS,
} from "../packages/measure-core/src/rasterTrace.ts";

const SHEET = "/tmp/hf/sheet-1.png";
const OUT = "/sessions/compassionate-intelligent-mayer/mnt/outputs";
const STAMP =
  "DRAFT TRACE - UNSCALED. SOURCE SHEET STATES 1:100. VERIFY POSITIONS AND DIMENSIONS IN CAD.";

/* Read the page once, as raw RGBA. */
const meta = JSON.parse(execFileSync("python3", ["-c", `
from PIL import Image; import json, sys
im = Image.open("${SHEET}").convert("RGBA")
open("/tmp/hf/sheet.raw","wb").write(im.tobytes())
print(json.dumps({"w": im.width, "h": im.height}))
`]).toString());
const page = {
  width: meta.w, height: meta.h,
  data: new Uint8ClampedArray(readFileSync("/tmp/hf/sheet.raw")),
};

const jobs = [
  /* Generous boxes. A crop that clips the ridge or the ground
     line loses the two lines everything else is measured from,
     and the loss is invisible -- the drawing still looks like a
     drawing. Title blocks are the only thing nearby and the
     size filter does not: a bold sheet title at 150 dpi is both
     dark and big, and traces as a few hundred letterforms. So
     the bottom edge stops at the ground line, just above the
     title that sits under every elevation on this sheet. */
  { n: 2, title: "Existing Elevation Side 1", box: { x: 1900, y: 430, w: 800, h: 580 }, shaded: true },
  { n: 3, title: "Existing Elevation Rear", box: { x: 1840, y: 1180, w: 1280, h: 650 } },
  { n: 4, title: "Existing Elevation Side 2", box: { x: 2050, y: 2060, w: 700, h: 640 }, shaded: true },
];

const svgs = [];
for (const job of jobs) {
  const main = traceRegion(page, job.box, TRACE_PRESETS.sheet);
  const thin = traceRegion(page, job.box, TRACE_PRESETS.hairline);
  let segs = mergeSegments(main, thin);
  /* Side 1 and Side 2 are drawn with a cast shadow across the
     gable, and a roof line running through grey is not a roof
     line to a threshold set for ink on white. */
  const shaded = job.shaded ? traceRegion(page, job.box, TRACE_PRESETS.shaded) : [];
  if (shaded.length) segs = mergeSegments(segs, shaded);
  const name = `hill-farm-elev${job.n}-DRAFT-SCALE-UNVERIFIED.dxf`;
  writeFileSync(`${OUT}/${name}`,
    segmentsToDxf(segs, { layer: "A-ELEV-TRACED", noteLayer: "A-ELEV-NOTE", stamp: STAMP }));
  console.log(`elev ${job.n} (${job.title}): sheet ${main.length}, +hairline ${thin.length ? "" : ""}${segs.length - main.length}, total ${segs.length} LINE`);

  const H = page.height;
  const b = job.box;
  const d = segs.map((s) =>
    `M ${(s.x1 - b.x).toFixed(1)} ${(H - s.y1 - b.y).toFixed(1)} L ${(s.x2 - b.x).toFixed(1)} ${(H - s.y2 - b.y).toFixed(1)}`).join(" ");
  svgs.push(`<h3 style="font:600 13px sans-serif">Elevation ${job.n} — ${job.title} — ${segs.length} lines</h3>
<svg viewBox="0 0 ${b.w} ${b.h}" style="width:100%;background:#fff"><path d="${d}" fill="none" stroke="#c00" stroke-width="1.2"/></svg>`);
}
writeFileSync(`${OUT}/hf-elev234.html`, `<meta charset="utf-8"><div style="background:#fff;padding:10px">${svgs.join("")}</div>`);
