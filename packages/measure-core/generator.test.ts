/**
 * The bundle has to run where there is no browser.
 *
 * measure-core is pure arithmetic on numbers and strings, which is
 * what lets the whole pipeline run on a timer with nobody's tab
 * open. That is a property, not a promise: one `new TextEncoder()`
 * or one `btoa` added without thinking puts the drawing back in the
 * browser, and the failure would not show up here -- it would show
 * up as jobs quietly not being drawn on a Saturday.
 *
 * So the bundle is executed in a context with the browser taken
 * away: no window, no document, no fetch, no TextEncoder, no
 * Buffer. Roughly what Apps Script gives you.
 */

import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { existsSync, readFileSync } from "node:fs";

const BUNDLE = "apps-script-generator.js";

/** The globals Apps Script's V8 actually has, and nothing else. */
function bareEngine() {
  return vm.createContext({
    Uint8Array, Array, Object, String, Number, Math, JSON, Date,
    RegExp, Error, isNaN, parseFloat, parseInt, Map, Set, Symbol,
  });
}

test("the generator bundle runs with no browser at all", (t) => {
  if (!existsSync(BUNDLE)) {
    t.skip("bundle not built; run `npm run generator`");
    return;
  }
  const ctx = bareEngine();
  vm.runInContext(readFileSync(BUNDLE, "utf8"), ctx);

  const out = vm.runInContext(
    `TMGEN.packFromEmail({
      jobId: "AA11BB22",
      client: "R. Whitfield",
      address: "14 Alma Terrace, Farnham GU9 7QR",
      body: "single storey rear extension on a two-storey semi, approx 8.4 x 6.2"
    })`,
    ctx,
  );

  assert.equal(out.ok, true, out.error ?? "");
  assert.equal(out.passed, true, out.failures.join(" | "));

  // The files worth writing to Drive unattended, and not the SVG
  // previews, which are for the dashboard and treble the size.
  const names = out.files.map((f: { name: string }) => f.name);
  assert.ok(names.includes("front-elevation.dxf"));
  assert.ok(names.includes("drawing-pack.pdf"));
  assert.ok(names.some((n: string) => /\.zip$/.test(n)));
  assert.ok(!names.some((n: string) => /\.svg$/.test(n)), "an SVG got in");

  // A figure read out of the sentence is recorded as read, so the
  // row can say the drawing was never measured.
  assert.ok(
    out.assumptions.some((a: string) => /8\.4/.test(a)),
    "the size was not reported as an assumption",
  );
});

test("the base64 in the bundle is the base64 everyone else writes", (t) => {
  if (!existsSync(BUNDLE)) {
    t.skip("bundle not built");
    return;
  }
  const ctx = bareEngine();
  vm.runInContext(readFileSync(BUNDLE, "utf8"), ctx);
  // Written by hand because neither btoa nor Buffer is there. The
  // padding is the part that is easy to get wrong, so all three
  // lengths are checked.
  for (const s of ["a", "ab", "abc", "abcd", "hello world"]) {
    const bytes = [...s].map((c) => c.charCodeAt(0));
    const got = vm.runInContext(
      `TMGEN.bytesToBase64(new Uint8Array([${bytes}]))`,
      ctx,
    );
    assert.equal(got, Buffer.from(s, "latin1").toString("base64"), s);
  }
});

test("the one-file paste gives Apps Script what it needs", (t) => {
  const ONE = "apps-script-ONE-FILE.js";
  if (!existsSync(ONE)) {
    t.skip("not built; run `npm run appsscript`");
    return;
  }
  /*
   * Two files is the tidier arrangement and the wrong one for how
   * this gets deployed: by hand, into a web editor. The bundle went
   * into Code.gs on top of the script that reads the email, which
   * deleted the trigger's entry point and left an editor with no
   * runnable function in it. So the shipped artefact is one file,
   * and this is what "it works when pasted" means concretely.
   */
  const ctx = bareEngine();
  vm.runInContext(readFileSync(ONE, "utf8"), ctx);

  // The trigger's entry point has to be top level, or the Run menu
  // is empty and the timer has nothing to call.
  for (const fn of ["ingestLabelledEmails", "doPost", "drawPack_"]) {
    assert.equal(
      vm.runInContext(`typeof ${fn}`, ctx),
      "function",
      `${fn} is not top level`,
    );
  }
  // And the half that draws is reachable from the half that sweeps.
  assert.equal(vm.runInContext("typeof TMGEN.packFromEmail", ctx), "function");
  const out = vm.runInContext(
    `TMGEN.packFromEmail({jobId:"X1",client:"c",address:"a",body:"single storey rear extension, approx 8.4 x 6.2"})`,
    ctx,
  );
  assert.equal(out.ok, true, out.error ?? "");
  assert.ok(out.files.length > 5);
});

/**
 * The drawing the bundle actually produces.
 *
 * The tests above prove it runs without a browser; these prove
 * what comes out is the drawing we think it is. They parse the DXF
 * by walking its tags rather than by regex -- a first attempt at
 * this matched most entities and silently missed the rest, which
 * reported a gutter and an eaves line as absent when both were
 * there, and a measurement that fails when the thing is right is
 * worse than no measurement.
 */
