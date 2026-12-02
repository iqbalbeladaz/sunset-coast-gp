// Input — keyboard first, mouse and touch as a second way to drive. The
// pedals and wheel are also on screen as touch zones, so a mouse can drive
// the car too: hold the left half to steer, the right side to accelerate.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';
export const ACTION_RESET_CAR = 'reset';

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
  Enter: ACTION_CONFIRM, NumpadEnter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE, Escape: ACTION_PAUSE,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
  KeyT: ACTION_RESET_CAR,
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set(); // edge-triggered actions, consumed by poll()
  let touchSteer = 0;
  let touchThrottle = 0;
  let touchDrift = false;

  function onKeyDown(event) {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(action);
    held.add(action);
  }
  function onKeyUp(event) {
    const action = KEYMAP[event.code];
    if (action) held.delete(action);
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => held.clear());

  // Touch / mouse driving: drag on the canvas. Left half steers by horizontal
  // offset from the touch start, right half is the throttle; two fingers (or
  // right-click) is the handbrake.
  let steerTouchId = null;
  let steerStartX = 0;
  let gasTouchId = null;
  function pointerPos(event) {
    const r = canvas.getBoundingClientRect();
    return { x: event.clientX - r.left, y: event.clientY - r.top, w: r.width };
  }
  function onPointerDown(event) {
    const p = pointerPos(event);
    if (p.x < p.w * 0.45 && steerTouchId === null) {
      steerTouchId = event.pointerId;
      steerStartX = p.x;
    } else if (gasTouchId === null) {
      gasTouchId = event.pointerId;
      touchThrottle = 1;
    }
    if (event.buttons === 2) touchDrift = true;
    canvas.setPointerCapture?.(event.pointerId);
  }
  function onPointerMove(event) {
    if (event.pointerId === steerTouchId) {
      const p = pointerPos(event);
      touchSteer = Math.max(-1, Math.min(1, (p.x - steerStartX) / 120));
    }
  }
  function onPointerUp(event) {
    if (event.pointerId === steerTouchId) { steerTouchId = null; touchSteer = 0; }
    if (event.pointerId === gasTouchId) { gasTouchId = null; touchThrottle = 0; }
    touchDrift = false;
  }
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    /** Driving input for this frame: -1..1 steer, -1..1 throttle, drift. */
    drive() {
      const steer = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0) + touchSteer;
      const throttle = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0) + touchThrottle;
      return {
        steer: Math.max(-1, Math.min(1, steer)),
        throttle: Math.max(-1, Math.min(1, throttle)),
        drift: held.has('drift') || touchDrift,
      };
    },
    /** True once when an action key was pressed since the last poll. */
    action(name) {
      if (pressed.has(name)) {
        pressed.delete(name);
        return true;
      }
      return false;
    },
    anyKey() { return pressed.size > 0; },
    consumeAll() { pressed.clear(); },
  };
}
