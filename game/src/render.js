// Renderer — paints the world: sunset grass, the sea and the bay, the beach,
// the asphalt with its kerbs and chequered start line, the scenery, the cars
// with their skid marks and smoke, and the speed lines that sell velocity.
// The camera follows the player with a lookahead and breathes with speed.
import { CAR_HALF_LENGTH, CAR_HALF_WIDTH, SPEED_SCALE } from './config.js';
import { WORLD } from './track.js';

const SEA = { x: 3820, y: 3220, rx: 380, ry: 330 }; // the bay the bridge crosses
const VIEW_W = 1280;
const VIEW_H = 720;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let dpr = 1;
  let w = VIEW_W;
  let h = VIEW_H;
  let camX = 0;
  let camY = 0;
  let zoom = 0.85;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }
  resize();
  window.addEventListener('resize', resize);

  // --- ground, pre-rendered once to an offscreen canvas (it never changes) ---
  const ground = document.createElement('canvas');
  ground.width = 4600;
  ground.height = 3200;
  const groundOx = 300; // world -> ground-canvas offset
  const groundOy = 900;
  let groundReady = false;

  function paintGround(track) {
    const g = ground.getContext('2d');
    const X = (x) => x - groundOx;
    const Y = (y) => y - groundOy;
    // Sunset grass: warm green with mown patches.
    const grass = g.createLinearGradient(0, 0, 4600, 3200);
    grass.addColorStop(0, '#6da24a');
    grass.addColorStop(0.5, '#7cab52');
    grass.addColorStop(1, '#5d8f43');
    g.fillStyle = grass;
    g.fillRect(0, 0, 4600, 3200);
    // Mown stripes across the infield.
    g.save();
    g.globalAlpha = 0.08;
    g.fillStyle = '#2f5c22';
    for (let i = 0; i < 24; i += 1) {
      g.fillRect(0, i * 140, 4600, 70);
    }
    g.restore();
    // Grass texture: deterministic speckles.
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 2600; i += 1) {
      const x = rnd() * 4600;
      const y = rnd() * 3200;
      g.fillStyle = rnd() > 0.5 ? 'rgba(46,92,34,0.16)' : 'rgba(190,220,120,0.12)';
      g.beginPath();
      g.arc(x, y, 2 + rnd() * 7, 0, Math.PI * 2);
      g.fill();
    }
    // The sea, east edge, and the bay the bridge crosses.
    g.fillStyle = '#2e7cb5';
    g.fillRect(4050 - groundOx, 0, 550, 3200);
    g.fillStyle = '#2a6ea3';
    g.beginPath();
    g.ellipse(X(SEA.x), Y(SEA.y), SEA.rx, SEA.ry, 0, 0, Math.PI * 2);
    g.fill();
    // Waves.
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    g.lineWidth = 3;
    for (let i = 0; i < 26; i += 1) {
      const wy = 40 + i * 120;
      g.beginPath();
      for (let x = 4060; x < 4580; x += 40) {
        const yy = wy + Math.sin(x * 0.02 + i) * 8;
        if (x === 4060) g.moveTo(X(x), Y(wy));
        else g.lineTo(X(x), Y(yy));
      }
      g.stroke();
    }
    // Beach: a sand strip along the start straight's south side.
    g.fillStyle = '#e8c98f';
    g.beginPath();
    g.moveTo(X(620), Y(2380));
    g.lineTo(X(3600), Y(2420));
    g.lineTo(X(3600), Y(2620));
    g.lineTo(X(620), Y(2600));
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(214,178,110,0.6)';
    for (let i = 0; i < 40; i += 1) {
      g.beginPath();
      g.arc(X(700 + rnd() * 2800), Y(2430 + rnd() * 150), 3 + rnd() * 9, 0, Math.PI * 2);
      g.fill();
    }
    // Hills in the north-west: soft darker mounds.
    for (const [hx, hy, hr] of [[700, 1150, 260], [1150, 1000, 320], [1750, 1150, 280], [2400, 1050, 240]]) {
      const hill = g.createRadialGradient(X(hx), Y(hy), 10, X(hx), Y(hy), hr);
      hill.addColorStop(0, 'rgba(74,110,52,0.85)');
      hill.addColorStop(1, 'rgba(74,110,52,0)');
      g.fillStyle = hill;
      g.beginPath();
      g.arc(X(hx), Y(hy), hr, 0, Math.PI * 2);
      g.fill();
    }
    groundReady = true;
  }

  function drawTrack(g, track, view) {
    const { samples, count, heading, curvature } = track;
    // Asphalt ribbon.
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i <= count; i += 1) {
      const p = samples[i % count];
      if (i === 0) g.moveTo(p[0], p[1]);
      else g.lineTo(p[0], p[1]);
    }
    g.closePath();
    g.strokeStyle = '#3a3f4a';
    g.lineWidth = track.halfWidth * 2;
    g.stroke();
    // Bridge deck where the road crosses the bay.
    g.beginPath();
    let inBridge = false;
    for (let i = 0; i <= count; i += 1) {
      const p = samples[i % count];
      const over = ((p[0] - SEA.x) / SEA.rx) ** 2 + ((p[1] - SEA.y) / SEA.ry) ** 2 < 1;
      if (over && !inBridge) { g.moveTo(p[0], p[1]); inBridge = true; }
      else if (over) g.lineTo(p[0], p[1]);
      else if (inBridge) { inBridge = false; }
    }
    g.strokeStyle = '#8a6a44';
    g.lineWidth = track.halfWidth * 2 + 26;
    g.stroke();
    // Re-lay asphalt over the bridge deck.
    g.beginPath();
    inBridge = false;
    for (let i = 0; i <= count; i += 1) {
      const p = samples[i % count];
      const over = ((p[0] - SEA.x) / SEA.rx) ** 2 + ((p[1] - SEA.y) / SEA.ry) ** 2 < 1;
      if (over && !inBridge) { g.moveTo(p[0], p[1]); inBridge = true; }
      else if (over) g.lineTo(p[0], p[1]);
      else if (inBridge) { inBridge = false; }
    }
    g.strokeStyle = '#414654';
    g.lineWidth = track.halfWidth * 2;
    g.stroke();
    // Edge lines.
    g.beginPath();
    for (let i = 0; i <= count; i += 1) {
      const p = samples[i % count];
      if (i === 0) g.moveTo(p[0], p[1]);
      else g.lineTo(p[0], p[1]);
    }
    g.closePath();
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 4;
    g.stroke();
    // Centre dashes.
    g.beginPath();
    for (let i = 0; i < count; i += 14) {
      const a = samples[i];
      const b = samples[(i + 7) % count];
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
    }
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = 5;
    g.setLineDash([26, 34]);
    g.stroke();
    g.setLineDash([]);
    // Red/white kerbs on the corners: short dashes just outside the edge.
    for (let i = 0; i < count; i += 1) {
      if (curvature[i] < 0.0011) continue;
      if (i % 6 !== 0) continue;
      const p = samples[i];
      const h = heading[i];
      const turn = curvature[i] > 0 ? 1 : -1;
      const side = turn; // kerb on the outside of the corner
      const nx = Math.cos(h + Math.PI / 2) * side;
      const ny = Math.sin(h + Math.PI / 2) * side;
      const bx = p[0] + nx * (track.halfWidth - 4);
      const by = p[1] + ny * (track.halfWidth - 4);
      g.fillStyle = (Math.floor(i / 6) % 2 === 0) ? '#d33' : '#f5f5f5';
      g.save();
      g.translate(bx, by);
      g.rotate(h);
      g.fillRect(-9, -7, 18, 14);
      g.restore();
    }
    // Start/finish: a chequered band across the road at sample 0.
    drawChequeredLine(g, track);
    // Bridge rails.
    g.strokeStyle = '#c9a86a';
    g.lineWidth = 5;
    for (const side of [-1, 1]) {
      g.beginPath();
      let started = false;
      for (let i = 0; i <= count; i += 1) {
        const p = samples[i % count];
        const over = ((p[0] - SEA.x) / SEA.rx) ** 2 + ((p[1] - SEA.y) / SEA.ry) ** 2 < 1;
        if (!over) { started = false; continue; }
        const h = heading[i % count];
        const x = p[0] + Math.cos(h + Math.PI / 2) * side * (track.halfWidth + 10);
        const y = p[1] + Math.sin(h + Math.PI / 2) * side * (track.halfWidth + 10);
        if (!started) { g.moveTo(x, y); started = true; }
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    void view;
  }

  function drawChequeredLine(g, track) {
    const p = track.samples[0];
    const h = track.heading[0];
    const nx = Math.cos(h + Math.PI / 2);
    const ny = Math.sin(h + Math.PI / 2);
    const cols = 12;
    const rows = 2;
    const cellW = (track.halfWidth * 2) / cols;
    const cellH = 16;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const lx = p[0] + nx * (-track.halfWidth + c * cellW) + Math.cos(h) * (r * cellH);
        const ly = p[1] + ny * (-track.halfWidth + c * cellW) + Math.sin(h) * (r * cellH);
        g.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        g.save();
        g.translate(lx, ly);
        g.rotate(h);
        g.fillRect(0, 0, cellH + 1, cellW + 1);
        g.restore();
      }
    }
  }

  function drawScenery(g, track, view) {
    const { trees, rocks, umbrellas, stands, palms } = track.scenery;
    const inView = (x, y, r) => x > view.x0 - r && x < view.x1 + r && y > view.y0 - r && y < view.y1 + r;
    // Grandstand.
    for (const s of stands) {
      if (!inView(s.x, s.y, 300)) continue;
      g.save();
      g.translate(s.x, s.y);
      g.rotate(s.angle);
      g.fillStyle = '#2c2f38';
      g.fillRect(-s.w / 2, -s.d / 2, s.w, s.d);
      g.fillStyle = '#e8e8e8';
      for (let i = 0; i < 7; i += 1) g.fillRect(-s.w / 2 + 12 + i * 58, -s.d / 2 + 10, 34, s.d - 20);
      // Crowd dots.
      const cols = ['#e5484d', '#f5a524', '#3e8eef', '#2fbf71', '#ff5c1f'];
      for (let i = 0; i < 90; i += 1) {
        g.fillStyle = cols[i % cols.length];
        g.beginPath();
        g.arc(-s.w / 2 + 16 + (i * 37) % (s.w - 32), -s.d / 2 + 14 + ((i * 53) % (s.d - 28)), 4, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
    // Trees: shadow, canopy, highlight.
    for (const t of trees) {
      if (!inView(t.x, t.y, 60)) continue;
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath();
      g.ellipse(t.x + 6, t.y + 8, t.r, t.r * 0.8, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = t.hue > 0.5 ? '#3f7a2e' : '#4c8a35';
      g.beginPath();
      g.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,220,0.18)';
      g.beginPath();
      g.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, Math.PI * 2);
      g.fill();
    }
    // Palms along the beach.
    for (const p of palms) {
      if (!inView(p.x, p.y, 60)) continue;
      g.strokeStyle = '#7a5a34';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.x + Math.sin(p.lean) * 16, p.y - 26);
      g.stroke();
      g.fillStyle = '#3e8e3a';
      for (let f = 0; f < 6; f += 1) {
        const a = (f / 6) * Math.PI * 2 + p.lean;
        g.beginPath();
        g.ellipse(p.x + Math.sin(p.lean) * 16 + Math.cos(a) * 13, p.y - 26 + Math.sin(a) * 13, 14, 5, a, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Beach umbrellas.
    const ucols = ['#e5484d', '#f5a524', '#3e8eef', '#8e5cf6'];
    for (const u of umbrellas) {
      if (!inView(u.x, u.y, 40)) continue;
      g.fillStyle = 'rgba(0,0,0,0.15)';
      g.beginPath();
      g.ellipse(u.x + 4, u.y + 5, 18, 12, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = ucols[u.hue];
      g.beginPath();
      g.arc(u.x, u.y, 16, Math.PI, 0);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(u.x, u.y, 16, Math.PI, Math.PI * 1.5);
      g.fill();
      g.beginPath();
      g.arc(u.x, u.y, 16, Math.PI * 1.5, Math.PI * 2);
      g.fill();
    }
    // Rocks.
    for (const r of rocks) {
      if (!inView(r.x, r.y, 40)) continue;
      g.fillStyle = r.hue > 0.5 ? '#8d8d94' : '#7c7c84';
      g.beginPath();
      g.ellipse(r.x, r.y, r.r, r.r * 0.7, r.hue * 3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.2)';
      g.beginPath();
      g.ellipse(r.x - r.r * 0.25, r.y - r.r * 0.25, r.r * 0.4, r.r * 0.25, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  function drawSkidMarks(g, state) {
    g.strokeStyle = 'rgba(20,20,24,0.5)';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    for (const m of state.skidMarks) {
      g.globalAlpha = Math.min(0.55, m.life / 9);
      g.moveTo(m.x1, m.y1);
      g.lineTo(m.x2, m.y2);
    }
    g.stroke();
    g.globalAlpha = 1;
  }

  function drawParticles(g, state) {
    for (const p of state.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'smoke') {
        g.fillStyle = `rgba(235,235,235,${0.4 * a})`;
        g.beginPath();
        g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillStyle = `rgba(255,200,60,${a})`;
        g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
  }

  function drawCar(g, car, isPlayer, time) {
    g.save();
    g.translate(car.x, car.y);
    g.rotate(car.angle);
    // Shadow.
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.beginPath();
    g.roundRect(-CAR_HALF_LENGTH + 3, -CAR_HALF_WIDTH + 4, CAR_HALF_LENGTH * 2, CAR_HALF_WIDTH * 2, 8);
    g.fill();
    // Wheels.
    g.fillStyle = '#16181d';
    const wy = CAR_HALF_WIDTH - 1;
    for (const [wx, wyy] of [[-15, -wy], [13, -wy], [-15, wy], [13, wy]]) {
      g.fillRect(wx - 6, wyy - 4, 12, 8);
    }
    // Body: nose, cockpit, rear wing — a silhouette you can tell apart.
    const grad = g.createLinearGradient(0, -CAR_HALF_WIDTH, 0, CAR_HALF_WIDTH);
    grad.addColorStop(0, car.def.color);
    grad.addColorStop(0.5, car.def.accent);
    grad.addColorStop(1, car.def.color);
    g.fillStyle = grad;
    g.beginPath();
    g.roundRect(-CAR_HALF_LENGTH, -CAR_HALF_WIDTH, CAR_HALF_LENGTH * 2, CAR_HALF_WIDTH * 2, 9);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 2;
    g.stroke();
    // Nose stripe.
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillRect(8, -3, 14, 6);
    // Windshield + roof.
    g.fillStyle = '#1b2433';
    g.beginPath();
    g.roundRect(-4, -9, 12, 18, 4);
    g.fill();
    g.fillStyle = car.def.color;
    g.beginPath();
    g.roundRect(-14, -8, 9, 16, 3);
    g.fill();
    // Rear wing.
    g.fillStyle = '#14161c';
    g.fillRect(-CAR_HALF_LENGTH - 3, -CAR_HALF_WIDTH - 2, 5, CAR_HALF_WIDTH * 2 + 4);
    g.fillStyle = car.def.accent;
    g.fillRect(-CAR_HALF_LENGTH - 3, -CAR_HALF_WIDTH - 2, 5, 3);
    g.fillRect(-CAR_HALF_LENGTH - 3, CAR_HALF_WIDTH - 1, 5, 3);
    // Headlights.
    g.fillStyle = '#fff6c9';
    g.fillRect(CAR_HALF_LENGTH - 2, -CAR_HALF_WIDTH + 3, 3, 4);
    g.fillRect(CAR_HALF_LENGTH - 2, CAR_HALF_WIDTH - 7, 3, 4);
    g.restore();
    // Name tag above rivals; a marker above the player.
    g.save();
    g.translate(car.x, car.y - CAR_HALF_WIDTH - 16);
    g.font = 'bold 13px Arial, sans-serif';
    g.textAlign = 'center';
    if (isPlayer) {
      g.fillStyle = '#ff5c1f';
      g.beginPath();
      g.moveTo(0, 8);
      g.lineTo(-7, -4);
      g.lineTo(7, -4);
      g.closePath();
      g.fill();
    } else {
      const label = car.def.name;
      const tw = g.measureText(label).width;
      g.fillStyle = 'rgba(10,12,18,0.72)';
      g.beginPath();
      g.roundRect(-tw / 2 - 6, -11, tw + 12, 17, 8);
      g.fill();
      g.fillStyle = '#fff';
      g.fillText(label, 0, 2);
    }
    g.restore();
    void time;
  }

  function drawSpeedLines(g, speed) {
    const s = Math.min(1, Math.max(0, (Math.abs(speed) - 300) / 260));
    if (s <= 0) return;
    g.save();
    g.globalAlpha = 0.35 * s;
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 22; i += 1) {
      const edge = rnd();
      const along = rnd() * w;
      const len = 40 + rnd() * 90 * s;
      g.beginPath();
      if (edge < 0.5) { // top / bottom edges, horizontal streaks
        const y = edge < 0.25 ? rnd() * 60 : h - rnd() * 60;
        g.moveTo(along, y);
        g.lineTo(along + len, y);
      } else {
        const x = edge < 0.75 ? rnd() * 60 : w - rnd() * 60;
        g.moveTo(x, along);
        g.lineTo(x, along + len);
      }
      g.stroke();
    }
    g.restore();
  }

  /** Paint one frame of the world (no HUD — hud.js draws that on top).
   * `snap` jumps the camera straight to the player: used by the screenshot
   * scenes, which paint only a couple of frames and cannot wait for the
   * camera to ease in. */
  function drawWorld(state, time, snap = false) {
    if (!groundReady) paintGround(state.track);
    const player = state.cars[state.cars.length - 1];
    // Camera: follow the player, look ahead along the heading, ease with speed.
    const speedRatio = Math.min(1, Math.abs(player.speed) / 560);
    const targetZoom = 0.88 - speedRatio * 0.14;
    zoom += (targetZoom - zoom) * 0.06;
    const look = 90 + speedRatio * 130;
    const tx = player.x + Math.cos(player.angle) * look;
    const ty = player.y + Math.sin(player.angle) * look;
    if (snap) {
      camX = tx;
      camY = ty;
      zoom = targetZoom;
    } else {
      camX += (tx - camX) * 0.12;
      camY += (ty - camY) * 0.12;
    }
    // Title screen: slow orbit around the circuit instead of the grid.
    if (state.screen === 'title') {
      const t = time * 0.00004;
      const idx = Math.floor(t * state.track.count) % state.track.count;
      const s = state.track.samples[idx];
      camX = s[0];
      camY = s[1];
      zoom += (0.62 - zoom) * 0.04;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#5d8f43';
    ctx.fillRect(0, 0, w, h);
    const view = {
      x0: camX - w / 2 / zoom,
      y0: camY - h / 2 / zoom,
      x1: camX + w / 2 / zoom,
      y1: camY + h / 2 / zoom,
    };
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
    const gx = Math.max(0, view.x0 - groundOx);
    const gy = Math.max(0, view.y0 - groundOy);
    const gw = Math.min(ground.width - gx, view.x1 - view.x0 + 40);
    const gh = Math.min(ground.height - gy, view.y1 - view.y0 + 40);
    if (gw > 0 && gh > 0) {
      ctx.drawImage(ground, gx, gy, gw, gh, gx + groundOx, gy + groundOy, gw, gh);
    }
    drawTrack(ctx, state.track, view);
    drawScenery(ctx, state.track, view);
    drawSkidMarks(ctx, state);
    drawParticles(ctx, state);
    // Cars, furthest first so the player draws on top.
    const sorted = [...state.cars].sort((a, b) => (a === player ? 1 : b === player ? -1 : 0));
    for (const car of sorted) drawCar(ctx, car, car === player, time);
    ctx.restore();
    drawSpeedLines(ctx, player.speed);
    // Sunset vignette.
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(255,120,40,0)');
    vg.addColorStop(1, 'rgba(255,90,20,0.10)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    return { w, h, zoom, camX, camY };
  }

  return {
    drawWorld,
    get size() { return { w, h }; },
    speedKmh(speed) { return Math.round(Math.abs(speed) * SPEED_SCALE); },
  };
}
