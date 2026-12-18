"use client";

/**
 * Drop a client's drawing in, get a pack out.
 *
 * ── Why this page exists ────────────────────────────────────
 *
 * The pieces were all here and none of them were joined up. To
 * get a pack out of a client's PDF you had to go to Import,
 * trace it, hand the footprint to Drawings, fill in the house
 * again, press Draw, then take the DXFs somewhere else to look
 * at them. Six steps and two pages for what is one intention:
 * here is their drawing, give me mine.
 *
 * So this is the same engine with the ceremony removed. Drop
 * the file, it traces, it draws, and every sheet is rendered
 * here as a picture rather than handed over as a file you
 * cannot open. The DXFs are still DXFs -- the viewer is a
 * rendering of the same bytes that download, not a second
 * drawing that could disagree with them.
 *
 * What it does NOT do is invent what it cannot read. A
 * photograph has no scale and a brochure has no dimensions; a
 * pack built from either would be a guess wearing a title
 * block. Those are reported as unusable, with what is missing
 * named, rather than quietly drawn at the practice defaults.
 */

import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import { readPdfPages, renderPdfPagePng } from "@/lib/readPdfPages";
import { imagePixels } from "@/lib/imagePixels";
import { pdfToDxf } from "@tm-designs/measure-core";
import {
  blocksFromRooms,
  blocksFromWalls,
  buildDrawingPack,
  calibrateScale,
  detectOpenings,
  detectWalls,
  detectWallsInPaths,
  dxfToSvg,
  mergeSegments,
  segmentsToDxf,
  traceRegion,
  TRACE_PRESETS,
  faceOpeningsFromPlan,
  frontFaceFromPlan,
  largestPrintedDimensionM,
  looksLikeABuilding,
  roomsFromWalls,
  splitPlansByGap,
  turnFootprint,
  wallsToMetres,
  type DrawingBrief,
  type DrawingPack,
  type Calibration,
  type MassBlock,
  type PdfPage,
  type Region,
  type Segment,
} from "@tm-designs/measure-core";

type Dropped = {
  name: string;
  /** What arrived, once we have looked inside it. */
  kind?: "vector" | "raster" | "image";
  /** A picture to draw over, for the ones with no lines. */
  underlay?: string;
  /** Every page that carried vectors, so a sheet can be chosen. */
  sheets?: { index: number; page: PdfPage; lines: number; ptPerM: number | null }[];
  /**
   * The sheet itself, kept so it can be converted.
   *
   * Tracing and converting are different jobs with different
   * requirements: tracing needs a closed footprint, converting
   * needs only vectors and a scale. Holding the page means an
   * elevations sheet -- useless to the tracer, and most of what
   * Charlie sends -- can still come out as a DXF.
   */
  page?: PdfPage;
  pageCount?: number;
  /**
   * Lines that survived wall detection, where that was run.
   *
   * Not the same quantity as the page's line count, and the
   * difference is the whole story on a rasterised sheet: 347
   * path operators, of which 10 are drawing rather than
   * dimension leaders and title-block rules. Showing the raw
   * count beside a warning about the other one put two numbers
   * on one card that flatly disagreed.
   */
  traceable?: number;
  /** Why we cannot use it, when we cannot. */
  problem?: string;
  pages?: number;
  scale?: { perMetre: number; source: string };
  blocks?: MassBlock[];
  sizeM?: { widthM: number; depthM: number };
  /** What the plan said about which way it faces, if anything. */
  facing?: string | null;
  faceOpenings?: Record<string, ReturnType<typeof faceOpeningsFromPlan>>;
};

const BYTES_PER_MB = 1024 * 1024;

