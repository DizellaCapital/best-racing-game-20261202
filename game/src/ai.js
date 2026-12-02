// VOLCANO RUSH — ai.js
// One job: drive a car without a human — follow the racing line, brake for
// corners early, and rubber-band just enough to keep the field close.
import { CONFIG } from './config.js';

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export class AiDriver {
  constructor(car, track, rubberBand) {
    this.car = car;
    this.track = track;
    this.rubberBand = rubberBand; // fn(car) -> signed seconds behind leader
    this.steerSmooth = 0;
  }

  update(dt, raceTime) {
    const car = this.car;
    const look = 150 + Math.abs(car.speed) * 0.55;
    const target = this.track.pointAt(car.progress + look / this.track.length);
    const want = Math.atan2(target.y - car.y, target.x - car.x);
    const diff = angleDiff(car.angle, want);

    // Steering: proportional, smoothed, with a little human wobble.
    const wobble = Math.sin(raceTime * 1.7 + car.distance * 0.01) * 0.05 * (1 - car.skill);
    const steerRaw = Math.max(-1, Math.min(1, diff * 2.4 + wobble));
    this.steerSmooth += (steerRaw - this.steerSmooth) * Math.min(1, 10 * dt);

    // Corner speed: how much the track turns over the next stretch decides
    // the target speed — braking early is what wins corners (criterion 2).
    const turnAhead = Math.abs(angleDiff(
      this.track.pointAt(car.progress).angle,
      this.track.pointAt(car.progress + 320 / this.track.length).angle,
    ));
    let targetSpeed = car.top;
    if (turnAhead > 0.35) targetSpeed = car.top * (1 - Math.min(0.55, (turnAhead - 0.35) * 0.9));

    // Rubber-band: a car behind the leader gets a small lift, a car ahead
    // gets a small leash, so the field stays close for a whole race.
    if (this.rubberBand) {
      const behind = this.rubberBand(car); // seconds behind leader, >= 0
      if (behind > 1.2) targetSpeed *= 1 + Math.min(0.12, (behind - 1.2) * 0.02);
      else if (behind < 0.15) targetSpeed *= 0.97;
    }

    const input = { throttle: 0, brake: 0, steer: this.steerSmooth };
    if (car.speed < targetSpeed) input.throttle = 1;
    else if (car.speed > targetSpeed + 25) input.brake = 0.8;
    // Never reverse: if stuck, just steer harder next ticks.
    return input;
  }
}
