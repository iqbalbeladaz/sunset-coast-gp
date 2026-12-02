// Car physics — one arcade model drives the player and the rivals, so a drift
// or a scrape feels the same whoever does it. The car is a point with a
// heading and a velocity vector: throttle adds speed along the heading, grip
// kills sideways slide, and the handbrake trades grip for rotation.
import { CAR_HALF_LENGTH, CAR_HALF_WIDTH, PLAYER } from './config.js';
import { lateralOffset, nearestSample } from './track.js';

/** A fresh car on the grid, facing the start line. */
export function createCar(track, gridSlot, def) {
  const back = gridSlot * 62; // two cars per row, staggered
  const row = Math.floor(gridSlot / 2);
  const side = gridSlot % 2 === 0 ? -34 : 34;
  const idx = (track.count - Math.floor(back / track.step) + track.count) % track.count;
  const s = track.samples[idx];
  const h = track.heading[idx];
  const nx = Math.cos(h + Math.PI / 2);
  const ny = Math.sin(h + Math.PI / 2);
  return {
    def,
    x: s[0] + nx * side,
    y: s[1] + ny * side,
    angle: h,
    vx: 0,
    vy: 0,
    speed: 0, // signed forward speed
    sample: idx,
    lateral: side,
    offTrack: false,
    drifting: false,
    scraping: false,
    lap: 1,
    checkpoints: 0,
    progress: 0, // totalAlong, for ranking
    finished: false,
    finishTime: 0,
    lapTimes: [],
    lapStart: 0,
    lapStartAlong: 0,
    bestLap: 0,
    wrongWay: false,
    lastProgress: -back,
  };
}

/**
 * Advance one car one fixed step.
 * input: { throttle: -1..1 (brake/reverse is negative), steer: -1..1, drift }
 * Returns events the world turns into sound and particles.
 */