export default function DropPage() {
  const [files, setFiles] = useState<Dropped[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [pack, setPack] = useState<DrawingPack | null>(null);
  /**
   * One drawing on the page, whatever made it.
   *
   * A converted PDF and a generated elevation are different
   * jobs with the same ending: a DXF the person wants to look at
   * before they download it. Convert used to save the file
   * straight to disk, which meant opening it somewhere else to
   * find out whether it was any good -- the exact trip this page
   * exists to remove.
   */
  const [view, setView] = useState<{ name: string; dxf: string } | null>(null);
  /** 8 m across the front, until a job turns up that is not. */
  const widths: Record<string, string> = {};
  /** The scale to convert at, per file. Never assumed. */
  const [scales, setScales] = useState<Record<string, string>>({});
  /**
   * The scale to convert at, per file, where it is not read.
   *
   * A CAD export often states its scale only in outlined text,
   * which is not text any more -- the 1432 sheet carried six
   * readable characters in the whole file. The drawing was
   * perfect and the page refused it, because it could not answer
   * a question the person holding the drawing can answer in a
   * second.
   */
  /** Which sheet of a multi-page set to convert. */
  const [sheetOf, setSheetOf] = useState<Record<string, number>>({});
  const [shown, setShown] = useState<string | null>(null);
  /**
   * What has been traced off each raster sheet, so far.
   *
   * Tracing is not one answer. A sheet has parts, and the
   * settings that suit the walls do not suit a hairline roof or
   * a shaded gable, so the drawing is built up: a whole-sheet
   * pass, then a box round whatever that pass got wrong.
   */
  const [traced, setTraced] = useState<Record<string, Segment[]>>({});
  /** Which preset the next box will be traced with. */
  const [preset, setPreset] = useState<Record<string, string>>({});
  /** The box being dragged, in fractions of the picture. */
  const [drag, setDrag] = useState<
    { file: string; x0: number; y0: number; x1: number; y1: number } | null
  >(null);
  const [zoom, setZoom] = useState(1);
  const [detail, setDetail] = useState<"plain" | "modern" | "detailed">("plain");
  const [project, setProject] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  /**
   * Read one file as far as it will go.
   *
   * Each failure is recorded against the file rather than
   * thrown, because dropping four files and being told only
   * that "something went wrong" is the version of this that
   * wastes an afternoon.
   */
  const read = useCallback(async (file: File): Promise<Dropped> => {
    const base: Dropped = { name: file.name };
    /*
     * A shortcut is not the file it points at.
     *
     * Dragging an attachment out of Gmail's preview hands the
     * browser a .url shortcut -- named after the PDF, 1 kB, and
     * containing a link. The first version called that "only PDF
     * plans can be traced", which is true and useless: the name
     * on the card ends in .pdf, so the customer is told their PDF
     * is not a PDF. Say what actually arrived.
     */
    if (/\.(url|webloc|lnk|desktop)$/i.test(file.name)) {
      return {
        ...base,
        problem:
          "That is a shortcut, not the file. Dragging straight out of Gmail or Drive gives a link to the attachment rather than the attachment. Download the PDF first, then drop it here.",
      };
    }
    /* By what it is, then by what it is called. A PDF saved
     * without an extension is still a PDF, and the browser knows. */
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      if (/\.(jpe?g|png|heic|heif|webp)$/i.test(file.name) || file.type.startsWith("image/")) {
        /*
         * An image is an underlay and nothing else.
         *
         * There is no geometry in it and no scale on it, so
         * neither converting nor tracing is honest. What it is
         * good for is going under a CAD drawing to draw over,
         * and -- once the photo step exists -- telling us what
         * the building looks like.
         */
        return {
          ...base,
          kind: "image",
          underlay: URL.createObjectURL(file),
          problem:
            "A photograph has no lines and no scale, so there is nothing to convert. Use it as an underlay in CAD and scale it off a known dimension.",
        };
      }
      return {
        ...base,
        problem: `Not a PDF${file.type ? ` — the browser reads it as ${file.type}` : ""}.`,
      };
    }
    if (file.size > 40 * BYTES_PER_MB) {
      return { ...base, problem: "Over 40 MB — too large to read in a browser." };
    }

    let pages: PdfPage[];
    /*
     * A copy per read, because pdf.js eats the first one.
     *
     * getDocument transfers the buffer to its worker rather than
     * copying it, which detaches it on this side: after
     * readPdfPages returns, `bytes` is a zero-length view. The
     * render call then got nothing and failed, and because the
     * failure was caught and turned into "the page could not be
     * rendered either", it looked like a canvas problem. It was
     * the oldest one in the book -- the data was gone.
     */
    const original = await file.arrayBuffer();
    const fresh = () => new Uint8Array(original.slice(0));
    try {
      pages = await readPdfPages(fresh());
    } catch {
      return { ...base, problem: "Could not be opened as a PDF." };
    }
    if (!pages.length) return { ...base, problem: "No pages in the file." };

    /*
     * The busiest sheet, not the first.
     *
     * A client's set leads with a cover and a location plan, so
     * taking page one reliably traces a title block. The sheet
     * with the most walls on it is the plan.
     */
    /*
     * Every page that has line work on it, kept.
     *
     * Tracing wants one sheet and will take the busiest. Converting
     * wants whichever sheet the person actually asked for, and a
     * nine-page set has nine answers. The two needs were being
     * served by one guess.
     */
    const sheets = pages.map((page, index) => {
      const cal = calibrateScale(page);
      return {
        index,
        page,
        lines: page.lines.length,
        ptPerM: cal?.ptPerM ?? null,
      };
    }).filter((sh) => sh.lines > 0);

    let best:
      | { page: PdfPage; walls: ReturnType<typeof detectWalls>; cal: Calibration }
      | null = null;
    for (const page of pages) {
      const cal = calibrateScale(page);
      if (!cal?.ptPerM) continue;
      const paths = detectWallsInPaths(page, cal.ptPerM);
      const walls = paths.length ? paths : detectWalls(page, cal.ptPerM);
      if (!best || walls.length > best.walls.length) best = { page, walls, cal };
    }
    /*
     * Vectors decide the route, not the scale.
     *
     * This branch fired whenever no sheet stated a scale, which
     * on Harry's 1432 file meant a drawing with 70,721 lines in
     * it was announced as "a picture of a drawing, no linework"
     * -- on a card that said 70,721 lines two rows above. Both
     * cannot be true, and the one that sent him down the
     * generated-house route was the wrong one.
     *
     * A sheet with line work converts. Whether anybody printed
     * the scale on it is a separate question with its own answer
     * box.
     */
    const withLines = sheets.filter((sh) => sh.lines > 200);
    if (!best && withLines.length) {
      const pick = withLines.reduce((a, b) => (b.lines > a.lines ? b : a));
      /* Render it as well as converting it. Harry was downloading
       * the underlay and opening it on a DXF viewer's website to
       * see what the sheet was -- a picture we had already made
       * and then hidden behind a download. */
      const png = await renderPdfPagePng(fresh(), pick.index + 1).catch(() => null);
      return {
        ...base,
        kind: "vector",
        underlay: png?.dataUrl,
        page: pick.page,
        sheets,
        pageCount: pages.length,
        pages: pages.length,
        problem:
          `No scale printed on the sheet — ${pick.lines.toLocaleString()} lines are there to convert, so choose the scale and convert. ` +
          `A CAD export often turns its labels into outlines, which leaves nothing to read a scale from.`,
      };
    }
    if (!best) {
      /*
       * No scale, but still a picture worth having.
       *
       * This branch returned a flat refusal, which was the same
       * mistake one level up: an underlay needs no scale, so
       * bailing out before rendering one threw away the only
       * useful thing left in the file. A Rightmove print or a
       * scan lands here every time, and those are most of what
       * arrives.
       *
       * The busiest page by picture count, because a printed
       * listing leads with photographs of the kitchen and keeps
       * the floor plan several pages in.
       */
      let pick = 0;
      pages.forEach((pg, i) => {
        if ((pg.images ?? 0) > (pages[pick].images ?? 0)) pick = i;
      });
      let renderError = "";
      const png = await renderPdfPagePng(fresh(), pick + 1).catch((e) => {
        renderError = e instanceof Error ? e.message : String(e);
        return null;
      });
      return {
        ...base,
        kind: "raster",
        underlay: png?.dataUrl,
        sheets,
        pages: pages.length,
        pageCount: pages.length,
        problem: png
          ? `No scale and no linework — this is a picture of a drawing. Page ${pick + 1} of ${pages.length} is the one with the artwork on it; take the underlay and scale it in CAD off a dimension you know.`
          : `No scale could be read, and page ${pick + 1} would not render${renderError ? ` — ${renderError}` : ""}.`,
      };
    }

    const ptPerM = best.cal.ptPerM;
    const metres = wallsToMetres(best.walls, ptPerM);
    /*
     * The biggest group of walls, not the first one found.
     *
     * splitPlansByGap returns the drawing's separate plans in no
     * particular order, so taking [0] took whatever happened to
     * come out first -- a title-block rule, a north point, a
     * scale bar. That is how a real floor plan and an elevations
     * sheet both came back as the same 4.0 by 1.0 m: neither
     * answer was the building, both were debris.
     *
     * largestCluster is what Import has always used. The two
     * pages are looking at the same PDFs; they should not be
     * reading them differently.
     */
    const clusters = splitPlansByGap(metres);
    const group = clusters.length
      ? clusters.reduce((best, c) => (c.length > best.length ? c : best), clusters[0])
      : metres;
    const rooms = roomsFromWalls(group);
    const blocks = rooms.length
      ? blocksFromRooms(rooms)
      : blocksFromWalls(group);

    if (!blocks.length) {
      return {
        ...base,
        pages: pages.length,
        page: best.page,
        sheets,
        pageCount: pages.length,
        scale: { perMetre: ptPerM, source: best.cal.source ?? "measured" },
        problem: "No closed footprint could be found.",
      };
    }
    /* looksLikeABuilding returns the complaint, or null when it
     * is happy -- so a truthy result is the refusal. */
    const complaint = looksLikeABuilding(
      blocks,
      largestPrintedDimensionM(best.page.texts),
    );
    /*
     * A picture of a drawing is not a drawing.
     *
     * Harry's Hill Farm Plan is the case: an Adobe export with 42
     * JPEG tiles at 150 ppi and 337 path operators, nearly all of
     * them dimension lines, leaders and title-block rules. It
     * looks like a floor plan and reads like one to a person. To
     * a tracer there are eleven vectors, and measuring those gave
     * a 4 by 1 m building -- an answer that was never going to be
     * right, delivered as though the geometry had merely been
     * awkward.
     *
     * So the sheet is judged before the shape is. Few vectors and
     * many images is a rasterised drawing, and no amount of
     * detector tuning will find walls that are not there.
     */
    if ((best.page.images ?? 0) > 0 && best.walls.length < 40) {
      /* No lines to convert, but the picture is still worth
       * having out of the PDF at a resolution you can work over,
       * which is otherwise a screenshot-and-crop job. */
      const png = await renderPdfPagePng(
        fresh(),
        pages.indexOf(best.page) + 1,
      ).catch(() => null);
      return {
        ...base,
        kind: "raster",
        underlay: png?.dataUrl,
        sheets,
        pages: pages.length,
        page: best.page,
        pageCount: pages.length,
        scale: { perMetre: ptPerM, source: best.cal.source ?? "measured" },
        traceable: best.walls.length,
        problem:
          `This is a picture of a drawing, not a drawing: the sheet paints ${best.page.images} image${best.page.images === 1 ? "" : "s"} and carries only ${best.walls.length} traceable line${best.walls.length === 1 ? "" : "s"}. ` +
          `Scans, photographs and CAD exports that rasterise the linework all look like this. ` +
          `Ask for a vector PDF (printed straight from the CAD package), a DXF or a DWG — or enter the measurements by hand.`,
      };
    }
    if (complaint) {
      /* Name the numbers. "Not a building" with no figures tells
       * nobody which of the three things went wrong -- the sheet,
       * the scale, or the walls -- and all three look identical
       * from the outside. */
      return {
        ...base,
        kind: "vector",
        page: best.page,
        sheets,
        scale: { perMetre: ptPerM, source: best.cal.source ?? "measured" },
        pages: pages.length,
        problem:
          `The traced shape does not read as a building: ${complaint}. ` +
          `${best.walls.length} wall${best.walls.length === 1 ? "" : "s"} found on the busiest of ${pages.length} sheet${pages.length === 1 ? "" : "s"}, ` +
          `in ${clusters.length} group${clusters.length === 1 ? "" : "s"}, at 1:${Math.round(best.cal.nearestScale)}. ` +
          `If this is an elevations or section sheet, that is expected — the footprint comes from a floor plan.`,
      };
    }

    const inMetres = (t: { at: { x: number; y: number }; value: string }) => ({
      at: { x: t.at.x / ptPerM, z: -t.at.y / ptPerM },
      value: t.value,
    });
    const guess = frontFaceFromPlan(blocks, best.page.texts.map(inMetres));
    let turned = blocks;
    for (let i = 0; i < (guess.confident ? guess.turns : 0) % 4; i += 1) {
      turned = turnFootprint(turned);
    }

    /* Where the windows actually are. The plan has their
     * positions and widths; it has no heights, because a plan is
     * a horizontal cut and a sill is not in it. */
    const gaps = detectOpenings(group);
    const planOpenings = gaps.map((g) => {
      const r = (g.angleDeg * Math.PI) / 180;
      const hx = (Math.cos(r) * g.widthM) / 2;
      const hz = (Math.sin(r) * g.widthM) / 2;
      return {
        a: { x: g.at.x - hx, z: g.at.z - hz },
        b: { x: g.at.x + hx, z: g.at.z + hz },
        kind: g.kind,
      };
    });
    const faceOpenings: Record<string, ReturnType<typeof faceOpeningsFromPlan>> = {};
    for (const side of ["front", "rear", "left", "right"] as const) {
      const found = faceOpeningsFromPlan(turned, planOpenings, side, {
        floor: 0,
        fflM: 0.4,
      });
      if (found.length) faceOpenings[side] = found;
    }

    const x1 = Math.max(...turned.map((b) => b.x1));
    const z1 = Math.max(...turned.map((b) => b.z1));
    const x0 = Math.min(...turned.map((b) => b.x0));
    const z0 = Math.min(...turned.map((b) => b.z0));

    return {
      ...base,
      pages: pages.length,
      kind: "vector",
      underlay: (await renderPdfPagePng(
        fresh(),
        pages.indexOf(best.page) + 1,
      ).catch(() => null))?.dataUrl,
      page: best.page,
      sheets,
      pageCount: pages.length,
      scale: { perMetre: ptPerM, source: best.cal.source ?? "measured" },
      blocks: turned,
      sizeM: { widthM: x1 - x0, depthM: z1 - z0 },
      facing: guess.confident ? guess.because : null,
      faceOpenings: Object.keys(faceOpenings).length ? faceOpenings : undefined,
    };
  }, []);

  const take = useCallback(
    async (list: FileList | null) => {
      if (!list?.length) return;
      setPack(null);
      const out: Dropped[] = [];
      try {
        for (const f of Array.from(list)) {
          setBusy(`Reading ${f.name}… (large sheets take a few seconds)`);
          try {
            out.push(await read(f));
          } catch (err) {
            /*
             * A throw used to strand the page on "Reading…".
             *
             * read() was written to record its failures rather
             * than throw them, so nothing here caught the ones it
             * could not foresee -- a canvas the browser refuses
             * to allocate, a worker that dies on a 2 MB JPEG.
             * The spinner then sat there indefinitely, which
             * reads as the file being enormous rather than the
             * code being broken, so the natural response is to
             * wait longer.
             */
            out.push({
              name: f.name,
              problem: `Could not be read: ${
                err instanceof Error ? err.message : String(err)
              }`,
            });
          }
        }
      } finally {
        setBusy(null);
      }
      setFiles((prev) => [...prev, ...out]);
    },
    [read],
  );

  const usable = useMemo(() => files.filter((f) => f.blocks?.length), [files]);

  const draw = useCallback(() => {
    const source = usable[0];
    if (!source?.blocks || !source.sizeM) return;
    setBusy("Drawing…");
    try {
      const brief: DrawingBrief = {
        type: "full",
        detailLevel: detail,
        house: {
          widthM: source.sizeM.widthM,
          depthM: source.sizeM.depthM,
          storeys: 2,
          storeyHeightM: 2.5,
          pitchDeg: 35,
          roof: "gable",
          frontFaces: "S",
          blocks: source.blocks,
          faceOpenings: source.faceOpenings,
        },
        info: {
          project: project.trim() || source.name.replace(/\.pdf$/i, ""),
          /* Traced, so the sizes are the drawing's, not ours.
           * Storey height and pitch are still assumed, and the
           * sheet says so through the usual stamp. */
          date: new Date().toISOString().slice(0, 10),
        },
      };
      setPack(buildDrawingPack(brief));
      setShown(null);
      setZoom(1);
    } finally {
      setBusy(null);
    }
  }, [usable, detail, project]);

  const drawings = useMemo(
    () => (pack?.files ?? []).filter((f) => f.name.endsWith(".dxf")),
    [pack],
  );
  const current = useMemo(
    () => drawings.find((d) => d.name === shown) ?? drawings[0],
    [drawings, shown],
  );
  const svg = useMemo(() => {
    if (!current) return "";
    try {
      return dxfToSvg(current.body);
    } catch {
      return "";
    }
  }, [current]);

  /**
   * The sheet as a DXF, exactly as drawn.
   *
   * Not a pack, not a model -- the lines that are on the page, at
   * the page's own scale, so somebody else's approved drawing can
   * be opened in CAD and edited rather than redrawn.
   */
  /**
   * Points per metre for a file, from the sheet or from the person.
   *
   * A CAD export often states its scale only in outlined text,
   * which is no longer text: the 1432 sheet had six readable
   * characters in the whole file, and the page refused a perfect
   * drawing because it could not answer a question the person
   * holding it answers in a second.
   */
  const ptPerMFor = useCallback(
    (f: Dropped): number | null => {
      /*
       * Nothing is assumed. The scale has to be said.
       *
       * I argued for hard-coding 1:50 -- a control nobody changes
       * is a step, not a choice -- and then the very sheet I had
       * converted turned out to say "scale: 1:100 @ A2" in its
       * own title block. Every drawing that route produced was
       * half size, and nothing anywhere said so: a DXF at the
       * wrong scale opens cleanly, looks right, and fails the
       * first dimension taken off it.
       *
       * So a scale is chosen or read, never guessed. The cost of
       * asking is one click; the cost of assuming is a drawing
       * that is wrong in the one way nobody checks.
       *
       * 1:100 means a metre of building is 10 mm of paper, and a
       * millimetre is 72/25.4 points.
       */
      const typed = scales[f.name];
      if (typed) {
        const denom = Number(typed);
        if (denom > 0) return (1000 / denom) * (72 / 25.4);
      }
      return f.scale?.perMetre ?? null;
    },
    [scales],
  );

  /**
   * Enough line work to be a drawing, rather than any at all.
   *
   * A printed web page carries about a hundred lines: a header
   * rule, a border, an icon. Lychgate House came through with
   * 111 and was offered as a conversion, and the DXF that came
   * out was those hundred lines -- a frame around nothing, while
   * the floor plan sat in the file as a picture.
   *
   * 200 is comfortably above page furniture and far below any
   * real sheet. The 1432 drawing has 70,721.
   */
  const DRAWING_MIN_LINES = 200;

  const sheetFor = useCallback(
    (f: Dropped) => {
      const want = sheetOf[f.name];
      const chosen = f.sheets?.find((sh) => sh.index === want);
      return chosen?.page ?? f.page ?? f.sheets?.[0]?.page ?? null;
    },
    [sheetOf],
  );

  const convert = useCallback((f: Dropped) => {
    const page = sheetFor(f);
    const ptPerM = ptPerMFor(f);
    if (!page || !ptPerM) return;
    setPack(null);
    const n = sheetOf[f.name];
    setView({
      name:
        f.name.replace(/\.pdf$/i, "") +
        (f.sheets && f.sheets.length > 1 && n != null ? `-p${n + 1}` : "") +
        ".dxf",
      dxf: pdfToDxf(page, { ptPerM }),
    });
  }, [sheetFor, ptPerMFor, sheetOf]);

  const STAMP =
    "DRAFT TRACE - UNSCALED. VERIFY POSITIONS AND DIMENSIONS IN CAD.";

  /** Put what has been traced so far on the page. */
  const showTraced = useCallback((name: string, segs: Segment[]) => {
    setPack(null);
    setView({
      name: name.replace(/\.[^.]+$/, "") + "-DRAFT-SCALE-UNVERIFIED.dxf",
      dxf: segmentsToDxf(segs, { layer: "A-TRACED", stamp: STAMP }),
    });
  }, []);

  /**
   * Trace a box, or the whole sheet when none is given.
   *
   * A region is added to what is already there rather than
   * replacing it, because the point of a region is that the
   * first pass was right everywhere else. Near-duplicates are
   * dropped on the way in: a re-trace finds everything in its
   * box, most of which the first pass already had, and two
   * coincident lines in CAD are worse than a missing one.
   */
  const traceInto = useCallback(
    async (f: Dropped, region: Region | null) => {
      if (!f.underlay) return;
      setBusy(`Tracing ${f.name}…`);
      try {
        const img = await imagePixels(f.underlay);
        const key = preset[f.name] ?? "sheet";
        const opts = TRACE_PRESETS[key] ?? TRACE_PRESETS.sheet;
        const box = region ?? { x: 0, y: 0, w: img.width, h: img.height };
        const found = traceRegion(img, box, opts);
        setTraced((t) => {
          const next = region
            ? mergeSegments(t[f.name] ?? [], found)
            : found;
          showTraced(f.name, next);
          return { ...t, [f.name]: next };
        });
      } catch (e) {
        setFiles((fs) =>
          fs.map((x) =>
            x.name === f.name
              ? { ...x, problem: `Tracing failed: ${(e as Error).message}` }
              : x,
          ),
        );
      } finally {
        setBusy(null);
      }
    },
    [preset, showTraced],
  );

  /**
   * An elevation for the files with nothing in them to convert.
   *
   * A scan and a photograph carry no geometry, so there is
   * nothing to turn into a drawing -- but one real dimension is
   * enough to draw the building at the right size, and that is
   * the number Harry says he will always have. Everything else
   * is the practice's own defaults, plainly drawn.
   */
  const drawFrom = useCallback((f: Dropped) => {
    /* 8 m across the front unless somebody says otherwise, which
     * so far nobody has. The box was a required field standing
     * between the file and a drawing, and it held the same number
     * every time. */
    const widthM = Number(widths[f.name]) || 8;
    const built = buildDrawingPack({
      type: "elevations",
      detailLevel: "plain",
      house: {
        widthM,
        /* Depth only sets the roof's rise, and two thirds of the
         * width is the usual proportion on a house of this kind.
         * It is replaced the moment anyone types a real one. */
        depthM: Math.max(3, widthM * 0.7),
        storeys: 2,
        storeyHeightM: 2.5,
        pitchDeg: 35,
        roof: "gable",
      },
      info: { project: f.name.replace(/\.[^.]+$/, "") },
    });
    setPack(null);
    const front = built.files.find((x) => x.name === "front-elevation.dxf");
    if (front) setView({ name: "front-elevation.dxf", dxf: front.body });
  }, [widths]);

  const download = useCallback((name: string, text: string) => {
    const blob = new Blob([text], { type: "application/dxf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <Link href="/" className="text-sm font-bold uppercase tracking-widest text-[#7a6128]">
        ← Home
      </Link>
      <h1 className="mt-3 font-serif text-4xl">Manually upload a design</h1>
      <p className="mt-2 max-w-2xl text-on-surface-variant">
        A drawing with real linework in it converts straight to DXF, so an
        approved scheme can be edited rather than redrawn. A scan, a photo
        or a flattened export has no lines to convert, and comes back as an
        underlay to trace over.
      </p>

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void take(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className="mt-6 cursor-pointer rounded-2xl border-2 border-dashed border-[#b89650] bg-[#faf7f0] px-6 py-12 text-center"
      >
        <p className="font-bold uppercase tracking-widest text-[#7a6128]">
          Drop PDFs or photos here
        </p>
        <p className="mt-1 text-sm text-on-surface-variant">
          or tap to choose
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf,image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            void take(e.target.files);
            e.currentTarget.value = "";
          }}
        />
      </div>

      {busy && <p className="mt-4 text-sm font-semibold text-[#7a6128]">{busy}</p>}

      {files.length > 0 && (
        <ul className="mt-6 space-y-3">
          {files.map((f, i) => (
            <li
              key={`${f.name}-${i}`}
              className={`rounded-xl border px-4 py-3 ${
                f.blocks?.length ? "border-[#b89650]" : "border-[#a33]"
              }`}
            >
              <p className="font-bold">{f.name}</p>
              {/* Convert, whatever the tracer made of it.
                  Tracing needs a closed footprint; converting needs
                  only vectors and a scale. An elevations sheet has
                  no footprint and is most of what arrives, so the
                  button sits on the card rather than behind a
                  successful trace. */}
              {(f.sheets ?? []).some((sh) => sh.lines >= DRAWING_MIN_LINES) && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  {/* Which sheet. Tracing takes the busiest; converting
                      takes the one the person asked for, and a nine-page
                      set has nine answers. */}
                  {f.sheets!.filter((sh) => sh.lines >= DRAWING_MIN_LINES).length > 1 && (
                    <label className="flex items-center gap-1.5">
                      <span className="font-bold uppercase tracking-widest text-on-surface-variant">
                        Sheet
                      </span>
                      <select
                        value={
                          sheetOf[f.name] ??
                          f.sheets!.filter((sh) => sh.lines >= DRAWING_MIN_LINES)[0]
                            ?.index
                        }
                        onChange={(e) =>
                          setSheetOf((m) => ({ ...m, [f.name]: Number(e.target.value) }))
                        }
                        className="rounded-full border border-[#b89650] px-3 py-2"
                      >
                        {f.sheets!
                          .filter((sh) => sh.lines >= DRAWING_MIN_LINES)
                          .map((sh) => (
                          <option key={sh.index} value={sh.index}>
                            {sh.index + 1}
                            {f.traceable == null
                              ? ` — ${sh.lines.toLocaleString()} lines`
                              : ""}
                            {sh.ptPerM ? ` · 1:${Math.round(1000 / (sh.ptPerM / (72 / 25.4)))}` : ""}
                          </option>
                          ))}
                      </select>
                    </label>
                  )}

                  {/* Say the scale before converting.
                      The 1432 sheet prints "1:100 @ A2" in its
                      title block and I converted it at 1:50, so
                      every drawing that came out was half size --
                      which opens cleanly, looks right, and fails
                      the first dimension taken off it. */}
                  <span className="font-bold uppercase tracking-widest text-on-surface-variant">
                    Scale 1:
                  </span>
                  {[50, 100, 200].map((d) => {
                    const on = (scales[f.name] ?? "") === String(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setScales((m) => ({ ...m, [f.name]: String(d) }))}
                        className={`rounded-full border px-3 py-2 font-semibold ${
                          on
                            ? "border-[#b89650] bg-[#b89650] text-white"
                            : "border-[#b89650] text-[#7a6128]"
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                  <input
                    inputMode="numeric"
                    value={scales[f.name] ?? ""}
                    onChange={(e) => setScales((m) => ({ ...m, [f.name]: e.target.value }))}
                    placeholder="other"
                    className="w-20 rounded-full border border-[#b89650] px-3 py-2"
                  />
                  <button
                    type="button"
                    onClick={() => convert(f)}
                    disabled={!ptPerMFor(f)}
                    className="rounded-full bg-[#b89650] px-4 py-2 font-bold uppercase tracking-widest text-white disabled:opacity-40"
                  >
                    Convert to DXF
                  </button>
                  <span className="text-on-surface-variant">
                    {/* One number per card, and it has to be the
                        same quantity the warning underneath is
                        talking about. A rasterised sheet carries
                        hundreds of path operators and almost no
                        drawing; saying "347 lines" above "10
                        traceable lines" is two answers to one
                        question. */}
                    {f.traceable != null
                      ? `${f.traceable.toLocaleString()} traceable line${f.traceable === 1 ? "" : "s"}`
                      : `${(sheetFor(f)?.lines.length ?? 0).toLocaleString()} lines`}
                    {f.scale
                      ? f.scale.source === "stated"
                        ? " · scale read off the sheet"
                        : " · scale inferred from dimensions"
                      : ptPerMFor(f)
                        ? " · converting at the scale you chose"
                        : " · the sheet states no scale — say which before converting"}
                  </span>
                </div>
              )}
              {/* A picture to work over, for the files with no
                  lines in them. Getting a usable image out of a
                  PDF is otherwise a screenshot and a crop, and
                  what comes out of that is worse. */}
              {/* One dimension is enough to draw the building at
                  the right size. Offered wherever there is nothing
                  to convert, which is where it is the only route
                  left. */}
              {/* The generated house is for files with nothing in
                  them. Offering it beside 70,000 lines of real
                  drawing is how Harry ended up with a blanket
                  elevation of somebody else's bungalow. */}
              {!(f.sheets ?? []).some((sh) => sh.lines >= DRAWING_MIN_LINES) && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => drawFrom(f)}
                    className="rounded-full bg-[#b89650] px-4 py-2 text-xs font-bold uppercase tracking-widest text-white"
                  >
                    Draw the elevation
                  </button>
                  <span className="text-xs text-on-surface-variant">
                    8 m across the front
                  </span>
                </div>
              )}
              {f.underlay && (
                <div className="mt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={f.underlay}
                      download={f.name.replace(/\.[^.]+$/, "") + "-underlay.png"}
                      className="rounded-full border border-[#b89650] px-4 py-2 text-xs font-bold uppercase tracking-widest text-[#7a6128]"
                    >
                      Download underlay
                    </a>
                    <span className="text-xs text-on-surface-variant">
                      300 dpi, to trace over in CAD
                    </span>
                  </div>
                  {/* On the page, not in another tab. Harry was
                      downloading this and opening it on a DXF
                      viewer's website to find out what it was --
                      for a picture we had already rendered. */}
                  {/* Drag a box over the part the whole-sheet
                      pass got wrong. The settings that suit the
                      walls do not suit a hairline roof, and on
                      the Hill Farm sheet one drawing wanted
                      three different ones. */}
                  <div
                    className="relative mt-2 select-none"
                    onPointerDown={(e) => {
                      const r = e.currentTarget.getBoundingClientRect();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      const x = (e.clientX - r.left) / r.width;
                      const y = (e.clientY - r.top) / r.height;
                      setDrag({ file: f.name, x0: x, y0: y, x1: x, y1: y });
                    }}
                    onPointerMove={(e) => {
                      if (!drag || drag.file !== f.name) return;
                      const r = e.currentTarget.getBoundingClientRect();
                      setDrag({
                        ...drag,
                        x1: (e.clientX - r.left) / r.width,
                        y1: (e.clientY - r.top) / r.height,
                      });
                    }}
                    onPointerUp={async () => {
                      if (!drag || drag.file !== f.name) return;
                      const d = drag;
                      setDrag(null);
                      const fx = Math.min(d.x0, d.x1), fy = Math.min(d.y0, d.y1);
                      const fw = Math.abs(d.x1 - d.x0), fh = Math.abs(d.y1 - d.y0);
                      /* A click is not a box. Below this it is
                         almost certainly someone selecting the
                         picture, and tracing 40 pixels of it
                         would add nothing but confusion. */
                      if (fw < 0.02 || fh < 0.02) return;
                      const img = await imagePixels(f.underlay!);
                      await traceInto(f, {
                        x: fx * img.width, y: fy * img.height,
                        w: fw * img.width, h: fh * img.height,
                      });
                    }}
                  >
                    <img
                      src={f.underlay}
                      alt={`${f.name} rendered`}
                      draggable={false}
                      className="w-full rounded-xl border border-outline-variant/30 bg-white"
                    />
                    {drag && drag.file === f.name && (
                      <div
                        className="pointer-events-none absolute border-2 border-[#c00] bg-[#c00]/10"
                        style={{
                          left: `${Math.min(drag.x0, drag.x1) * 100}%`,
                          top: `${Math.min(drag.y0, drag.y1) * 100}%`,
                          width: `${Math.abs(drag.x1 - drag.x0) * 100}%`,
                          height: `${Math.abs(drag.y1 - drag.y0) * 100}%`,
                        }}
                      />
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => traceInto(f, null)}
                      className="rounded-full bg-[#1f1f1f] px-4 py-2 text-xs font-bold uppercase tracking-widest text-white"
                    >
                      Trace whole sheet
                    </button>
                    <select
                      value={preset[f.name] ?? "sheet"}
                      onChange={(e) =>
                        setPreset((p) => ({ ...p, [f.name]: e.target.value }))
                      }
                      className="rounded-full border border-outline-variant/50 px-3 py-2 text-xs"
                    >
                      {Object.entries(TRACE_PRESETS).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                    {traced[f.name]?.length ? (
                      <>
                        <button
                          type="button"
                          onClick={() => showTraced(f.name, traced[f.name])}
                          className="rounded-full border border-[#b89650] px-4 py-2 text-xs font-bold uppercase tracking-widest text-[#7a6128]"
                        >
                          Show {traced[f.name].length} lines
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTraced((t) => ({ ...t, [f.name]: [] }))
                          }
                          className="text-xs underline text-on-surface-variant"
                        >
                          Start again
                        </button>
                      </>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    {TRACE_PRESETS[preset[f.name] ?? "sheet"].why} Drag a box on
                    the sheet to re-trace just that part with these settings.
                  </p>
                </div>
              )}
              {f.problem ? (
                <p className="mt-1 text-sm text-[#a33]">{f.problem}</p>
              ) : (
                <p className="mt-1 text-sm text-on-surface-variant">
                  {f.pages} page{f.pages === 1 ? "" : "s"} ·{" "}
                  {f.sizeM &&
                    `${f.sizeM.widthM.toFixed(1)} × ${f.sizeM.depthM.toFixed(1)} m`}{" "}
                  · {f.blocks?.length} block{f.blocks?.length === 1 ? "" : "s"} ·
                  scale {f.scale?.source === "stated" ? "read off the sheet" : "inferred from dimensions"}
                  {f.facing ? ` · front: ${f.facing}` : " · front not stated on the plan"}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {usable.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <span className="font-bold uppercase tracking-widest text-on-surface-variant">
              Project
            </span>
            <input
              value={project}
              onChange={(e) => setProject(e.target.value)}
              placeholder="Site address"
              className="rounded-full border border-[#b89650] px-3 py-2"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <span className="font-bold uppercase tracking-widest text-on-surface-variant">
              Detail
            </span>
            <select
              value={detail}
              onChange={(e) => setDetail(e.target.value as typeof detail)}
              className="rounded-full border border-[#b89650] px-3 py-2"
            >
              <option value="plain">Plain</option>
              <option value="modern">Modern</option>
              <option value="detailed">Detailed</option>
            </select>
          </label>
          <button
            type="button"
            onClick={draw}
            className="rounded-full bg-[#b89650] px-6 py-3 text-sm font-bold uppercase tracking-widest text-white"
          >
            Draw the pack
          </button>
        </div>
      )}

      {/* The drawing, on the page.
          Whatever made it -- a PDF converted line for line, or an
          elevation drawn from one dimension -- it ends here,
          rendered from the same bytes the button downloads. */}
      {view && (
        <section className="mt-8">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-serif text-2xl">{view.name}</h2>
            <button
              type="button"
              onClick={() => download(view.name, view.dxf)}
              className="rounded-full bg-[#b89650] px-5 py-2 text-xs font-bold uppercase tracking-widest text-white"
            >
              Download .dxf
            </button>
            <button
              type="button"
              onClick={() => setView(null)}
              className="rounded-full border border-[#b89650] px-4 py-2 text-xs font-semibold text-[#7a6128]"
            >
              Close
            </button>
          </div>
          <div
            className="tm-drawing mt-3 overflow-auto rounded-xl border border-outline-variant/30 bg-white p-3"
            style={{ height: "72vh" }}
            dangerouslySetInnerHTML={{
              __html: (() => {
                try {
                  return dxfToSvg(view.dxf);
                } catch {
                  return "<p>Nothing to draw.</p>";
                }
              })(),
            }}
          />
        </section>
      )}

      {pack && (
        <section className="mt-8">
          <h2 className="font-serif text-2xl">
            {pack.files.length} files ·{" "}
            <span className={pack.report.passed ? "text-[#2a7]" : "text-[#a33]"}>
              {pack.report.passed
                ? "all checks passed"
                : `${pack.report.failures.length} check${
                    pack.report.failures.length === 1 ? "" : "s"
                  } failed`}
            </span>
          </h2>

          <div className="mt-4 flex flex-wrap gap-2">
            {drawings.map((d) => (
              <button
                key={d.name}
                type="button"
                onClick={() => {
                  setShown(d.name);
                  setZoom(1);
                }}
                className={`rounded-full border px-3 py-2 text-xs font-semibold ${
                  current?.name === d.name
                    ? "border-[#b89650] bg-[#b89650] text-white"
                    : "border-[#b89650] text-[#7a6128]"
                }`}
              >
                {d.name.replace(/\.dxf$/, "")}
              </button>
            ))}
          </div>

          {current && (
            <>
              <div className="mt-4 flex items-center gap-3 text-sm">
                <span className="font-bold uppercase tracking-widest text-on-surface-variant">
                  Zoom
                </span>
                <input
                  type="range"
                  min={0.25}
                  max={4}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-48"
                />
                <span>{zoom.toFixed(2)}×</span>
                <button
                  type="button"
                  onClick={() =>
                    download(
                      current.name,
                      current.body,
                    )
                  }
                  className="ml-auto rounded-full border border-[#b89650] px-3 py-2 font-semibold text-[#7a6128]"
                >
                  Download .dxf
                </button>
              </div>
              {/* The same bytes that download, rendered. A viewer
                  that drew from anything else could show a drawing
                  the file does not contain. */}
              <div
                className="tm-drawing mt-3 overflow-auto rounded-xl border border-outline-variant/30 bg-white p-3"
                style={{ height: "72vh" }}
              >
                <div style={{ width: `${zoom * 100}%` }}
                  dangerouslySetInnerHTML={{ __html: svg }}
                />
              </div>
            </>
          )}

          {!pack.report.passed && (
            <ul className="mt-4 space-y-1 text-sm text-[#a33]">
              {pack.report.failures.map((f, i) => (
                <li key={i}>{typeof f === "string" ? f : JSON.stringify(f)}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}
