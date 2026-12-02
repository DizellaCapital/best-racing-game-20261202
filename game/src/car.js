// VOLCANO RUSH — car.js
// One job: one car's physics — throttle, braking, steering, drift, surface
// effects and car-to-car nudges. Shared by the player and the AI field.
import { CONFIG } from './config.js';

export class Car {
  constructor(opts) {
    this.name = opts.name;
    this.color = opts.color;
    this.isPlayer = !!opts.isPlayer;
    this.top = opts.top;
    this.accel = opts.accel;
    this.skill = opts.skill ?? 1;
    this.x = 0; this.y = 0; this.angle = 0;
    this.speed = 0;            // px/s along heading
    this.slide = 0;            // lateral slide velocity (drift)
    this.drifting = false;
    this.offTrack = false;
    this.onLava = false;
    this.progress = 0;         // 0..1 lap progress
    this.lap = 0;
    this.totalProgress = 0;    // lap * 1 + progress (race position key)
    this.distance = 0;         // metres driven, for tie-breaks
    this.finished = false;
    this.finishTime = 0;
    this.lapStart = 0;
    this.lastLap = 0;
    this.bestLap = 0;
  }

  place(x, y, angle) {
    this.x = x; this.y = y; this.angle = angle;
    this.speed = 0; this.slide = 0;
  }

  // input: {throttle 0..1, brake 0..1, steer -1..1} — steer + = right.
  update(dt, input, track, sparks) {
    const P = CONFIG.player;
    const surf = track.surfaceAt(this.x, this.y);
    this.offTrack = surf === 1;
    this.onLava = surf === 2;

    // Longitudinal.
    if (input.throttle > 0) this.speed += this.accel * input.throttle * dt;
    if (input.brake > 0) {
      if (this.speed > 5) this.speed -= P.brake * input.brake * dt;
      else this.speed -= P.reverseAccel * input.brake * dt; // reverse
    }
    // Drag + rolling resistance.
    this.speed -= this.speed * 0.22 * dt;
    if (this.speed > 0 && this.speed < 4 && input.throttle <= 0) this.speed = 0;

    // Surface speed caps — a hard clamp: a soft pull lets full throttle
    // creep past the cap (it once read 277 km/h against a 237 cap).
    const cap = this.onLava ? P.lavaMax : this.offTrack ? P.offTrackMax : this.top;
    if (this.speed > cap) this.speed = cap;
    if (this.speed < -P.maxReverse) this.speed = -P.maxReverse;

    // Steering: sharper when slow, calmer when fast; drift bleeds grip.
    const speedF = Math.min(1, Math.abs(this.speed) / 320);
    const steerAuthority = P.turnRate * (1.25 - 0.75 * speedF);
    const wantDrift = Math.abs(input.steer) > 0.72 && Math.abs(this.speed) > 330;
    this.drifting = wantDrift;
    const grip = wantDrift ? P.driftGrip : P.grip;
    const dir = this.speed >= 0 ? 1 : -1;
    this.angle += input.steer * steerAuthority * dir * dt * (wantDrift ? 1.25 : 1);

    // Velocity: forward + lateral slide that decays with grip.
    const fx = Math.cos(this.angle), fy = Math.sin(this.angle);
    const px = -fy, py = fx;
    this.slide += input.steer * Math.abs(this.speed) * 0.9 * dt * (wantDrift ? 1 : 0.25);
    this.slide -= this.slide * grip * dt;
    this.x += (fx * this.speed + px * this.slide) * dt;
    this.y += (fy * this.speed + py * this.slide) * dt;
    this.distance += Math.abs(this.speed) * dt;

    // Lava sparks + ash dust while off the racing line.
    if (sparks) {
      if (this.onLava && Math.abs(this.speed) > 60 && Math.random() < 0.5) {
        sparks.push({ x: this.x, y: this.y, vx: (Math.random() - 0.5) * 90, vy: -60 - Math.random() * 80, life: 0.5, max: 0.5, kind: 'spark' });
      } else if (this.offTrack && Math.abs(this.speed) > 120 && Math.random() < 0.4) {
        sparks.push({ x: this.x, y: this.y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, life: 0.7, max: 0.7, kind: 'dust' });
      }
    }

    // Progress + lap bookkeeping (caller moves lap across checkpoints).
    const near = track.nearest(this.x, this.y);
    this.progress = near.progress;
    this.totalProgress = this.lap + near.progress;
  }

  // Soft circle nudge between two cars so the field stays honest.
  collide(other) {
    const dx = other.x - this.x, dy = other.y - this.y;
    const d = Math.hypot(dx, dy);
    const min = 44;
    if (d > 0.01 && d < min) {
      const push = (min - d) / 2;
      const nx = dx / d, ny = dy / d;
      this.x -= nx * push; this.y -= ny * push;
      other.x += nx * push; other.y += ny * push;
      const avg = (this.speed + other.speed) / 2;
      this.speed = avg; other.speed = avg;
    }
  }

  speedKmh() {
    return Math.round(Math.abs(this.speed) * 0.36);
  }
}
