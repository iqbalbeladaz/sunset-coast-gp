// Screenshot scenes behind ?shot=start|play|race|end. Each one plays the real
// rules forward from a fresh grid with the autopilot driving the player's car,
// so every frame is what a short race really looks like and the same seed
// always gives the same frame. No screenshot is staged by hand.
import { SHOT } from './config.js';
import { SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE, resetGrid, startCountdown, stepRace } from './world.js';
import { createAudio } from './audio.js';

const SAMPLE = 1 / 60;

/** Drive the race forward for `seconds` of race time, autopilot at the wheel. */
function playForward(state, seconds) {
  const audio = createAudio(); // silent: never unlocked, so no sound is made
  const input = { drive: () => ({ throttle: 0, steer: 0, drift: false }) };
  // Countdown first.
  startCountdown(state);
  let guard = 0;
  while (state.screen !== SCREEN_RACE && guard < 600) {
    stepRace(state, input, audio, SAMPLE);
    guard += 1;
  }
  state.autopilot = true;
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    stepRace(state, input, audio, SAMPLE);
    if (state.screen === SCREEN_RESULTS) break;
  }
  state.autopilot = false;
}

/**
 * Set `state` to the named scene and return the screen to draw over it.
 * start: the title over the circuit, cars on the grid.
 * play:  ~24 s into lap 1, mid-pack, at speed — the cover shot.
 * race:  ~52 s in, later in the lap, a different corner.
 * end:   a finished race, results on screen.
 */
export function stageShot(name, state) {
  resetGrid(state);
  if (name === 'play') {
    playForward(state, SHOT.playSeconds);
    return SCREEN_RACE;
  }
  if (name === 'race') {
    playForward(state, SHOT.raceSeconds);
    return SCREEN_RACE;
  }
  if (name === 'end') {
    playForward(state, SHOT.endLapCapSeconds);
    return state.screen === SCREEN_RESULTS ? SCREEN_RESULTS : SCREEN_RACE;
  }
  // start (and anything unknown): title screen, cars on the grid.
  state.screen = SCREEN_TITLE;
  return SCREEN_TITLE;
}
