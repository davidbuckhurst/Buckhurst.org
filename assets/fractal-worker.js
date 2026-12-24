// Works out pieces of a fractal, away from the page so that it stays smooth.
// fractal.js runs several of these at once and gives each a piece at a time.

// The equations, by the name a page gives as "equation". Each takes a point and the
// most steps to try. It gives the number of steps the point took to escape, with a
// fraction so that the colours run smoothly, or -1 if it never did.
const equations = {
  // z = z² + c, starting from 0.
  mandelbrot(cx, cy, limit) {
    // The two largest parts never escape, so skip the work there.
    const y2 = cy * cy, q = (cx - 0.25) ** 2 + y2;
    if (q * (q + cx - 0.25) <= 0.25 * y2 || (cx + 1) ** 2 + y2 <= 0.0625) return -1;
    let x = 0, y = 0, xx = 0, yy = 0, oldX = 0, oldY = 0, check = 8;
    for (let n = 0; n < limit; n++) {
      y = 2 * x * y + cy;
      x = xx - yy + cx;
      xx = x * x;
      yy = y * y;
      if (xx + yy > 65536) return smooth(n, xx + yy, 2);
      // Back where it was before: it is going round in circles.
      if (x === oldX && y === oldY) return -1;
      if (n === check) { oldX = x; oldY = y; check *= 2; }
    }
    return -1;
  },
};

// `size` is the distance from 0, squared, on escaping and `power` the equation's highest power.
const smooth = (n, size, power) => Math.max(0, n + 1 - Math.log(Math.log(size) / 2 / Math.log(2)) / Math.log(power));

// The colours, which repeat: how far round each one is, then red, green and blue.
const stops = [[0, 0, 7, 100], [0.16, 32, 107, 203], [0.42, 237, 255, 255], [0.6425, 255, 170, 0], [0.8575, 40, 8, 20], [1, 0, 7, 100]];
const COLOURS = 4096, colours = new Uint32Array(COLOURS);
const bytes = new Uint8ClampedArray(colours.buffer);
for (let i = 0; i < COLOURS; i++) {
  const at = i / COLOURS, next = stops.findIndex(s => s[0] > at), a = stops[next - 1], b = stops[next];
  const t = (at - a[0]) / (b[0] - a[0]), ease = t * t * (3 - 2 * t);
  for (let c = 0; c < 3; c++) bytes[i * 4 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * ease;
  bytes[i * 4 + 3] = 255;
}
const black = new Uint32Array(new Uint8Array([0, 0, 0, 255]).buffer)[0];

// A piece starts `left` and `top` dots from the middle of the picture, which is at x, y.
onmessage = ({ data: { job, piece, equation, x, y, step, limit } }) => {
  const { left, top, wide, high } = piece, steps = equations[equation];
  const dots = new Uint32Array(wide * high);
  for (let j = 0, i = 0; j < high; j++) {
    const cy = y - (top + j + 0.5) * step;
    for (let k = 0; k < wide; k++) {
      const n = steps(x + (left + k + 0.5) * step, cy, limit);
      dots[i++] = n < 0 ? black : colours[Math.floor(Math.sqrt(n) * 0.13 * COLOURS) % COLOURS];
    }
  }
  postMessage({ job, piece, dots: dots.buffer }, [dots.buffer]);
};
