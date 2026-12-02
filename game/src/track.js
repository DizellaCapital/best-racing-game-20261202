// VOLCANO RUSH — track.js
// One job: the closed-loop track geometry — centerline sampling, progress,
// off-track / lava tests, checkpoints and the finish line.
import { CONFIG } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor() {
    const pts = CONFIG.track.points;
    this.samples = [];
    const n = pts.length;
    const steps = 24;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      for (let s = 0; s < steps; s++) {
        this.samples.push(catmullRom(p0, p1, p2, p3, s / steps));
      }
    }
    // Cumulative length + tangent per sample.
    this.length = 0;
    this.cum = [];
    for (let i = 0; i < this.samples.length; i++) {
      const a = this.samples[i], b = this.samples[(i + 1) % this.samples.length];
      this.length += Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.cum.push(this.length);
    }
    // Volcano crater: the infield circle cars must not cross fast.
    this.crater = { x: 1330, y: 830, r: 330 };
    // Checkpoints at 25/50/75% of lap length (fractional progress).
    this.checkpoints = [0.25, 0.5, 0.75];
  }

  // Nearest sample to (x, y): returns {index, dist, progress 0..1, point, angle}.
  nearest(x, y) {
    let best = 0, bestD = Infinity;
    // Coarse pass every 8th sample, then refine around the winner.
    for (let i = 0; i < this.samples.length; i += 8) {
      const p = this.samples[i];
      const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    for (let k = -8; k <= 8; k++) {
      const i = (best + k + this.samples.length) % this.samples.length;
      const p = this.samples[i];
      const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    const p = this.samples[best];
    const q = this.samples[(best + 1) % this.samples.length];
    // Distance along the loop UP TO this sample (cum[i] already includes the
    // segment leaving sample i, so cum[last] is the full length — using it
    // would report progress 1.0 and break the lap-crossing test).
    const distUpTo = best === 0 ? 0 : this.cum[best - 1];
    return {
      index: best,
      dist: Math.sqrt(bestD),
      progress: distUpTo / this.length,
      point: p,
      angle: Math.atan2(q[1] - p[1], q[0] - p[0]),
    };
  }

  pointAt(progress) {
    const target = ((progress % 1) + 1) % 1 * this.length;
    let lo = 0, hi = this.cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] < target) lo = mid + 1; else hi = mid;
    }
    const i = lo % this.samples.length;
    const p = this.samples[i];
    const q = this.samples[(i + 1) % this.samples.length];
    return { x: p[0], y: p[1], angle: Math.atan2(q[1] - p[1], q[0] - p[0]) };
  }

  // 0 = on asphalt, 1 = off-track ash, 2 = lava (crater + outer rim).
  surfaceAt(x, y) {
    const near = this.nearest(x, y);
    const half = CONFIG.track.width / 2;
    if (near.dist > half + 26) {
      const dc = Math.hypot(x - this.crater.x, y - this.crater.y);
      if (dc < this.crater.r) return 2;
      // Outer rim: beyond the track, far from the centre, is lava rock too.
      if (x < 90 || x > CONFIG.world.w - 90 || y < 90 || y > CONFIG.world.h - 90) return 2;
      return 1;
    }
    return 0;
  }

  // Total turn (radians) the track makes over the next `meters` of road.
  // Hairpin ~0.5 rad, sweeper ~0.1 rad — used to place curbs and brake AI.
  curvatureAhead(progress, meters) {
    const a0 = this.pointAt(progress).angle;
    const a1 = this.pointAt(progress + meters / this.length).angle;
    let d = a1 - a0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return Math.abs(d);
  }
}
