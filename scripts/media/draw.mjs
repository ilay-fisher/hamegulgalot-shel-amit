// Turns outlines into one-byte-per-pixel masks: smooth filled curves and the rim of one roll.
import sharp from 'sharp';

const round = (v) => Math.round(v * 10) / 10;

/** A closed Catmull-Rom curve through the points, as an SVG path. */
function curve(points) {
  const at = (i) => points[(i + points.length) % points.length];
  const segments = points.map((p1, i) => {
    const [p0, p2, p3] = [at(i - 1), at(i + 1), at(i + 2)];
    const c1 = p1.map((v, k) => round(v + (p2[k] - p0[k]) / 6));
    const c2 = p2.map((v, k) => round(v - (p3[k] - p1[k]) / 6));
    return `C${c1} ${c2} ${p2.map(round)}`;
  });
  return `M${points[0].map(round)}${segments.join('')}Z`;
}

/** The outlines filled white on black, softened by `blur`. */
export async function draw(outlines, [width, height], blur) {
  const body = outlines.map((points) => `<path d="${curve(points)}" fill="#fff"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#000"/>${body}</svg>`;
  return sharp(Buffer.from(svg)).removeAlpha().blur(blur).toColourspace('b-w').raw().toBuffer();
}

/** The band just inside roll `n`, leaving out what another roll covers. */
export async function rim(outlines, n, size) {
  const [fill, deep, others] = await Promise.all([
    draw([outlines[n]], size, 0.3),
    draw([outlines[n]], size, 2.5),
    draw(outlines.filter((_, i) => i !== n), size, 0.3),
  ]);
  return fill.map((v, i) => (v > 200 && deep[i] < 250 && others[i] < 10 ? 255 : 0));
}
