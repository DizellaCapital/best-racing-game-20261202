// VOLCANO RUSH — render.js
// One job: everything the eye sees — the volcano, the track, the cars, the
// particles and the HUD. All art is drawn by this file; there are no images.
import { CONFIG } from './config.js';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = canvas.width; this.H = canvas.height;
    this.bg = this.paintBackground();
  }

  paintBackground() {
    const c = document.createElement('canvas');
    c.width = CONFIG.world.w; c.height = CONFIG.world.h;
    const g = c.getContext('2d');
    const rnd = mulberry(1337);
    // Ash field: dark charcoal with warm speckles.
    g.fillStyle = '#1b1512';
    g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 5200; i++) {
      const v = rnd();
      g.fillStyle = v < 0.5 ? 'rgba(255,120,40,0.05)' : 'rgba(255,255,255,0.045)';
      g.fillRect(rnd() * c.width, rnd() * c.height, 2 + rnd() * 3, 2 + rnd() * 3);
    }
    // Lava cracks glowing across the ash.
    for (let i = 0; i < 26; i++) {
      let x = rnd() * c.width, y = rnd() * c.height;
      g.strokeStyle = 'rgba(255,90,20,0.35)';
      g.lineWidth = 1 + rnd() * 2;
      g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 7; s++) {
        x += (rnd() - 0.5) * 260; y += (rnd() - 0.5) * 260;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    return c;
  }

  // Camera: follow the player with lookahead; zoom per shot.
  // Clamped so the view never leaves the world (no black void at edges).
  cameraFor(player, zoom) {
    const look = CONFIG.camera.lookahead;
    const cx = player.x + Math.cos(player.angle) * player.speed * look * 0.35;
    const cy = player.y + Math.sin(player.angle) * player.speed * look * 0.35;
    const vw = this.W / zoom, vh = this.H / zoom;
    const x = Math.max(vw / 2, Math.min(CONFIG.world.w - vw / 2, cx));
    const y = Math.max(vh / 2, Math.min(CONFIG.world.h - vh / 2, cy));
    return { x, y, zoom };
  }

  draw(state, dt) {
    const g = this.ctx;
    const { player, cars, track, particles, skids, phase, countdown, results } = state;
    const zoom = state.zoom || CONFIG.camera.zoom;
    const cam = this.cameraFor(player, zoom);
    g.save();
    g.clearRect(0, 0, this.W, this.H);
    g.fillStyle = '#120d0b';
    g.fillRect(0, 0, this.W, this.H);
    // World transform.
    g.translate(this.W / 2, this.H / 2);
    g.scale(cam.zoom, cam.zoom);
    g.translate(-cam.x, -cam.y);

    g.drawImage(this.bg, 0, 0);
    this.drawCrater(g, track);
    this.drawTrack(g, track);
    this.drawSkids(g, skids);
    for (const car of cars) this.drawCar(g, car);
    this.drawParticles(g, particles);
    g.restore();

    // Screen-space overlays: speed lines, HUD, countdown, banners.
    if (phase === 'race' && player.speedKmh() > 165) this.drawSpeedLines(g, player);
    this.drawHud(g, state);
    if (phase === 'countdown') this.drawCountdown(g, countdown);
    if (phase === 'menu') this.drawMenu(g, state);
    if (phase === 'finish') this.drawFinish(g, results);
  }

  drawCrater(g, track) {
    const c = track.crater;
    const grad = g.createRadialGradient(c.x, c.y, 40, c.x, c.y, c.r);
    grad.addColorStop(0, '#ffd23e');
    grad.addColorStop(0.45, '#ff7a1a');
    grad.addColorStop(0.8, '#c22e05');
    grad.addColorStop(1, '#5c1502');
    g.fillStyle = grad;
    g.beginPath(); g.arc(c.x, c.y, c.r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,190,80,0.8)';
    g.lineWidth = 5;
    g.beginPath(); g.arc(c.x, c.y, c.r, 0, Math.PI * 2); g.stroke();
    // Rocky rim.
    g.strokeStyle = '#3a2a22';
    g.lineWidth = 16;
    g.beginPath(); g.arc(c.x, c.y, c.r + 10, 0, Math.PI * 2); g.stroke();
  }

  drawTrack(g, track) {
    const pts = track.samples;
    const half = CONFIG.track.width / 2;
    const edge = (offset) => {
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[(i + 1) % pts.length];
        const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
        out.push([p[0] + -Math.sin(a) * offset, p[1] + Math.cos(a) * offset]);
      }
      return out;
    };
    // Asphalt band: outer edge forward, inner edge backward, one fill.
    const outer = edge(half), inner = edge(-half);
    g.beginPath();
    outer.forEach((p, i) => { if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); });
    for (let i = inner.length - 1; i >= 0; i--) g.lineTo(inner[i][0], inner[i][1]);
    g.closePath();
    g.fillStyle = '#33302e';
    g.fill();
    // Red/white curbs along both edges, only near corners (curvature).
    g.lineWidth = 10;
    for (let i = 0; i < pts.length; i += 3) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const turn = Math.abs(track.curvatureAhead(i / pts.length, 140));
      if (turn < 0.35) continue;
      for (const side of [-1, 1]) {
        const nx = -Math.sin(a) * side, ny = Math.cos(a) * side;
        g.strokeStyle = (Math.floor(i / 3) % 2 === 0) ? '#e8e8e8' : '#d21f26';
        g.beginPath();
        g.moveTo(p[0] + nx * (half - 4), p[1] + ny * (half - 4));
        g.lineTo(q[0] + nx * (half - 4), q[1] + ny * (half - 4));
        g.stroke();
      }
    }
    // Centre dashes.
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 4;
    g.setLineDash([26, 34]);
    g.beginPath();
    pts.forEach((p, i) => { if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); });
    g.closePath(); g.stroke();
    g.setLineDash([]);
    // Edge lines.
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 3;
    for (const side of [-1, 1]) {
      g.beginPath();
      for (let i = 0; i <= pts.length; i++) {
        const p = pts[i % pts.length];
        const q = pts[(i + 1) % pts.length];
        const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
        const x = p[0] + -Math.sin(a) * side * (half - 8);
        const y = p[1] + Math.cos(a) * side * (half - 8);
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath(); g.stroke();
    }
    this.drawFinishLine(g, track);
  }

  drawFinishLine(g, track) {
    const p = track.pointAt(0);
    const a = p.angle;
    const nx = -Math.sin(a), ny = Math.cos(a);
    const half = CONFIG.track.width / 2;
    const cells = 8, rows = 2, cw = (half * 2) / cells, ch = 13;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cells; c++) {
        const on = (r + c) % 2 === 0;
        g.fillStyle = on ? '#f5f5f5' : '#111111';
        const lx = p.x + nx * (-half + c * cw) - Math.cos(a) * (r * ch);
        const ly = p.y + ny * (-half + c * cw) - Math.sin(a) * (r * ch);
        g.save();
        g.translate(lx, ly); g.rotate(a);
        g.fillRect(0, 0, cw, ch);
        g.restore();
      }
    }
  }

  drawSkids(g, skids) {
    g.strokeStyle = 'rgba(12,10,10,0.55)';
    g.lineCap = 'round';
    for (const s of skids) {
      g.lineWidth = 5;
      g.globalAlpha = Math.max(0, s.life / s.max);
      g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke();
    }
    g.globalAlpha = 1;
  }

  drawCar(g, car) {
    g.save();
    g.translate(car.x, car.y);
    g.rotate(car.angle);
    // Shadow.
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath(); g.ellipse(3, 5, 26, 15, 0, 0, Math.PI * 2); g.fill();
    // Body: long nose, tapered tail — a silhouette you can tell apart.
    g.fillStyle = car.color;
    g.beginPath();
    g.moveTo(26, 0);
    g.lineTo(16, -11); g.lineTo(-14, -13); g.lineTo(-24, -9);
    g.lineTo(-24, 9); g.lineTo(-14, 13); g.lineTo(16, 11);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 2; g.stroke();
    // Racing stripe.
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillRect(-6, -3.5, 26, 7);
    // Cockpit + windshield.
    g.fillStyle = '#101418';
    g.beginPath(); g.ellipse(2, 0, 9, 7, 0, 0, Math.PI * 2); g.fill();
    // Spoiler.
    g.fillStyle = 'rgba(0,0,0,0.65)';
    g.fillRect(-26, -13, 5, 26);
    // Wheels.
    g.fillStyle = '#0a0a0a';
    for (const [wx, wy] of [[15, -13], [15, 13], [-15, -13], [-15, 13]]) {
      g.fillRect(wx - 5, wy - 3, 10, 6);
    }
    // Headlight glow when fast.
    if (Math.abs(car.speed) > 420) {
      const grad = g.createLinearGradient(26, 0, 120, 0);
      grad.addColorStop(0, 'rgba(255,240,170,0.35)');
      grad.addColorStop(1, 'rgba(255,240,170,0)');
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(26, -8); g.lineTo(120, -26); g.lineTo(120, 26); g.lineTo(26, 8); g.closePath(); g.fill();
    }
    g.restore();
    // Name tag above AI cars.
    if (!car.isPlayer) {
      g.save();
      g.translate(car.x, car.y - 34);
      g.font = 'bold 13px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = 'rgba(0,0,0,0.6)';
      const w = g.measureText(car.name).width + 12;
      g.fillRect(-w / 2, -11, w, 17);
      g.fillStyle = '#fff';
      g.fillText(car.name, 0, 2);
      g.restore();
    }
  }

  drawParticles(g, particles) {
    for (const p of particles) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'spark') {
        g.fillStyle = `rgba(255,${140 + Math.floor(80 * a)},30,${a})`;
        g.fillRect(p.x - 2, p.y - 2, 4, 4);
      } else {
        g.fillStyle = `rgba(160,140,120,${a * 0.4})`;
        g.beginPath(); g.arc(p.x, p.y, 3 + (1 - a) * 9, 0, Math.PI * 2); g.fill();
      }
    }
  }

  drawSpeedLines(g, player) {
    const n = 10;
    g.strokeStyle = 'rgba(255,255,255,0.20)';
    g.lineWidth = 2;
    const cx = this.W / 2, cy = this.H / 2;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r0 = 260 + Math.random() * 120;
      const r1 = r0 + 60 + Math.random() * 90;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      g.stroke();
    }
  }

  panel(g, x, y, w, h) {
    g.fillStyle = 'rgba(10,8,8,0.72)';
    g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.lineWidth = 1.5; g.stroke();
  }

  drawHud(g, state) {
    const { player, position, raceTime, lapTimes } = state;
    if (state.phase === 'menu') return;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    // Top-left: position + lap.
    this.panel(g, 16, 14, 218, 92);
    g.font = '900 44px system-ui, sans-serif';
    g.fillStyle = '#ffd23e';
    const pos = position || 1;
    const suffix = pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th';
    g.fillText(`${pos}${suffix}`, 30, 60);
    g.font = 'bold 24px system-ui, sans-serif';
    g.fillStyle = '#fff';
    g.fillText(`LAP ${Math.min(player.lap + 1, CONFIG.race.laps)}/${CONFIG.race.laps}`, 30, 92);
    // Top-right: speed.
    this.panel(g, this.W - 234, 14, 218, 92);
    g.font = '900 44px system-ui, sans-serif';
    g.fillStyle = '#fff';
    g.textAlign = 'right';
    g.fillText(`${player.speedKmh()}`, this.W - 108, 60);
    g.font = 'bold 18px system-ui, sans-serif';
    g.fillStyle = '#ffb347';
    g.fillText('km/h', this.W - 30, 60);
    g.font = 'bold 20px system-ui, sans-serif';
    g.fillStyle = '#ddd';
    g.fillText(fmtTime(raceTime), this.W - 30, 92);
    g.textAlign = 'left';
    // Bottom: race progress strip with a dot per car.
    const bw = 420, bx = (this.W - bw) / 2, by = this.H - 34;
    this.panel(g, bx - 12, by - 12, bw + 24, 34);
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.fillRect(bx, by, bw, 5);
    for (const car of state.cars) {
      const fx = bx + (car.totalProgress / CONFIG.race.laps) * bw;
      g.fillStyle = car.color;
      g.beginPath(); g.arc(Math.max(bx, Math.min(bx + bw, fx)), by + 2, car.isPlayer ? 7 : 5, 0, Math.PI * 2); g.fill();
      if (car.isPlayer) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    }
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillStyle = '#ccc';
    g.fillText('RACE PROGRESS', bx, by - 18);
    // Lap times, small, bottom-left. Shown laps are numbered from the
    // first completed lap (lap 1), not from zero.
    if (lapTimes && lapTimes.length) {
      const shown = lapTimes.slice(-2);
      const firstLap = lapTimes.length - shown.length + 1;
      g.font = 'bold 16px system-ui, sans-serif';
      g.fillStyle = '#eee';
      shown.forEach((t, i) => {
        g.fillText(`LAP ${firstLap + i}  ${fmtTime(t)}`, 18, this.H - 52 + i * 20);
      });
    }
    // Warnings.
    if (state.wrongWay) {
      g.font = '900 34px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#ff4040';
      g.fillText('⚠ WRONG WAY', this.W / 2, 150);
      g.textAlign = 'left';
    }
    if (player.onLava) {
      g.font = '900 26px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#ff7a1a';
      g.fillText('LAVA! GET BACK ON TRACK', this.W / 2, 150);
      g.textAlign = 'left';
    }
  }

  drawCountdown(g, n) {
    g.textAlign = 'center';
    const label = n > 0 ? String(n) : 'GO!';
    g.font = '900 150px system-ui, sans-serif';
    g.fillStyle = n > 0 ? '#ffd23e' : '#2eff5e';
    g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 24;
    g.fillText(label, this.W / 2, this.H / 2 + 40);
    g.shadowBlur = 0;
    g.font = 'bold 30px system-ui, sans-serif';
    g.fillStyle = '#fff';
    g.fillText('VOLCANO RUSH', this.W / 2, this.H / 2 - 130);
    g.textAlign = 'left';
  }

  drawMenu(g, state) {
    g.textAlign = 'center';
    g.font = '900 84px system-ui, sans-serif';
    const grad = g.createLinearGradient(0, this.H / 2 - 160, 0, this.H / 2 - 60);
    grad.addColorStop(0, '#ffd23e'); grad.addColorStop(1, '#ff5a1f');
    g.fillStyle = grad;
    g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 26;
    g.fillText('VOLCANO RUSH', this.W / 2, this.H / 2 - 110);
    g.shadowBlur = 0;
    g.font = 'bold 30px system-ui, sans-serif';
    g.fillStyle = '#fff';
    g.fillText('3 laps around a live volcano. Beat EMBER, SLAG and CINDER.', this.W / 2, this.H / 2 - 58);
    g.font = 'bold 24px system-ui, sans-serif';
    g.fillStyle = '#19d3e6';
    g.fillText('↑ accelerate    ↓ brake / reverse    ← → steer    SPACE drift', this.W / 2, this.H / 2 + 8);
    g.fillStyle = '#ffd23e';
    g.font = '900 30px system-ui, sans-serif';
    const blink = Math.floor(Date.now() / 500) % 2 === 0;
    if (blink) g.fillText('PRESS ENTER OR CLICK TO RACE', this.W / 2, this.H / 2 + 70);
    g.font = 'bold 18px system-ui, sans-serif';
    g.fillStyle = '#bbb';
    g.fillText('Brake early for the hairpins. The lava is not a shortcut.', this.W / 2, this.H / 2 + 112);
    g.textAlign = 'left';
  }

  drawFinish(g, results) {
    const cx = this.W / 2, cy = this.H / 2;
    this.panel(g, cx - 300, cy - 150, 600, 300);
    g.textAlign = 'center';
    g.font = '900 54px system-ui, sans-serif';
    g.fillStyle = results.position === 1 ? '#ffd23e' : '#fff';
    g.fillText(results.position === 1 ? '🏆 YOU WIN!' : `FINISH — ${results.position}${['st', 'nd', 'rd', 'th'][results.position - 1] || 'th'} PLACE`, cx, cy - 78);
    g.font = 'bold 26px system-ui, sans-serif';
    g.fillStyle = '#eee';
    g.fillText(`Total time  ${fmtTime(results.totalTime)}`, cx, cy - 18);
    g.fillText(`Best lap  ${fmtTime(results.bestLap)}`, cx, cy + 22);
    g.font = 'bold 22px system-ui, sans-serif';
    g.fillStyle = '#19d3e6';
    g.fillText('Press R to race again', cx, cy + 78);
    g.textAlign = 'left';
  }
}

export function fmtTime(t) {
  if (!t || t <= 0) return '0:00.0';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
