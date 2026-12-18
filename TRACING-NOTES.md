# Tracing a drawing that is pixels

Three routes get geometry out of a client's file, and picking the
wrong one wastes an afternoon.

| What arrived | Route | What you get |
|---|---|---|
| Vector PDF, printed from CAD | `pdfToDxf` | **Exact.** The lines come out of the file that drew them. |
| Raster PDF, scan, photographed sheet | `rasterTrace` | A draft. Every line lands within a pixel or two. |
| Photograph of a building | generate from a `Facade` | Proportion only, corrected by eye. |

Only the first is a conversion. The other two are careful
guesses, and the DXF they produce looks exactly like surveyed
geometry once it is open in CAD — which is why every traced file
carries a `DRAFT TRACE` note as a TEXT entity. The note travels
with the drawing; a filename does not.

## Why a floor plan traces and a photograph does not

Walls on a plan are the only thing that is both **dark** and
**big**. Threshold on the first, filter components on the second,
and the room labels, the furniture, the stair treads and the
heart icon all fall away without anyone deciding what they were.

On an **elevation** that rule weakens: every line is one or two
pixels wide, so only *length* separates a line from a speck.
`minSpanPx` exists for that.

## The lesson from Hill Farm

One A1 sheet needed three different settings, and the reason is
worth keeping because it is counter-intuitive.

**The lean-to roof was missing.** The obvious diagnosis was that
the line is lighter than the rest of the drawing. It is not —
sampling it gave a minimum luminance of 1, *darker* than the main
wall outline at 26. It is a **hairline**: its pixels straddle the
threshold, so the boundary walk broke it into specks, and the
size filter that removes room labels then removed the roof.

> **The enemy on an elevation is the size filter, not the darkness.**

**The porch gable came back garbled.** It is a shaded grey mass
with white timber framing inside it. At the sheet's threshold the
grey read as background and only its edge specks survived. Taking
the grey as *solid* turns the framing into clean holes and the
gable into one closed outline.

**What would not resolve, at any setting:** the diamond window in
that gable. Its white interior is continuous with the white
braces either side, so every threshold traces the lot as one
shape. That went on the redraw list rather than being attempted
again, and shaded colour renders (Hill Farm elevations 5–7) are
the same case at sheet scale.

## The presets

In `rasterTrace.ts` as `TRACE_PRESETS`. The numbers are not
guesses; each was arrived at on a real sheet.

| Preset | darkness | minArea | minSpan | For |
|---|---|---|---|---|
| `sheet` | 128 | 30 | 20 | The whole-sheet default |
| `hairline` | 175 | 8 | 10 | Thin roof lines, cills |
| `shaded` | 200 | 12 | 6 | Grey panels with framing in them |

## Two mistakes that hide

Both are invisible in the output, and both have tests.

1. **A region spliced back flipped.** `traceWalls` counts y up
   from the bottom of whatever it was handed, so a crop returns
   in the crop's own frame. Put back wrong, the drawing still
   looks like a drawing.
2. **A re-trace doubling every line.** A region finds everything
   in its box, most of which the first pass already had. Two
   coincident lines in CAD are worse than a missing one — they
   look like one until something snaps to the wrong one.
   `mergeSegments` drops them on the way in.

## Doing it by hand

`reference/hf-final.mjs` is the Hill Farm pass, kept as it ran.
The dashboard does the same thing from a dragged box; the script
is there for the cases that want a box typed in rather than
drawn, and as the worked example behind the table above.
