// The marks a clerk makes with a quill. A broad nib held at a slant draws thick one way and thin the other, and no two
// strokes come out alike, so there are a few of each mark and every vote gets one by its place on the sheet.

const NIB = -0.72; // the slant of the nib, in radians

// A pen stroke as a filled outline: along a smooth line through the points, as wide as the nib is in that direction.
function stroke(points, wide, { thin = .22, lift = .16 } = {}) {
  const at = (i) => points[Math.max(0, Math.min(points.length - 1, i))], line = [];
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < 7; k++) {
    const t = k / 7, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    line.push([0, 1].map((j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
  }
  line.push(points.at(-1));
  const left = [], right = [];
  line.forEach(([x, y], i) => {
    const [ax, ay] = line[Math.max(0, i - 1)], [bx, by] = line[Math.min(line.length - 1, i + 1)], way = Math.atan2(by - ay, bx - ax), u = i / (line.length - 1);
    const press = Math.min(1, .55 + u / lift * .45, .3 + (1 - u) / lift * .7), w = wide * (thin + (1 - thin) * Math.abs(Math.sin(way - NIB))) * press / 2;
    left.push([x - Math.sin(way) * w, y + Math.cos(way) * w]); right.unshift([x + Math.sin(way) * w, y - Math.cos(way) * w]);
  });
  return `M${[...left, ...right].map((p) => p.map((v) => +v.toFixed(1)).join(' ')).join('L')}Z`;
}

let seed = 7;
const r = (k) => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - .5) * 2 * k; };
const near = (x, y, k = 1) => [x + r(k), y + r(k)];

const MARKS = {
  // a tick: a short press down, then a long flick up
  tick: () => stroke([near(4.5, 13, .8), near(7, 16, .6), near(9.6, 20, .6)], 3.5, { lift: .3 }) + stroke([near(9.4, 20.3, .3), near(13, 13, .8), near(20.5, 3.6, 1.1)], 3.1, { thin: .3 }),
  // a cross: one heavy stroke, one light
  cross: () => stroke([near(5, 4.5), near(11.5, 11.5, .8), near(19.5, 19.8)], 3.4) + stroke([near(19, 4.4), near(12.3, 12, .8), near(4.6, 19.6)], 3, { thin: .42 }),
  // round a name on the guard, not quite closed
  ring: () => { const a = -1.9 + r(.35), k = 5.95 + r(.2); return stroke(Array.from({ length: 11 }, (_, i) => { const t = a + i / 10 * k, w = 1 + (i / 10 - .5) * .10; return near(12 + Math.cos(t) * 11 * w, 12 + Math.sin(t) * 10.6 * w, .25); }), 1.7, { thin: .45, lift: .1 }); },
  // under whoever was leading
  line: () => stroke([near(2, 2.6, .5), near(8, 1.8, .4), near(16, 2.4, .4), near(22.5, 1.6, .5)], 2.2, { thin: .5 }),
  // where the incense hid a vote: a blot
  blot: () => { const n = 14, p = Array.from({ length: n }, (_, i) => { const t = i / n * 6.283, k = 5.4 + r(1.5); return [12 + Math.cos(t) * k, 12 + Math.sin(t) * k * .9]; }); return `M${p.map((q, i) => { const o = p[(i + 1) % n]; return `${i ? '' : `${((q[0] + p[n - 1][0]) / 2).toFixed(1)} ${((q[1] + p[n - 1][1]) / 2).toFixed(1)}`}Q${q[0].toFixed(1)} ${q[1].toFixed(1)} ${((q[0] + o[0]) / 2).toFixed(1)} ${((q[1] + o[1]) / 2).toFixed(1)}`; }).join('')}Z` + `M${(18.5 + r(1)).toFixed(1)} ${(5 + r(1)).toFixed(1)}a1.1 1 0 1 0 .1 0Z`; },
};
const HANDS = 5; // how many of each

// Everything is drawn once, out of sight, and every mark on a page points at one of these.
export function pots() {
  const el = document.createElement('div'); el.hidden = true;
  el.innerHTML = `<svg>${Object.entries(MARKS).flatMap(([k, draw]) => Array.from({ length: HANDS }, (_, i) => `<symbol id="ink-${k}${i}" viewBox="0 0 24 ${k === 'line' ? 4 : 24}" preserveAspectRatio="${k === 'line' ? 'none' : 'xMidYMid'}"><path d="${draw()}"/></symbol>`)).join('')}</svg>`;
  document.body.append(el);
}
export const ink = (kind, n = 0, cls = '') => `<svg class="ink ${kind} ${cls}" aria-hidden="true"><use href="#ink-${kind}${Math.abs(n * 7 + 3) % HANDS}"/></svg>`;
