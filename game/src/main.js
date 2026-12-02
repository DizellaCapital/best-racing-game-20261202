// VOLCANO RUSH — main.js
// One job: the game itself — state machine (menu/countdown/race/finish),
// lap + checkpoint rules, skid marks, particles, camera zoom and the loop.
import { CONFIG } from './config.js';
import { Track } from './track.js';
import { Car } from './car.js';
import { AiDriver } from './ai.js';
import { Renderer, fmtTime } from './render.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { stageShot } from './shots.js';

export class Game {
  constructor(canvas) {
    this.cv = canvas;
    this.track = new Track();
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.audio = new AudioEngine();
    this.particles = [];
    this.skids = [];
    this.phase = 'menu';
    this.countdown = 3;
    this.countTimer = 0;
    this.raceTime = 0;
    this.lapTimes = [];
    this.position = 4;
    this.wrongWay = false;
    this.zoom = CONFIG.camera.zoom;
    this.results = null;
    this.lastTick = 0;
    this.time = 0;
    this.buildCars();
    this.bindMenu();
  }

  buildCars() {
    this.player = new Car({ ...CONFIG.playerCar, isPlayer: true, top: CONFIG.player.maxSpeed, accel: CONFIG.player.accel });
    this.cars = [this.player];
    this.drivers = [];
    for (const spec of CONFIG.ai) {
      const car = new Car(spec);
      this.cars.push(car);
      this.drivers.push(new AiDriver(car, this.track, (c) => this.secondsBehind(c)));
    }
    this.placeOnGrid();
  }

  placeOnGrid() {
    // Staggered 2x2 grid just behind the finish line.
    const slots = [
      { prog: -0.004, lat: -42 }, { prog: -0.004, lat: 42 },
      { prog: -0.012, lat: -42 }, { prog: -0.012, lat: 42 },
    ];
    this.cars.forEach((car, i) => {
      const s = slots[i];
      const p = this.track.pointAt(1 + s.prog);
      const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
      car.place(p.x + nx * s.lat, p.y + ny * s.lat, p.angle);
      car.lap = 0; car.progress = 0; car.totalProgress = 0;
      car.finished = false; car.finishTime = 0; car.bestLap = 0; car.lastLap = 0;
      car.lapStart = 0; car.nextCheckpoint = 0; car.crossed = 0;
    });
    this.player.totalProgress = 0;
  }

  secondsBehind(car) {
    const leader = this.cars.reduce((a, b) => (a.totalProgress > b.totalProgress ? a : b));
    if (car === leader) return 0;
    const gap = (leader.totalProgress - car.totalProgress) * this.track.length;
    return Math.max(0, gap / Math.max(200, car.speed || 200));
  }

  bindMenu() {
    this.cv.addEventListener('click', () => {
      this.audio.ensure();
      if (this.phase === 'menu') this.startCountdown();
      else if (this.phase === 'finish') this.restart();
    });
  }

  startCountdown() {
    this.placeOnGrid();
    this.phase = 'countdown';
    this.countdown = 3;
    this.countTimer = 0;
    this.raceTime = 0;
    this.lapTimes = [];
    this.results = null;
    this.audio.countTick(false);
  }

  restart() {
    this.phase = 'menu';
    this.placeOnGrid();
  }

  start() {
    const params = new URLSearchParams(location.search);
    const shot = params.get('shot');
    if (shot) {
      // Staged screenshot: fast-forward the real sim, render one frame.
      stageShot(this, Number(shot));
      this.renderOnce();
      return;
    }
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  loop(t) {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.lastTick ? (t - this.lastTick) / 1000 : 0.016);
    this.lastTick = t;
    this.time += dt;
    this.update(dt);
    this.renderer.draw(this.state(), dt);
  }

  renderOnce() {
    this.renderer.draw(this.state(), 0);
  }

  state() {
    return {
      player: this.player, cars: this.cars, track: this.track,
      particles: this.particles, skids: this.skids,
      phase: this.phase, countdown: this.countdown, results: this.results,
      position: this.position, raceTime: this.raceTime, lapTimes: this.lapTimes,
      wrongWay: this.wrongWay, zoom: this.zoom,
    };
  }

