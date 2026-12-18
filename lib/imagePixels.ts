import type { RasterImage } from "@tm-designs/measure-core";

/**
 * The pixels behind an <img>, at the size the file actually is.
 *
 * The tracer works in image pixels, and the picture on the page
 * is whatever width the layout gave it. Reading `naturalWidth`
 * rather than the laid-out size is the difference between a box
 * drawn round the porch and a box drawn somewhere near it.
 */
export async function imagePixels(src: string): Promise<RasterImage> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error("the underlay could not be read back"));
    img.src = src;
  });
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no canvas to read the underlay with");
  /* A PDF page is transparent. Left alone, every clear pixel
     reads as black and the whole sheet traces as one blob. */
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: d.width, height: d.height, data: d.data };
}
