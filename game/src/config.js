// Sunset Coast GP — shared constants. One place for every number the rest of the
// game tunes against, so balancing is a config change, not a code hunt.
export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;
export const RIVAL_COUNT = 5;

// World: the Ember Coast Circuit is a closed loop in world units (1 unit ~ 1 px at zoom 1).
export const TRACK_HALF_WIDTH = 78;
export const CAR_HALF_WIDTH = 13;
export const CAR_HALF_LENGTH = 24;

// Player car: arcade handling tuned for corners that reward braking early.
export const PLAYER = {
  accel: 620, // world units / s^2 at full throttle
  brake: 980,
  reverseAccel: 320,
  maxSpeed: 560, // ~ 200 km/h on the HUD scale
  maxReverse: 160,
  drag: 0.10, // quadratic-ish drag coefficient (per second, scaled by speed)
  offTrackDrag: 1.9, // extra drag on grass / sand
  grip: 7.5, // how fast lateral velocity is killed (per second)
  driftGrip: 2.6, // lateral grip while the handbrake is held
  steerRate: 2.1, // rad / s at low speed
  steerAtSpeed: 1.0, // rad / s at top speed
  driftSteerBoost: 1.45, // extra yaw while drifting
};

// Opponents: each has its own pace and line so the field stays close all race.
export const RIVALS = [
  { name: 'MARA', color: '#e5484d', accent: '#ffb3b5', skill: 0.97, offset: -26 },
  { name: 'JUNO', color: '#3e8eef', accent: '#bcd8ff', skill: 0.94, offset: 24 },
  { name: 'KITO', color: '#f5a524', accent: '#ffe1a1', skill: 0.92, offset: -8 },
  { name: 'SABLE', color: '#8e5cf6', accent: '#d9c8ff', skill: 0.90, offset: 34 },
  { name: 'PIPER', color: '#2fbf71', accent: '#b2f0cd', skill: 0.88, offset: 6 },
];

export const PLAYER_CAR = { name: 'YOU', color: '#ff5c1f', accent: '#ffd2b3' };

// HUD speed scale: world units / s -> km/h shown on the dial.
export const SPEED_SCALE = 0.36;

// Screenshot staging (shots.js): how long each canned scene plays forward.
export const SHOT = {
  startSeconds: 4,
  playSeconds: 24,
  raceSeconds: 52,
  endLapCapSeconds: 600,
};

export const BEST_KEY = 'sunset-coast-gp-best-lap-v1';