  update(dt) {
    // Menu keys.
    if (this.phase === 'menu') {
      if (this.input.pressed('enter') || this.input.consumeClick()) this.startCountdown();
      // Idle camera drift: slow pan around the crater so the menu is alive.
      const c = this.track.crater;
      this.player.x = c.x + Math.cos(this.time * 0.12) * 700;
      this.player.y = c.y + Math.sin(this.time * 0.12) * 700;
      this.player.angle = this.time * 0.12 + Math.PI / 2;
      this.updateParticles(dt);
      return;
    }
    if (this.phase === 'finish') {
      if (this.input.pressed('r') || this.input.consumeClick()) this.restart();
      this.updateParticles(dt);
      return;
    }
    if (this.phase === 'countdown') {
      this.countTimer += dt;
      const n = 3 - Math.floor(this.countTimer);
      if (n !== this.countdown) {
        this.countdown = Math.max(0, n);
        if (this.countdown > 0) this.audio.countTick(false);
        else { this.audio.countTick(true); this.phase = 'race'; }
      }
      return;
    }

    // Race.
    this.raceTime += dt;
    const drive = this.input.drive();
    // Never mutate the caller's input object (a shared scripted object once
    // grew its steer 1.35x per tick and blew a car to x = -113M).
    const playerInput = {
      throttle: drive.throttle, brake: drive.brake,
      steer: drive.steer * (drive.drift ? 1.35 : 1), drift: drive.drift,
    };
    const prevX = this.player.x, prevY = this.player.y;
    this.player.prevTotal = this.player.totalProgress;
    this.player.update(dt, playerInput, this.track, this.particles);
    this.addSkids(this.player, prevX, prevY);
    for (let i = 0; i < this.drivers.length; i++) {
      const d = this.drivers[i], car = this.cars[i + 1];
      if (car.finished) continue;
      const input = d.update(dt, this.raceTime);
      const px = car.x, py = car.y;
      car.prevTotal = car.totalProgress;
      car.update(dt, input, this.track, this.particles);
      this.addSkids(car, px, py);
    }
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) this.cars[i].collide(this.cars[j]);
    }
    this.updateLaps(dt);
    this.updatePositions();
    this.updateParticles(dt);
    this.audio.update(this.player.speedKmh(), this.player.drifting, true);
  }

  addSkids(car, px, py) {
    if (!car.drifting || Math.abs(car.speed) < 200) return;
    const dx = car.x - px, dy = car.y - py;
    if (Math.hypot(dx, dy) < 3) return;
    const back = 16;
    const bx = car.x - Math.cos(car.angle) * back, by = car.y - Math.sin(car.angle) * back;
    const nx = -Math.sin(car.angle), ny = Math.cos(car.angle);
    for (const side of [-9, 9]) {
      this.skids.push({
        x1: bx + nx * side - dx, y1: by + ny * side - dy,
        x2: bx + nx * side, y2: by + ny * side,
        life: 6, max: 6,
      });
    }
    if (this.skids.length > 900) this.skids.splice(0, this.skids.length - 900);
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy -= 30 * dt; p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const s of this.skids) s.life -= dt;
    this.skids = this.skids.filter((s) => s.life > 0);
  }

  updateLaps(dt) {
    for (const car of this.cars) {
      if (car.finished) continue;
      // prevTotal is the progress BEFORE this tick's move (captured in
      // update()). Comparing it with the new progress is what detects a
      // line crossing; comparing the new value with itself never fires.
      const prev = car.prevTotal ?? car.totalProgress;
      // Checkpoint order: 25/50/75% must be passed in order to bank a lap.
      const cps = this.track.checkpoints;
      if (car.nextCheckpoint === undefined) car.nextCheckpoint = 0;
      if (car.nextCheckpoint < cps.length && car.progress >= cps[car.nextCheckpoint]) {
        car.nextCheckpoint++;
      }
      // Crossed the line with all checkpoints banked: lap counts.
      const crossed = prev % 1 > 0.97 && car.progress < 0.03;
      if (crossed && car.nextCheckpoint === cps.length) {
        car.lap++;
        car.nextCheckpoint = 0;
        const lapTime = this.raceTime - car.lapStart;
        car.lapStart = this.raceTime;
        if (car.isPlayer) {
          car.lastLap = lapTime;
          if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
          this.lapTimes.push(lapTime);
        }
        if (car.lap >= CONFIG.race.laps) {
          car.finished = true;
          car.finishTime = this.raceTime;
        }
      }
      // Wrong-way: driving forward while lap progress falls, away from the line.
      if (car.isPlayer) {
        const pPrev = prev % 1, pNow = car.progress;
        const fell = pPrev - pNow;
        this.wrongWay = car.speed > 60 && fell > 0.004 && fell < 0.5 && pNow > 0.02 && pPrev < 0.98;
      }
    }
    // Finish: player done, or all cars done.
    if (this.player.finished && !this.results) {
      this.results = {
        position: this.position,
        totalTime: this.player.finishTime,
        bestLap: this.player.bestLap,
      };
      this.phase = 'finish';
      this.audio.fanfare();
    }
  }

  updatePositions() {
    const order = [...this.cars].sort((a, b) => {
      const fa = a.finished ? 1e9 - a.finishTime : a.totalProgress;
      const fb = b.finished ? 1e9 - b.finishTime : b.totalProgress;
      return fb - fa;
    });
    this.position = order.indexOf(this.player) + 1;
  }
}