export function stepCar(car, input, track, dt, raceTime) {
  const events = { skid: false, scrape: false };
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  // Forward speed is the velocity along the heading; lateral speed is the rest.
  let forward = car.vx * cos + car.vy * sin;
  let lateral = -car.vx * sin + car.vy * cos;

  const speedAbs = Math.abs(forward);
  const speedRatio = Math.min(1, speedAbs / PLAYER.maxSpeed);
  const steerRate = PLAYER.steerRate + (PLAYER.steerAtSpeed - PLAYER.steerRate) * speedRatio;
  const drifting = input.drift && speedAbs > 120;
  car.drifting = drifting;

  // The wheel eases toward the input instead of snapping: full lock is a
  // deliberate turn, not a twitch.
  car.steerSmooth = (car.steerSmooth ?? 0) + (input.steer - (car.steerSmooth ?? 0)) * Math.min(1, 7 * dt);
  // Steering: yaw follows the wheel, more while drifting, less at a standstill.
  const steerAuthority = Math.min(1, speedAbs / 90);
  let yaw = car.steerSmooth * steerRate * steerAuthority * (drifting ? PLAYER.driftSteerBoost : 1);
  // A drifting car keeps sliding where it was pointed: yaw partly follows input.
  car.angle += yaw * dt;

  // Throttle / brake / reverse.
  if (input.throttle > 0) {
    forward += PLAYER.accel * input.throttle * dt * (1 - Math.max(0, forward) / (PLAYER.maxSpeed * 1.25));
  } else if (input.throttle < 0) {
    if (forward > 20) forward += PLAYER.brake * input.throttle * dt; // braking
    else forward += PLAYER.reverseAccel * input.throttle * dt; // reversing
  }
  forward = Math.max(-PLAYER.maxReverse, Math.min(PLAYER.maxSpeed * 1.04, forward));

  // Drag: air always, grass and sand much more.
  const drag = PLAYER.drag * (car.offTrack ? 1 + PLAYER.offTrackDrag : 1);
  forward -= forward * drag * dt * (speedAbs / 220 + 0.25);

  // Grip kills lateral velocity; drifting keeps the slide alive.
  const grip = drifting ? PLAYER.driftGrip : PLAYER.grip;
  lateral -= lateral * Math.min(1, grip * dt);
  if (drifting && speedAbs > 200) {
    events.skid = true;
    lateral += car.steerSmooth * 26 * dt; // kick the tail out
  }

  const nc = Math.cos(car.angle);
  const ns = Math.sin(car.angle);
  car.vx = nc * forward + -ns * lateral;
  car.vy = ns * forward + nc * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = forward;

  // --- Track limits: find the nearest centreline point and clamp to the road.
  car.sample = nearestSample(track, car.x, car.y, car.sample);
  const off = lateralOffset(track, car.sample, car.x, car.y);
  car.lateral = off.lateral;
  const limit = track.halfWidth - CAR_HALF_WIDTH - 2;
  car.offTrack = Math.abs(off.lateral) > limit;
  car.scraping = false;
  if (Math.abs(off.lateral) > limit + 26) {
    // Past the edge: shove back onto the road, and kill only the outward
    // part of the velocity, so the car scrapes along the edge instead of
    // stopping dead against it.
    const h = track.heading[car.sample];
    const nx = Math.cos(h + Math.PI / 2);
    const ny = Math.sin(h + Math.PI / 2);
    const over = Math.abs(off.lateral) - (limit + 26);
    const sign = Math.sign(off.lateral);
    car.x -= nx * sign * over;
    car.y -= ny * sign * over;
    const outward = (car.vx * nx + car.vy * ny) * sign;
    if (outward > 0) {
      car.vx -= nx * sign * outward * 1.3;
      car.vy -= ny * sign * outward * 1.3;
      if (outward > 120) {
        events.scrape = true;
        car.scraping = true;
      }
    }
    car.sample = nearestSample(track, car.x, car.y, car.sample);
  }

  // --- Lap and checkpoint progress, from monotonic distance along the
  // centreline. totalAlong starts negative (the grid sits behind the line)
  // and grows as the car races; a lap is lapStartAlong .. +track.length.
  const along = car.sample * track.step;
  const totalAlong = unwrapProgress(car, along, track);
  car.progress = totalAlong;
  // Wrong way: heading more than ~100 degrees away from the track direction
  // while moving forward.
  let dh = car.angle - track.heading[car.sample];
  while (dh > Math.PI) dh -= 2 * Math.PI;
  while (dh < -Math.PI) dh += 2 * Math.PI;
  car.wrongWay = forward > 60 && Math.abs(dh) > 1.75;

  // Checkpoints at 1/4, 1/2, 3/4 of the lap; the start line only counts a lap
  // once all three were passed, so cutting the course cannot cheat a lap.
  const intoLap = totalAlong - car.lapStartAlong;
  const quarter = track.length / 4;
  if (car.checkpoints < 3 && intoLap > quarter * (car.checkpoints + 1)) {
    car.checkpoints += 1;
  }
  if (car.checkpoints === 3 && intoLap >= track.length) {
    // Crossed the line with every checkpoint: a lap is done.
    const lapTime = raceTime - car.lapStart;
    car.lapTimes.push(lapTime);
    if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap += 1;
    car.lapStart = raceTime;
    car.lapStartAlong += track.length;
    car.checkpoints = 0;
    if (car.lap > 3) {
      car.finished = true;
      car.finishTime = raceTime;
    }
  }
  return events;
}

/**
 * Unwrap the along-track distance across the start line: `along` jumps from
 * length back to 0 each lap, so keep a running total keyed to the previous
 * value. Returns totalAlong, which starts near 0 (just behind the line) and
 * grows by the track length every lap. A wild jump (a reset) is ignored.
 */
function unwrapProgress(car, along, track) {
  if (car._lastAlong === undefined) {
    car._lastAlong = along;
    car._unwrapped = along;
    return along - track.length;
  }
  let delta = along - car._lastAlong;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  // A teleport backwards (reset) is not progress: clamp wild jumps.
  if (Math.abs(delta) > 400) delta = 0;
  car._unwrapped += delta;
  car._lastAlong = along;
  return car._unwrapped - track.length;
}

/** Put a car back on the centreline at its current sample, facing forward. */
export function resetCarToTrack(car, track) {
  const s = track.samples[car.sample];
  const h = track.heading[car.sample];
  car.x = s[0];
  car.y = s[1];
  car.angle = h;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car._lastAlong = undefined;
  car._unwrapped = undefined;
}

export { CAR_HALF_LENGTH, CAR_HALF_WIDTH };
