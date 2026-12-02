// Rival drivers — each one chases a point up the road, brakes for the corner
// it can see coming, and holds its own line through it. Skill sets the pace;
// a rubber band keeps the field close so a race stays a race.
import { PLAYER } from './config.js';
import { pointAhead } from './track.js';

/** Per-rival state: its racing line offset and how it is catching up. */
export function createRivalDriver(def) {
  return {
    def,
    // Each rival wobbles around its line a little, like a human correcting.
    wobblePhase: Math.random() * Math.PI * 2,
    wobbleSpeed: 0.4 + Math.random() * 0.5,
    stuckTime: 0,
  };
}

/**
 * Steer + throttle for one rival for one step. `raceTime` is seconds since GO.
 * The driver looks ahead for the sharpest corner in the next stretch and
 * picks a target speed for it, so corners reward braking early — for the AI
 * as well as for the player.
 */
export function driveRival(driver, car, track, raceTime, playerProgress, dt) {
  const speed = Math.abs(car.speed);
  const lookahead = 90 + speed * 0.55;
  const target = pointAhead(track, car.sample, lookahead, driver.def.offset);

  // Target speed: for every bend in the next stretch, the corner speed its
  // curvature allows (v = sqrt(grip/curve)) and the speed you may still carry
  // now and brake in time for it. The tightest binding one wins, so the car
  // goes flat out until the braking zone — corners reward braking early,
  // and only then.
  let targetSpeed = PLAYER.maxSpeed * driver.def.skill;
  let cornerAhead = 0;
  for (let d = 40; d <= 520; d += 40) {
    const p = pointAhead(track, car.sample, d, 0);
    const c = Math.abs(p.curvature);
    const cornerSpeed = c > 0.0004 ? Math.max(175, Math.sqrt(420 / c)) : PLAYER.maxSpeed;
    const vAllow = Math.sqrt(cornerSpeed * cornerSpeed + 2 * 850 * d);
    if (vAllow < targetSpeed) targetSpeed = vAllow;
    if (d <= lookahead) cornerAhead = Math.max(cornerAhead, c);
  }
  // Rubber band: a rival a long way behind the player gets a nudge, one far
  // ahead eases off, so the pack never strings out beyond a duel.
  const gap = playerProgress - car.progress;
  if (gap > 700) targetSpeed *= 1.06;
  else if (gap > 1400) targetSpeed *= 1.1;
  else if (gap < -1400) targetSpeed *= 0.95;

  // Steer toward the target point, with a human-ish wobble on the line.
  const wobble = Math.sin(raceTime * driver.wobbleSpeed + driver.wobblePhase) * 8;
  const tx = target.x + Math.cos(target.heading + Math.PI / 2) * wobble;
  const ty = target.y + Math.sin(target.heading + Math.PI / 2) * wobble;
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Throttle: full gas until the corner speed is reached, then brake.
  let throttle = 1;
  if (speed > targetSpeed) throttle = speed > targetSpeed + 40 ? -1 : 0.25;
  if (car.offTrack) throttle = 1; // get back on the road first

  // Drift the tightest corners: it looks fast and keeps the speed up.
  const drift = cornerAhead > 0.0016 && speed > 300 && Math.abs(steer) > 0.5;

  // Stuck (spun against a wall): reverse briefly, then rejoin.
  if (speed < 25 && throttle === 1) driver.stuckTime += dt;
  else driver.stuckTime = 0;
  if (driver.stuckTime > 1.2) {
    throttle = -1;
    driver.stuckTime = 0;
  }
  return { throttle, steer, drift };
}

/** Autopilot for the player's car (screenshots and play-tests): same brain. */
export function driveAutopilot(car, track, raceTime, dt, state) {
  const driver = state ?? { def: { skill: 0.96, offset: 0 }, wobblePhase: 0, wobbleSpeed: 0.5, stuckTime: 0 };
  return driveRival(driver, car, track, raceTime, car.progress, dt);
}
