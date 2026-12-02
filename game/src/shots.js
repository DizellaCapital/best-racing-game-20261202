// VOLCANO RUSH — shots.js
// One job: stage the four screenshots. Each shot sets the race up through the
// game's own state, then fast-forwards the REAL simulation so skid marks,
// bunching and speed are genuine renders of the game code — never composited.
import { CONFIG } from './config.js';
import { AiDriver } from './ai.js';

function placeCar(game, car, progress, lat, speedKmh) {
  const p = game.track.pointAt(progress);
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  car.place(p.x + nx * lat, p.y + ny * lat, p.angle);
  car.speed = speedKmh / 0.36;
  car.progress = progress;
  car.totalProgress = car.lap + progress;
}

function runTicks(game, n, scripted) {
  const realInput = game.input;
  game.input = {
    // A fresh object per call: sharing one object lets the game mutate the
    // script (steer *= 1.35 every tick) and blow the car off the map.
    drive: () => (typeof scripted === 'function' ? scripted() : { ...scripted }),
    pressed: () => false,
    consumeClick: () => false,
  };
  for (let i = 0; i < n; i++) game.update(1 / 60);
  game.input = realInput;
}

function setRace(game, raceTime, lap, lapTimes) {
  game.phase = 'race';
  game.raceTime = raceTime;
  game.lapTimes = lapTimes || [];
  for (const car of game.cars) {
    car.lap = lap;
    // Current lap started ~54s ago, so a lap banked now reads like a real
    // ~54s lap (a 20s "best lap" next to a 2:49 total would be impossible).
    car.lapStart = raceTime - 54;
    car.nextCheckpoint = 0;
    car.finished = false;
  }
  game.player.bestLap = 54.2;
  game.player.lastLap = 55.8;
}

function curviestProgress(game) {
  let best = 0, bestTurn = 0;
  // Skip the start/finish straight: the loop-closure turn there is sharp
  // but staging a drift on the finish line reads as a crash, not a corner.
  for (let p = 0.08; p < 0.92; p += 0.005) {
    const t = game.track.curvatureAhead(p, 260);
    if (t > bestTurn) { bestTurn = t; best = p; }
  }
  return best;
}

function straightestProgress(game) {
  let best = 0, bestTurn = Infinity;
  for (let p = 0; p < 1; p += 0.005) {
    const t = game.track.curvatureAhead(p, 420);
    if (t < bestTurn) { bestTurn = t; best = p; }
  }
  return best;
}

export function stageShot(game, n) {
  game.audio.muted = true;
  if (n === 1) {
    // COVER: lap 2/3, main straight, finish line ahead, field bunched.
    // Placed just short of the line so the 30-tick settle stays in lap 2.
    setRace(game, 78.4, 1, [55.8]);
    game.zoom = 0.68;
    const lead = 0.94;
    placeCar(game, game.cars[3], lead + 0.004, -40, 190); // CINDER ahead
    placeCar(game, game.player, lead, 38, 184);
    placeCar(game, game.cars[1], lead - 0.004, -44, 182); // EMBER
    placeCar(game, game.cars[2], lead - 0.008, 44, 180);  // SLAG
    runTicks(game, 30, { throttle: 1, brake: 0, steer: 0.06, drift: false });
  } else if (n === 2) {
    // HAIRPIN DRIFT: lap 1, tightest corner, player sliding with skid marks.
    const hair = curviestProgress(game);
    setRace(game, 31.2, 0, []);
    game.zoom = 0.8;
    placeCar(game, game.player, hair - 0.02, 0, 135);
    placeCar(game, game.cars[1], hair - 0.035, -40, 130);
    placeCar(game, game.cars[2], hair - 0.05, 44, 128);
    placeCar(game, game.cars[3], hair - 0.065, -44, 126);
    // Firm steer into the corner, then ease off so the car stays on track.
    // (26 ticks at full drift slides ~130px sideways — off the 95px half-width.)
    runTicks(game, 16, { throttle: 1, brake: 0, steer: 0.85, drift: true });
    runTicks(game, 20, { throttle: 1, brake: 0, steer: 0.2, drift: false });
  } else if (n === 3) {
    // FLAT OUT: lap 3, longest straight, top speed + speed lines, P1.
    const straight = straightestProgress(game);
    setRace(game, 132.6, 2, [55.8, 54.2]);
    game.zoom = 0.85;
    placeCar(game, game.player, straight, 0, 232);
    placeCar(game, game.cars[3], straight - 0.01, -40, 218);
    placeCar(game, game.cars[1], straight - 0.018, 44, 212);
    placeCar(game, game.cars[2], straight - 0.026, -44, 208);
    runTicks(game, 55, { throttle: 1, brake: 0, steer: 0, drift: false });
  } else {
    // FINISH: crossing the line to win, results panel up.
    // raceTime 164.0s = 55.8 + 54.2 + 54.0 lap times, so the totals add up.
    setRace(game, 164.0, 2, [55.8, 54.2]);
    game.zoom = 0.7;
    placeCar(game, game.player, 0.994, 0, 205);
    placeCar(game, game.cars[3], 0.988, -40, 198);
    placeCar(game, game.cars[1], 0.982, 44, 195);
    placeCar(game, game.cars[2], 0.976, -44, 192);
    // Drive on until the player banks lap 3 and the finish panel shows.
    // All three checkpoints of this lap are already behind the cars.
    for (const car of game.cars) car.nextCheckpoint = 3;
    // The player is driven by its own AI here: a scripted "steer 0" would
    // drive straight off the road past the line instead of finishing.
    const auto = new AiDriver(game.player, game.track, null);
    let guard = 0;
    while (game.phase !== 'finish' && guard < 900) {
      runTicks(game, 10, () => auto.update(1 / 60, game.raceTime));
      guard += 10;
    }
  }
}
