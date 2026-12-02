// The race — one state machine for the whole event: title, countdown,
// racing, finished, results. It owns the cars, the clock, the standings and
// the particles, and hands the renderer a plain snapshot each frame.
import { STEP, TOTAL_LAPS, RIVALS, PLAYER_CAR } from './config.js';
import { buildTrack } from './track.js';
import { createCar, stepCar, resetCarToTrack } from './car.js';
import { createRivalDriver, driveRival, driveAutopilot } from './ai.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const COUNTDOWN_SECONDS = 3;

export { COUNTDOWN_SECONDS };

export function createRace() {
  const track = buildTrack();
  const state = {
    track,
    screen: SCREEN_TITLE,
    cars: [],
    drivers: [],
    raceTime: 0,
    countdown: 0,
    countdownShown: 0,
    position: 6,
    standings: [],
    particles: [],
    skidMarks: [],
    messages: [],
    bestLapEver: 0,
    autopilot: false,
    autopilotState: null,
    finishedCars: 0,
    resultsAt: 0,
  };
  resetGrid(state);
  return state;
}

/** Fresh grid: the player starts last, rivals ahead, two per row. */
export function resetGrid(state) {
  const { track } = state;
  state.cars = [];
  state.drivers = [];
  // Player at the back (grid slot 5), rivals ahead in shuffled order.
  const order = [...RIVALS];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  order.forEach((def, i) => {
    state.cars.push(createCar(track, i, def));
    state.drivers.push(createRivalDriver(def));
  });
  state.cars.push(createCar(track, RIVALS.length, PLAYER_CAR));
  state.drivers.push(null);
  state.raceTime = 0;
  state.countdown = 0;
  state.position = state.cars.length;
  state.finishedCars = 0;
  state.particles = [];
  state.skidMarks = [];
  state.messages = [];
  state.autopilotState = { def: { skill: 0.97, offset: 0 }, wobblePhase: 1.3, wobbleSpeed: 0.5, stuckTime: 0 };
}

export function startCountdown(state) {
  state.screen = SCREEN_COUNTDOWN;
  state.countdown = COUNTDOWN_SECONDS;
  state.countdownShown = COUNTDOWN_SECONDS + 1; // forces the "3" beep at once
  state.raceTime = 0;
  for (const car of state.cars) {
    car.lapStart = 0;
    car.lapStartAlong = 0;
  }
}

export function startRace(state) {
  state.screen = SCREEN_RACE;
  state.raceTime = 0;
}

function pushMessage(state, text, seconds) {
  state.messages.push({ text, until: state.raceTime + seconds });
}

