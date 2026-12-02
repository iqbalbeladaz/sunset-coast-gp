// Sunset Coast GP — boot and the one loop. Input is read every frame, the
// race advances in fixed 1/60 s steps, and the renderer paints what is there.
// The game moves between five screens: title, countdown, race, paused and
// results.
//
// ?shot=start|play|race|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a
// screenshot. ?autopilot=1 hands the player's car to the AI driver, for
// play-testing without a human at the wheel.
import { STEP, BEST_KEY } from './config.js';
import { createRace, stepRace, startCountdown, resetGrid, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSED, SCREEN_RESULTS, playerCar, resetPlayer } from './world.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_MUTE, ACTION_RESET_CAR } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const autopilotParam = params.get('autopilot') === '1';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createRace();
const renderer = createRenderer(canvas);
const hud = createHud(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best lap then lasts this visit only.
  }
}

// A handle the play-tests read: screen, lap, speed, position, race time.
window.__race = {
  get screen() { return state.screen; },
  get lap() { return playerCar(state).lap; },
  get speed() { return playerCar(state).speed; },
  get position() { return state.position; },
  get raceTime() { return state.raceTime; },
  get finished() { return playerCar(state).finished; },
  get lapTimes() { return [...playerCar(state).lapTimes]; },
  get standings() { return state.standings.map((c) => c.def.name); },
  get offTrack() { return playerCar(state).offTrack; },
  get angle() { return +playerCar(state).angle.toFixed(2); },
  get x() { return Math.round(playerCar(state).x); },
  get y() { return Math.round(playerCar(state).y); },
  get lateral() { return Math.round(playerCar(state).lateral); },
  get sample() { return playerCar(state).sample; },
};

function announce(text) {
  status.textContent = text;
}

function runShot(name) {
  const screen = stageShot(name, state);
  state.screen = screen;
  let painted = 0;
  function paint() {
    const size = renderer.size;
    renderer.drawWorld(state, performance.now(), painted === 0);
    hud.draw(state, size, readBest());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  state.autopilot = autopilotParam;

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    accumulator += elapsed;

    // Screen transitions from keys, checked once per frame.
    if (input.action(ACTION_MUTE)) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted' : 'Sound on');
    }
    if (state.screen === SCREEN_TITLE) {
      if (input.action(ACTION_CONFIRM) || input.anyKey()) {
        input.consumeAll();
        audio.unlock();
        resetGrid(state);
        startCountdown(state);
        announce('Race starting. Three laps of the Ember Coast Circuit.');
      }
    } else if (state.screen === SCREEN_COUNTDOWN || state.screen === SCREEN_RACE) {
      if (input.action(ACTION_PAUSE)) {
        state.screen = SCREEN_PAUSED;
        audio.update(0, false, false, false);
        announce('Paused');
      } else if (input.action(ACTION_RESTART)) {
        resetGrid(state);
        startCountdown(state);
        announce('Race restarted');
      } else if (input.action(ACTION_RESET_CAR)) {
        resetPlayer(state);
      }
    } else if (state.screen === SCREEN_PAUSED) {
      if (input.action(ACTION_PAUSE) || input.action(ACTION_CONFIRM)) {
        state.screen = state.raceTime > 0 ? SCREEN_RACE : SCREEN_COUNTDOWN;
        announce('Resumed');
      } else if (input.action(ACTION_RESTART)) {
        resetGrid(state);
        startCountdown(state);
      }
    } else if (state.screen === SCREEN_RESULTS) {
      if (input.action(ACTION_RESTART) || input.action(ACTION_CONFIRM)) {
        resetGrid(state);
        startCountdown(state);
        announce('Race starting. Three laps of the Ember Coast Circuit.');
      }
    }

    while (accumulator >= STEP) {
      stepRace(state, input, audio, STEP);
      accumulator -= STEP;
    }
    if (state.screen === SCREEN_RESULTS && state.bestLapEver > 0 && state.bestLapEver !== best) {
      best = state.bestLapEver;
      saveBest(best);
    }
    const size = renderer.size;
    renderer.drawWorld(state, now);
    hud.draw(state, size, best);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