function parseDxfEntities(dxf: string) {
  const t = dxf.split(/\r?\n/).map((s) => s.trim());
  const lines: { layer: string; x1: number; y1: number; x2: number; y2: number }[] = [];
  const texts: string[] = [];
  for (let i = 0; i < t.length - 1; ) {
    if (t[i] === "0" && (t[i + 1] === "LINE" || t[i + 1] === "TEXT")) {
      const kind = t[i + 1];
      const d: Record<string, string> = {};
      let j = i + 2;
      while (j < t.length - 1 && t[j] !== "0") {
        d[t[j]] = t[j + 1];
        j += 2;
      }
      if (kind === "LINE") {
        lines.push({
          layer: d["8"], x1: +d["10"], y1: +d["20"], x2: +d["11"], y2: +d["21"],
        });
      } else texts.push(d["1"] ?? "");
      i = j;
    } else i += 1;
  }
  return { lines, texts };
}

test("a plain house keeps its rainwater goods and loses its lettering", (t) => {
  const ONE = "apps-script-ONE-FILE.js";
  if (!existsSync(ONE)) { t.skip("not built"); return; }
  const ctx = bareEngine();
  vm.runInContext(readFileSync(ONE, "utf8"), ctx);
  const out = vm.runInContext(
    `TMGEN.packFromEmail({jobId:"T1",client:"c",address:"a",body:"single storey rear extension on a two-storey semi, approx 8.4 x 6.2"})`,
    ctx,
  );
  const { lines, texts } = parseDxfEntities(
    out.files.find((f: { name: string }) => f.name === "front-elevation.dxf").text,
  );
  const horiz = lines.filter((l) => Math.abs(l.y1 - l.y2) < 1);
  const wide = horiz.filter((l) => Math.abs(l.x2 - l.x1) > 8000).map((l) => Math.round(l.y1));
  const eaves = 5400;

  assert.ok(wide.includes(eaves), "no eaves line");
  assert.ok(wide.includes(eaves - 180), "no fascia");
  assert.ok(wide.includes(eaves - 245), "no gutter -- the house lost its rainwater goods again");

  const downpipes = new Set(
    lines
      .filter((l) => l.layer === "A-ELEV-SERV" && Math.abs(l.x1 - l.x2) < 1)
      .map((l) => Math.round(l.x1 / 1000)),
  );
  assert.ok(downpipes.size >= 2, "fewer than two downpipes");
  assert.ok(!texts.some((x) => /RWP/.test(x)), "lettering survived into plain");
  assert.ok(texts.some((x) => /SCALE/.test(x)), "no scale bar");
});

test("a hipped garage is a trapezoid in the shipped bundle", (t) => {
  const ONE = "apps-script-ONE-FILE.js";
  if (!existsSync(ONE)) { t.skip("not built"); return; }
  const ctx = bareEngine();
  vm.runInContext(readFileSync(ONE, "utf8"), ctx);
  const out = vm.runInContext(
    `TMGEN.packFromEmail({jobId:"T2",client:"c",address:"Mill Lane",body:"triple garage block, 9600 x 6000, three doors, doors are 2250 tall"})`,
    ctx,
  );
  const { lines } = parseDxfEntities(
    out.files.find((f: { name: string }) => /front-elevation\.dxf/.test(f.name)).text,
  );
  const horiz = lines.filter((l) => Math.abs(l.y1 - l.y2) < 1);
  const top = Math.max(...lines.map((l) => Math.max(l.y1, l.y2)));
  const longest = (ls: typeof horiz) =>
    ls.slice().sort((a, b) => Math.abs(b.x2 - b.x1) - Math.abs(a.x2 - a.x1))[0];

  const ridge = longest(horiz.filter((l) => Math.abs(l.y1 - (top - 60)) < 80));
  const eavesLine = longest(horiz);
  assert.ok(ridge, "no ridge");
  const rs = Math.abs(ridge!.x2 - ridge!.x1);
  const es = Math.abs(eavesLine.x2 - eavesLine.x1);
  assert.ok(rs < es - 1000, `ridge ${rs} is not shorter than eaves ${es}`);

  // The box the roof used to be: a vertical from eaves to ridge.
  const verges = lines.filter(
    (l) =>
      Math.abs(l.x1 - l.x2) < 1 &&
      Math.abs(Math.min(l.y1, l.y2) - 2550) < 60 &&
      Math.abs(Math.max(l.y1, l.y2) - (top - 60)) < 120,
  );
  assert.equal(verges.length, 0, "a hip grew a verge");
});

test("an enquiry with no figures in it still draws, and says so", (t) => {
  const ONE = "apps-script-ONE-FILE.js";
  if (!existsSync(ONE)) { t.skip("not built"); return; }
  const ctx = bareEngine();
  vm.runInContext(readFileSync(ONE, "utf8"), ctx);
  const out = vm.runInContext(
    `TMGEN.packFromEmail({jobId:"T3",client:"c",address:"a",body:"Hi, could you give me a price for drawings for a side extension? Thanks"})`,
    ctx,
  );
  assert.equal(out.ok, true, out.error ?? "");
  assert.equal(out.passed, true, out.failures.join(" | "));
  // Every figure is a default, and the row has to be able to say so.
  assert.ok(
    out.assumptions.some((a: string) => /not stated/.test(a)),
    "a drawing made entirely of defaults claimed to know its sizes",
  );
});
