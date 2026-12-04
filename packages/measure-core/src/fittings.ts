/**
 * The things a Building Regulations plan has on it besides walls.
 *
 * Taken from the practice's own building-regs sheet: sanitaryware
 * and kitchen fittings drawn in plan, smoke and heat detectors
 * marked with their grade, mechanical extract symbols with their
 * rate, and a scale bar in green along the bottom.
 *
 * ── Why these are drawn rather than written ───────────────────────
 *
 * Every one of them is a thing Building Control looks for and signs
 * off. A note saying "mechanical extract to the bathroom" is a
 * promise; a symbol on the bathroom with 15 l/s beside it is a
 * drawing somebody can build and inspect from. The notes still go
 * on the sheet -- these are what the notes refer to.
 */

import type { Pt } from "./splitRooms.ts";

export type FittingLine = { a: Pt; b: Pt };
export type Fitting = {
  lines: FittingLine[];
  label: string;
  at: Pt;
};

const circle = (c: Pt, r: number, steps = 16): FittingLine[] => {
  const out: FittingLine[] = [];
  for (let i = 0; i < steps; i += 1) {
    const t0 = (i / steps) * Math.PI * 2;
    const t1 = ((i + 1) / steps) * Math.PI * 2;
    out.push({
      a: { x: c.x + Math.cos(t0) * r, z: c.z + Math.sin(t0) * r },
      b: { x: c.x + Math.cos(t1) * r, z: c.z + Math.sin(t1) * r },
    });
  }
  return out;
};

const box = (x0: number, z0: number, x1: number, z1: number): FittingLine[] => [
  { a: { x: x0, z: z0 }, b: { x: x1, z: z0 } },
  { a: { x: x1, z: z0 }, b: { x: x1, z: z1 } },
  { a: { x: x1, z: z1 }, b: { x: x0, z: z1 } },
  { a: { x: x0, z: z1 }, b: { x: x0, z: z0 } },
];

/** A WC: cistern against the wall, pan in front. */
export function wc(at: Pt): Fitting {
  return {
    at,
    label: "WC",
    lines: [
      ...box(at.x - 0.23, at.z, at.x + 0.23, at.z + 0.18),
      ...circle({ x: at.x, z: at.z + 0.42 }, 0.19, 14),
      { a: { x: at.x - 0.14, z: at.z + 0.18 }, b: { x: at.x - 0.14, z: at.z + 0.3 } },
      { a: { x: at.x + 0.14, z: at.z + 0.18 }, b: { x: at.x + 0.14, z: at.z + 0.3 } },
    ],
  };
}

/** A basin, with its taps against the wall. */
export function basin(at: Pt): Fitting {
  return {
    at,
    label: "WHB",
    lines: [
      ...box(at.x - 0.28, at.z, at.x + 0.28, at.z + 0.45),
      ...circle({ x: at.x, z: at.z + 0.24 }, 0.17, 12),
      ...circle({ x: at.x, z: at.z + 0.08 }, 0.03, 6),
    ],
  };
}

/** A shower tray with its drain. */
export function shower(at: Pt, size = 0.9): Fitting {
  return {
    at,
    label: "SH",
    lines: [
      ...box(at.x, at.z, at.x + size, at.z + size),
      ...circle({ x: at.x + size / 2, z: at.z + size / 2 }, 0.06, 8),
      { a: { x: at.x, z: at.z }, b: { x: at.x + size, z: at.z + size } },
      { a: { x: at.x + size, z: at.z }, b: { x: at.x, z: at.z + size } },
    ],
  };
}

/** A bath. */
export function bath(at: Pt): Fitting {
  return {
    at,
    label: "BATH",
    lines: [
      ...box(at.x, at.z, at.x + 1.7, at.z + 0.7),
      ...box(at.x + 0.08, at.z + 0.08, at.x + 1.62, at.z + 0.62),
      ...circle({ x: at.x + 0.22, z: at.z + 0.35 }, 0.05, 8),
    ],
  };
}

/** A sink unit, as a kitchen plan draws it. */
export function sink(at: Pt): Fitting {
  return {
    at,
    label: "SINK",
    lines: [
      ...box(at.x, at.z, at.x + 1.0, at.z + 0.6),
      ...box(at.x + 0.08, at.z + 0.1, at.x + 0.48, at.z + 0.5),
      ...circle({ x: at.x + 0.28, z: at.z + 0.3 }, 0.04, 6),
    ],
  };
}

/**
 * A smoke or heat detector.
 *
 * Grade D1 LD3 is what the practice specifies, and the grade is
 * written beside the symbol because that is what gets checked.
 */
export function detector(at: Pt, kind: "smoke" | "heat"): Fitting {
  return {
    at,
    label: kind === "smoke" ? "SD - Grade D1 LD3" : "HD - Grade D1 LD3",
    lines: [
      ...circle(at, 0.16, 14),
      ...circle(at, 0.07, 8),
      ...(kind === "heat"
        ? [
            { a: { x: at.x - 0.11, z: at.z - 0.11 }, b: { x: at.x + 0.11, z: at.z + 0.11 } },
            { a: { x: at.x + 0.11, z: at.z - 0.11 }, b: { x: at.x - 0.11, z: at.z + 0.11 } },
          ]
        : []),
    ],
  };
}

/**
 * Mechanical extract, with its rate.
 *
 * The rates are the Part F minimums the practice works to: 15 l/s
 * in a bathroom, 30 l/s over a hob, 6 l/s in a WC. Writing the
 * number next to the symbol is the difference between a drawing
 * that can be inspected and one that cannot.
 */
