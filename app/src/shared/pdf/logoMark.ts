// The Maruti "M" mark (dot, diagonal bar, upright bar) drawn as vectors,
// so it is sharp at any size and needs no image file (works offline).
// Same geometry as public/icons/logo-mark.svg (512 × 512 box).
import { LineCapStyle, rgb, type PDFPage } from "pdf-lib";

const BRAND = rgb(0.118, 0.227, 0.541); // #1E3A8A

/** Draw the mark with its top-left corner at (x, top), `size` points wide and high */
export function drawLogoMark(page: PDFPage, x: number, top: number, size: number, color = BRAND) {
  // the shapes sit inside x 86–428, y 116–398 of the 512 box: crop to that area
  const minX = 86, minY = 116, box = 342;
  const k = size / box;
  const P = (px: number, py: number) => ({ x: x + (px - minX) * k, y: top - (py - minY) * k });
  const thickness = 104 * k;
  page.drawLine({ start: P(138, 168), end: P(256, 252), thickness, color, lineCap: LineCapStyle.Round });
  page.drawLine({ start: P(376, 168), end: P(376, 346), thickness, color, lineCap: LineCapStyle.Round });
  const dot = P(138, 346);
  page.drawCircle({ x: dot.x, y: dot.y, size: 52 * k, color });
}
