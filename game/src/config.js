// VOLCANO RUSH — config.js
// One job: every tunable number for the game, in one place.
// Nothing here is read from the network; all art is drawn by code.
export const CONFIG = {
  world: { w: 2600, h: 1600 },
  track: {
    width: 190,
    // Closed-loop control points (Catmull-Rom). A blobby crater ring:
    // fast sweeper top-left, tight hairpin top-right, S-curves bottom.
    points: [
      [320, 820], [520, 380], [1080, 230], [1680, 300],
      [2140, 560], [2310, 1010], [1960, 1360], [1320, 1430],
      [700, 1310], [360, 1090],
    ],
    curbEvery: 46, // px between red/white curb blocks
  },
  race: { laps: 3 },
  player: {
    accel: 560, brake: 980, reverseAccel: 320,
    maxSpeed: 660, maxReverse: 190,
    grip: 3.4, driftGrip: 1.15, turnRate: 2.55,
    offTrackMax: 235, lavaMax: 150,
  },
  ai: [
    // name, color, top speed, accel, skill (0..1 steering/brake quality)
    { name: 'EMBER', color: '#ff5a1f', top: 600, accel: 520, skill: 0.86 },
    { name: 'SLAG', color: '#b6ff2e', top: 625, accel: 540, skill: 0.92 },
    { name: 'CINDER', color: '#ff2e88', top: 645, accel: 555, skill: 0.97 },
  ],
  playerCar: { name: 'YOU', color: '#19d3e6' },
  camera: { zoom: 0.82, lookahead: 0.42 },
  hud: { font: 'bold 28px system-ui, sans-serif' },
};