export function extract(at: Pt, room: "kitchen" | "bathroom" | "wc" | "utility"): Fitting {
  const rate =
    room === "kitchen" ? 30 : room === "utility" ? 30 : room === "wc" ? 6 : 15;
  return {
    at,
    label: `Mechanical extract ${rate} l/s`,
    lines: [
      ...circle(at, 0.14, 12),
      { a: { x: at.x - 0.2, z: at.z }, b: { x: at.x + 0.2, z: at.z } },
      { a: { x: at.x, z: at.z - 0.2 }, b: { x: at.x, z: at.z + 0.2 } },
    ],
  };
}

/**
 * Fittings chosen from a room's name.
 *
 * The client's own drawing says "BATHROOM" and "KITCHEN/DINING";
 * that is enough to know a bathroom needs a WC, a basin, a bath and
 * an extract, and a kitchen needs a sink and a hob extract. Placed
 * against the longest wall of the room and marked indicative.
 */
export function fittingsForRoom(
  name: string,
  centre: Pt,
): Fitting[] {
  const n = name.toUpperCase();
  const out: Fitting[] = [];

  if (/BATH/.test(n)) {
    out.push(bath({ x: centre.x - 0.85, z: centre.z - 0.9 }));
    out.push(wc({ x: centre.x + 0.6, z: centre.z + 0.2 }));
    out.push(basin({ x: centre.x - 0.6, z: centre.z + 0.4 }));
    out.push(extract({ x: centre.x, z: centre.z }, "bathroom"));
  } else if (/\bWC\b|CLOAK|TOILET/.test(n)) {
    out.push(wc({ x: centre.x - 0.2, z: centre.z - 0.3 }));
    out.push(basin({ x: centre.x + 0.5, z: centre.z + 0.2 }));
    out.push(extract({ x: centre.x, z: centre.z + 0.6 }, "wc"));
  } else if (/ENSUITE|EN-SUITE|EN SUITE/.test(n)) {
    out.push(shower({ x: centre.x - 0.9, z: centre.z - 0.45 }));
    out.push(wc({ x: centre.x + 0.4, z: centre.z - 0.1 }));
    out.push(basin({ x: centre.x + 0.2, z: centre.z + 0.5 }));
    out.push(extract({ x: centre.x, z: centre.z }, "bathroom"));
  } else if (/KITCHEN|UTILITY/.test(n)) {
    out.push(sink({ x: centre.x - 0.5, z: centre.z - 0.3 }));
    out.push(extract({ x: centre.x + 0.8, z: centre.z }, "kitchen"));
  } else if (/HALL|LANDING/.test(n)) {
    out.push(detector(centre, "smoke"));
  }

  return out;
}

/**
 * The scale bar, as the gallery sheets draw it: alternating metre
 * divisions with the total written under it.
 */
export function scaleBar(at: Pt, metres = 10): { lines: FittingLine[]; texts: { at: Pt; text: string }[] } {
  const lines: FittingLine[] = [];
  const texts: { at: Pt; text: string }[] = [];
  lines.push({ a: at, b: { x: at.x + metres, z: at.z } });
  for (let m = 0; m <= metres; m += 1) {
    const tall = m % 5 === 0;
    lines.push({
      a: { x: at.x + m, z: at.z - (tall ? 0.22 : 0.12) },
      b: { x: at.x + m, z: at.z + (tall ? 0.22 : 0.12) },
    });
  }
  texts.push({ at: { x: at.x + metres / 2 - 0.6, z: at.z + 0.55 }, text: "SCALE" });
  texts.push({
    at: { x: at.x + metres / 2 - 0.5, z: at.z + 1.0 },
    text: `${metres * 1000}`,
  });
  return { lines, texts };
}

/**
 * The drainage schematic that sits in the corner of a regs sheet.
 *
 * Not to scale and not a survey: it shows which appliances connect
 * to the stack, where the vent goes and where the cleanouts are,
 * which is what Part H wants to see.
 */
export function drainageSchematic(at: Pt): { lines: FittingLine[]; texts: { at: Pt; text: string }[] } {
  const lines: FittingLine[] = [];
  const texts: { at: Pt; text: string }[] = [];
  const L = (x0: number, z0: number, x1: number, z1: number) =>
    lines.push({ a: { x: at.x + x0, z: at.z + z0 }, b: { x: at.x + x1, z: at.z + z1 } });

  // Stack, vented above the roof.
  L(3.2, 0, 3.2, -4.2);
  L(3.0, -4.2, 3.4, -4.2);
  texts.push({ at: { x: at.x + 3.5, z: at.z - 4.2 }, text: "Vent terminal 900 above any opening" });

  // Branches.
  for (const [z, label] of [
    [-0.8, "Sink 40 mm, 75 mm deep seal trap"],
    [-1.6, "WHB 32 mm"],
    [-2.4, "Shower 40 mm"],
    [-3.2, "WC 100 mm, 1:40 fall"],
  ] as [number, string][]) {
    L(0.4, z, 3.2, z);
    L(0.4, z, 0.4, z - 0.25);
    texts.push({ at: { x: at.x + 3.5, z: at.z + z }, text: label });
  }

  // Run to the chamber.
  L(3.2, 0, 5.4, 0);
  L(5.4, -0.35, 5.4, 0.35);
  L(5.0, -0.35, 5.8, -0.35);
  L(5.0, 0.35, 5.8, 0.35);
  texts.push({ at: { x: at.x + 5.9, z: at.z }, text: "Inspection chamber" });
  texts.push({
    at: { x: at.x, z: at.z + 1.0 },
    text: "DRAINAGE SCHEMATIC — not to scale. Falls 1:40 to 1:80, rodding access at every change of direction.",
  });

  return { lines, texts };
}