/** One fixed step of the race, driven by the player's input (or autopilot). */
export function stepRace(state, input, audio, dt = STEP) {
  if (state.screen === SCREEN_COUNTDOWN) {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== state.countdownShown && n >= 1 && n <= COUNTDOWN_SECONDS) {
      state.countdownShown = n;
      audio.countBeep(false);
    }
    if (state.countdown <= 0) {
      startRace(state);
      audio.countBeep(true);
      pushMessage(state, 'GO!', 1.2);
    }
    return;
  }
  if (state.screen !== SCREEN_RACE) return;

  state.raceTime += dt;
  const player = state.cars[state.cars.length - 1];
  const playerInput = state.autopilot
    ? driveAutopilot(player, state.track, state.raceTime, dt, state.autopilotState)
    : input.drive();

  for (let i = 0; i < state.cars.length; i += 1) {
    const car = state.cars[i];
    if (car.finished) continue;
    const carInput = i === state.cars.length - 1
      ? playerInput
      : driveRival(state.drivers[i], car, state.track, state.raceTime, player.progress, dt);
    const beforeLap = car.lap;
    const events = stepCar(car, carInput, state.track, dt, state.raceTime);
    if (events.skid) addSkid(state, car);
    if (events.scrape) addSparks(state, car);
    if (car.lap > beforeLap && car.lap <= TOTAL_LAPS) {
      if (i === state.cars.length - 1) {
        audio.lapBeep();
        const lapTime = car.lapTimes[car.lapTimes.length - 1];
        pushMessage(state, car.lap === TOTAL_LAPS ? 'FINAL LAP' : `LAP ${car.lap} — ${formatTime(lapTime)}`, 2.2);
      }
    }
    if (car.finished) {
      state.finishedCars += 1;
      if (i === state.cars.length - 1) {
        audio.finishFanfare();
        state.resultsAt = state.raceTime + 2.5;
      }
    }
  }

  // Cars are solid: two that overlap push each other apart, and the one
  // behind loses a little speed to the one ahead, so a bump costs a place.
  for (let i = 0; i < state.cars.length; i += 1) {
    for (let j = i + 1; j < state.cars.length; j += 1) {
      const a = state.cars[i];
      const b = state.cars[j];
      if (a.finished || b.finished) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minGap = 46;
      if (d > 0.01 && d < minGap) {
        const push = (minGap - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const alongA = a.vx * nx + a.vy * ny;
        const alongB = b.vx * nx + b.vy * ny;
        const exchange = (alongA - alongB) * 0.25;
        a.vx -= nx * exchange;
        a.vy -= ny * exchange;
        b.vx += nx * exchange;
        b.vy += ny * exchange;
      }
    }
  }

  // Standings by progress; finished cars first, by finish time.
  state.standings = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  state.position = state.standings.indexOf(player) + 1;

  // The player finished and the field has had a moment: show the results.
  if (player.finished && state.raceTime >= state.resultsAt) {
    state.screen = SCREEN_RESULTS;
    const best = player.bestLap;
    if (best > 0 && (state.bestLapEver === 0 || best < state.bestLapEver)) {
      state.bestLapEver = best;
      try { window.localStorage.setItem('sunset-coast-gp-best-lap-v1', String(best)); } catch { /* no storage */ }
    }
  }

  updateParticles(state, dt);
  audio.update(player.speed, player.drifting, player.scraping, true);
}

function addSkid(state, car) {
  const backX = car.x - Math.cos(car.angle) * 20;
  const backY = car.y - Math.sin(car.angle) * 20;
  const perp = car.angle + Math.PI / 2;
  const px = Math.cos(perp);
  const py = Math.sin(perp);
  for (const side of [-9, 9]) {
    state.skidMarks.push({
      x1: backX + px * side, y1: backY + py * side,
      x2: backX + px * side - car.vx * STEP * 2, y2: backY + py * side - car.vy * STEP * 2,
      life: 9,
    });
  }
  if (state.skidMarks.length > 900) state.skidMarks.splice(0, state.skidMarks.length - 900);
  if (Math.random() < 0.5) {
    state.particles.push({
      x: backX, y: backY, vx: -car.vx * 0.08 + (Math.random() - 0.5) * 30,
      vy: -car.vy * 0.08 + (Math.random() - 0.5) * 30,
      life: 0.7, maxLife: 0.7, size: 7 + Math.random() * 8, kind: 'smoke',
    });
  }
}

function addSparks(state, car) {
  for (let i = 0; i < 4; i += 1) {
    state.particles.push({
      x: car.x, y: car.y,
      vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260,
      life: 0.35, maxLife: 0.35, size: 2 + Math.random() * 2, kind: 'spark',
    });
  }
}

function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    p.size += dt * 14;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const m of state.skidMarks) m.life -= dt;
  state.skidMarks = state.skidMarks.filter((m) => m.life > 0);
  state.messages = state.messages.filter((m) => m.until > state.raceTime);
}

/** Format seconds as M:SS.mmm for lap times. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.---';
  if (seconds === 0) return '0:00.000';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** The player car, for the renderer and the tests. */
export function playerCar(state) {
  return state.cars[state.cars.length - 1];
}

/** Put the player back on the road after a spin (T key). */
export function resetPlayer(state) {
  const player = playerCar(state);
  resetCarToTrack(player, state.track);
}
