// Works out pieces of a fractal, away from the page so that it stays smooth.
// fractal.js runs several of these at once and gives each a piece at a time.

// The equations, by the name a page gives as "equation". Each takes a point and the
// most steps to try. It gives the number of steps the point took to escape, with a
// fraction so that the colours run smoothly, or -1 if it never did.
const JULIA = [-0.8, 0.156];
const ANSWER = 1e6, ANSWERS = [[1, 0], [-0.5, Math.sqrt(3) / 2], [-0.5, -Math.sqrt(3) / 2]];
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
  // The same, but starting from the point, with one c for the whole picture.
  julia(x, y, limit) {
    for (let n = 0; n < limit; n++) {
      const xx = x * x, yy = y * y;
      y = 2 * x * y + JULIA[1];
      x = xx - yy + JULIA[0];
      const size = x * x + y * y;
      if (size > 65536) return smooth(n, size, 2);
    }
    return -1;
  },
  // Mandelbrot with x and y made positive at each step. Always drawn with y downwards, or the ship is upside down.
  'burning-ship'(cx, cy, limit) {
    let x = 0, y = 0;
    for (let n = 0; n < limit; n++) {
      const xx = x * x, yy = y * y;
      y = 2 * Math.abs(x * y) - cy;
      x = xx - yy + cx;
      const size = x * x + y * y;
      if (size > 65536) return smooth(n, size, 2);
    }
    return -1;
  },
  // Newton's way of solving z³ = 1, which has three answers: z = z - (z³ - 1) / 3z². These points don't
  // escape but settle on an answer, so this gives which one (0, 1 or 2) times ANSWER, plus the steps.
  newton(x, y, limit) {
    for (let n = 0; n < limit; n++) {
      const xx = x * x - y * y, yy = 2 * x * y, size = 3 * (xx * xx + yy * yy);
      if (!size) return -1;
      // z³ = 1 rearranged: two thirds of z, plus a third of 1 / z².
      x = (2 * x) / 3 + xx / size;
      y = (2 * y) / 3 - yy / size;
      for (let i = 0; i < 3; i++) {
        const away = (x - ANSWERS[i][0]) ** 2 + (y - ANSWERS[i][1]) ** 2;
        if (away < 1e-6) return i * ANSWER + n + 1 - Math.log2(Math.log(Math.max(away, 1e-300)) / Math.log(1e-6));
      }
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
const colour = (r, g, b) => new Uint32Array(new Uint8ClampedArray([r, g, b, 255]).buffer)[0];
const black = colour(0, 0, 0);
const escaping = n => colours[Math.floor(Math.sqrt(n) * 0.13 * COLOURS) % COLOURS];
// Newton has a colour for each answer, darker and lighter by the number of steps.
const answers = [[255, 176, 32], [40, 116, 214], [196, 44, 66]].map(c => Array.from({ length: 1024 }, (_, i) => {
  const light = 0.5 + 0.5 * Math.cos(i / 1024 * 2 * Math.PI), pale = 0.45 * light ** 3;
  return colour(...c.map(v => (v * (0.22 + 0.78 * light)) * (1 - pale) + 255 * pale));
}));
const settling = n => answers[Math.floor(n / ANSWER)][Math.floor((n % ANSWER) / 9 * 1024) & 1023];

// Deep in, neighbouring dots are closer together than the browser's ordinary numbers can
// tell apart. So one point is followed exactly, with as many digits as it takes, and each
// dot only as its tiny distance from that one, which ordinary numbers hold well.

// A whole number standing for itself divided by 2 to the power `bits`, as an ordinary number.
const plain = (whole, bits) => {
  const spare = Math.max(0, bits - 900), half = (bits - spare) >> 1;
  return Number(whole >> BigInt(spare)) * 2 ** -half * 2 ** -(bits - spare - half);
};

// Where a point goes from x, y, step by step until it escapes: x and y in turn.
const trail = (x, y, cx, cy, bits, limit, folded) => {
  const path = [plain(x, bits), plain(y, bits)], all = BigInt(bits), less = BigInt(bits - 1);
  for (let n = 0; n < limit; n++) {
    const xx = (x * x) >> all, yy = (y * y) >> all, xy = (x * y) >> less;
    y = (folded && xy < 0n ? -xy : xy) + cy;
    x = xx - yy + cx;
    const px = plain(x, bits), py = plain(y, bits);
    path.push(px, py);
    if (px * px + py * py > 65536) break;
  }
  return new Float64Array(path);
};
// The paths to keep near to: one to set out along, and one from 0 to change to.
const follow = {
  mandelbrot: (x, y, bits, limit) => [trail(0n, 0n, x, y, bits, limit)],
  julia(x, y, bits, limit) {
    const [cx, cy] = JULIA.map(c => BigInt(c * 2 ** 60) << BigInt(bits - 60));
    return [trail(x, y, cx, cy, bits, limit), trail(0n, 0n, cx, cy, bits, limit)];
  },
  'burning-ship': (x, y, bits, limit) => [trail(0n, 0n, x, -y, bits, limit, true)],
};

// Shortcuts along a path. While a dot is close enough to it, 4, 8, 16 or more steps come
// to one multiplication: new distance = a * distance + b * the dot's distance at the
// start, which is at most `reach`. Each entry is a and b (x and y of each), then how
// close the dot has to be.
const FEWEST = 2, CLOSE = 2 ** -48;   // 2 to the power 2, so 4 steps
const shortcuts = (path, reach) => {
  const steps = path.length / 2 - 2, levels = [];
  let below = new Float64Array(Math.max(0, steps) * 5);
  for (let k = 0; k < steps; k++) {
    const x = 2 * path[2 * k + 2], y = 2 * path[2 * k + 3];
    below.set([x, y, 1, 0, CLOSE * Math.hypot(x, y)], k * 5);
  }
  for (let level = 1; steps >> level > 0; level++) {
    const here = new Float64Array((steps >> level) * 5);
    for (let i = 0; i < here.length; i += 5) {
      const [ax, ay, bx, by, r, cx, cy, dx, dy, s] = below.subarray(i * 2, i * 2 + 10);
      const to = [cx * ax - cy * ay, cx * ay + cy * ax, cx * bx - cy * by + dx, cx * by + cy * bx + dy];
      const close = Math.min(r, (s - Math.hypot(bx, by) * reach) / Math.hypot(ax, ay));
      // Never close enough, if the numbers have grown too large to hold.
      here.set([...to, close > 0 && to.every(isFinite) ? close : 0], i);
    }
    if (level >= FEWEST) levels[level] = here;
    below = here;
  }
  return levels;
};

// z = z² + c for a dot that sets out x, y from the path and whose c is cx, cy from the path's.
const squares = (x, y, cx, cy, limit, routes) => {
  let { path, levels } = routes[0], end = path.length / 2 - 1, m = 0, n = 0;
  const home = routes[routes.length - 1];
  while (n < limit) {
    let jump = 0, entry = 0;
    const k = m - 1, away = Math.abs(x) + Math.abs(y);
    for (let level = FEWEST; m && level < levels.length && !(k & ((1 << level) - 1)); level++) {
      const at = (k >> level) * 5;
      if (!(away < levels[level][at + 4]) || n + (1 << level) > limit) break;
      jump = level;
      entry = at;
    }
    if (jump) {
      const s = levels[jump], old = x;
      x = s[entry] * old - s[entry + 1] * y + s[entry + 2] * cx - s[entry + 3] * cy;
      y = s[entry] * y + s[entry + 1] * old + s[entry + 2] * cy + s[entry + 3] * cx;
      m += 1 << jump;
      n += 1 << jump;
    } else {
      const a = 2 * path[2 * m] + x, b = 2 * path[2 * m + 1] + y, old = x;
      x = a * old - b * y + cx;
      y = a * y + b * old + cy;
      m++;
      n++;
    }
    const wx = path[2 * m] + x, wy = path[2 * m + 1] + y, size = wx * wx + wy * wy;
    if (size > 65536) return smooth(n - 1, size, 2);
    // Nearer to 0 than to the path, or at its end: go on along the path from 0.
    if (m === end || Math.abs(wx) + Math.abs(wy) < Math.abs(x) + Math.abs(y)) {
      x = wx;
      y = wy;
      m = 0;
      ({ path, levels } = home);
      end = path.length / 2 - 1;
    }
  }
  return -1;
};
// How much |a + b| is more than |a|, without losing a small b.
const folding = (a, b) => a >= 0 ? (a + b >= 0 ? b : -b - 2 * a) : (a + b > 0 ? b + 2 * a : -b);
// The equations above, for x and y measured from the exact point.
const near = {
  mandelbrot: (x, y, limit, routes) => squares(0, 0, x, y, limit, routes),
  julia: (x, y, limit, routes) => squares(x, y, 0, 0, limit, routes),
  'burning-ship'(cx, cy, limit, [{ path }]) {
    const end = path.length / 2 - 1;
    let x = 0, y = 0, m = 0;
    for (let n = 0; n < limit; n++) {
      const px = path[2 * m], py = path[2 * m + 1], old = x;
      x = (2 * px + x) * x - (2 * py + y) * y + cx;
      y = 2 * folding(px * py, px * y + py * old + old * y) - cy;
      m++;
      const wx = path[2 * m] + x, wy = path[2 * m + 1] + y, size = wx * wx + wy * wy;
      if (size > 65536) return smooth(n, size, 2);
      if (m === end || Math.abs(wx) + Math.abs(wy) < Math.abs(x) + Math.abs(y)) { x = wx; y = wy; m = 0; }
    }
    return -1;
  },
};

// A piece starts `left` and `top` dots from the middle of the picture, which is at x, y.
// Deep in, x and y are instead how far the middle is from the exact point, whose paths
// come with the first piece that needs them.
let routes = null;
const draw = ({ job, piece, equation, x, y, step, limit, deep, paths, reach }) => {
  // One c for the whole picture means no distance to allow for. The ship's folds rule out shortcuts.
  if (paths) routes = paths.map(path => ({ path, levels: equation === 'burning-ship' ? [] : shortcuts(path, equation === 'julia' ? 0 : reach) }));
  const { left, top, wide, high } = piece, steps = (deep ? near : equations)[equation];
  const shade = equation === 'newton' ? settling : escaping;
  const dots = new Uint32Array(wide * high);
  for (let j = 0, i = 0; j < high; j++) {
    const cy = y - (top + j + 0.5) * step;
    for (let k = 0; k < wide; k++) {
      const n = steps(x + (left + k + 0.5) * step, cy, limit, routes);
      dots[i++] = n < 0 ? black : shade(n);
    }
  }
  postMessage({ job, piece, dots: dots.buffer }, [dots.buffer]);
};
onmessage = ({ data }) => {
  if (!data.exact) return draw(data);
  const { x, y, bits, limit } = data.exact, paths = follow[data.equation](x, y, bits, limit);
  postMessage({ paths }, paths.map(path => path.buffer));
};
