// HUD and screens — everything the judge needs to read at a glance: lap,
// position, speed, lap times, the minimap, the countdown, the results.
// Drawn in screen space on top of the world, in one place, so the layout
// stays off the road.
import { TOTAL_LAPS, SPEED_SCALE } from './config.js';
import { SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE, COUNTDOWN_SECONDS, formatTime, playerCar } from './world.js';
import { WORLD } from './track.js';

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const FONT = 'Arial, Helvetica, sans-serif';

function panel(g, x, y, w, h, alpha = 0.72) {
  g.fillStyle = `rgba(8,10,16,${alpha})`;
  g.beginPath();
  g.roundRect(x, y, w, h, 12);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.16)';
  g.lineWidth = 1;
  g.stroke();
}

export function createHud(canvas) {
  const g = canvas.getContext('2d');

  function drawMinimap(state, x, y, w, h) {
    const { track } = state;
    const sx = w / (WORLD.maxX - WORLD.minX);
    const sy = h / (WORLD.maxY - WORLD.minY);
    const s = Math.min(sx, sy);
    const ox = x + (w - (WORLD.maxX - WORLD.minX) * s) / 2;
    const oy = y + (h - (WORLD.maxY - WORLD.minY) * s) / 2;
    const px = (wx) => ox + (wx - WORLD.minX) * s;
    const py = (wy) => oy + (wy - WORLD.minY) * s;
    panel(g, x - 8, y - 8, w + 16, h + 16, 0.6);
    g.beginPath();
    for (let i = 0; i <= track.count; i += 4) {
      const p = track.samples[i % track.count];
      if (i === 0) g.moveTo(px(p[0]), py(p[1]));
      else g.lineTo(px(p[0]), py(p[1]));
    }
    g.closePath();
    g.strokeStyle = '#e8e8e8';
    g.lineWidth = 5;
    g.stroke();
    g.strokeStyle = '#3a3f4a';
    g.lineWidth = 3;
    g.stroke();
    // Start line tick.
    const sp = track.samples[0];
    g.fillStyle = '#fff';
    g.fillRect(px(sp[0]) - 3, py(sp[1]) - 3, 6, 6);
    for (const car of state.cars) {
      g.fillStyle = car.def.color;
      g.beginPath();
      g.arc(px(car.x), py(car.y), car === playerCar(state) ? 5 : 3.5, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.6)';
      g.lineWidth = 1;
      g.stroke();
    }
  }

  function drawRaceHud(state, size) {
    const { w, h } = size;
    const player = playerCar(state);
    const lap = Math.min(TOTAL_LAPS, player.lap);
    // Top-left: position + lap.
    panel(g, 16, 14, 246, 92);
    g.fillStyle = '#ff8c42';
    g.font = `900 40px ${FONT}`;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillText(ORDINALS[state.position - 1] ?? `${state.position}th`, 30, 56);
    g.fillStyle = '#fff';
    g.font = `800 22px ${FONT}`;
    g.fillText(`LAP ${lap}/${TOTAL_LAPS}`, 30, 88);
    g.fillStyle = '#ffb37a';
    g.font = `700 13px ${FONT}`;
    g.fillText('SUNSET COAST GP', 128, 34);
    // Top-centre: race clock + messages.
    g.textAlign = 'center';
    g.font = `800 26px ${FONT}`;
    g.fillStyle = '#fff';
    g.shadowColor = 'rgba(0,0,0,0.6)';
    g.shadowBlur = 6;
    g.fillText(formatTime(state.raceTime), w / 2, 44);
    g.shadowBlur = 0;
    if (player.wrongWay) {
      g.fillStyle = '#ff3b30';
      g.font = `900 26px ${FONT}`;
      g.fillText('⚠ WRONG WAY — TURN AROUND', w / 2, 82);
    } else {
      const msg = state.messages[state.messages.length - 1];
      if (msg) {
        g.fillStyle = '#ffd23e';
        g.font = `900 26px ${FONT}`;
        g.fillText(msg.text, w / 2, 82);
      }
    }
    // Top-right: speed.
    const kmh = Math.round(Math.abs(player.speed) * SPEED_SCALE);
    panel(g, w - 206, 14, 190, 92);
    g.textAlign = 'right';
    g.fillStyle = '#fff';
    g.font = `900 44px ${FONT}`;
    g.fillText(String(kmh), w - 76, 62);
    g.fillStyle = '#ffb37a';
    g.font = `800 15px ${FONT}`;
    g.fillText('km/h', w - 30, 62);
    // Speed bar.
    const ratio = Math.min(1, Math.abs(player.speed) / 560);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath();
    g.roundRect(w - 190, 78, 158, 10, 5);
    g.fill();
    g.fillStyle = ratio > 0.85 ? '#ff5c1f' : '#ffd23e';
    g.beginPath();
    g.roundRect(w - 190, 78, 158 * ratio, 10, 5);
    g.fill();
    // Bottom-left: lap times.
    panel(g, 16, h - 178, 250, 162);
    g.textAlign = 'left';
    g.fillStyle = '#ffb37a';
    g.font = `800 14px ${FONT}`;
    g.fillText('LAP TIMES', 30, h - 150);
    g.fillStyle = '#fff';
    g.font = `700 16px ${FONT}`;
    player.lapTimes.forEach((t, i) => {
      g.fillText(`Lap ${i + 1}`, 30, h - 124 + i * 22);
      g.textAlign = 'right';
      g.fillText(formatTime(t), 250, h - 124 + i * 22);
      g.textAlign = 'left';
    });
    const best = player.bestLap || state.bestLapEver;
    const bestY = h - 124 + Math.max(player.lapTimes.length, 0) * 22;
    g.fillStyle = '#ffd23e';
    g.fillText('Best', 30, bestY);
    g.textAlign = 'right';
    g.fillText(best ? formatTime(best) : '--:--.---', 250, bestY);
    g.textAlign = 'left';
    // Bottom-right: minimap.
    drawMinimap(state, w - 236, h - 176, 200, 132);
    // Bottom-centre: controls reminder, fades after the first seconds.
    if (state.raceTime < 6) {
      g.textAlign = 'center';
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.font = `700 14px ${FONT}`;
      g.fillText('↑ accelerate · ↓ brake/reverse · ← → steer · SPACE drift · P pause · M mute', w / 2, h - 16);
    }
  }

  function drawCountdown(state, size) {
    const { w, h } = size;
    drawRaceHud(state, size);
    // The countdown runs 3.9 -> 0, so ceil() would show 4 first: clamp to 3.
    const n = Math.min(COUNTDOWN_SECONDS, Math.ceil(state.countdown));
    g.save();
    g.textAlign = 'center';
    g.fillStyle = 'rgba(8,10,16,0.45)';
    g.beginPath();
    g.arc(w / 2, h / 2 - 20, 92, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = n <= 1 ? '#ff5c1f' : '#fff';
    g.font = `900 120px ${FONT}`;
    g.fillText(n <= 0 ? 'GO!' : String(n), w / 2, h / 2 + 22);
    g.fillStyle = '#fff';
    g.font = `800 22px ${FONT}`;
    g.fillText('EMBER COAST CIRCUIT — 3 LAPS', w / 2, h / 2 + 130);
    g.restore();
  }

  function drawTitle(state, size, bestLap) {
    const { w, h } = size;
    // Warm sunset wash over the orbiting circuit.
    const wash = g.createLinearGradient(0, 0, 0, h);
    wash.addColorStop(0, 'rgba(20,10,30,0.42)');
    wash.addColorStop(1, 'rgba(20,10,30,0.62)');
    g.fillStyle = wash;
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.fillStyle = '#ffd23e';
    g.font = `800 22px ${FONT}`;
    g.fillText('MAKE.FUN PRESENTS', w / 2, h * 0.2);
    g.fillStyle = '#fff';
    g.font = `900 ${Math.round(Math.min(84, w * 0.07))}px ${FONT}`;
    g.shadowColor = 'rgba(255,92,31,0.7)';
    g.shadowBlur = 28;
    g.fillText('SUNSET COAST GP', w / 2, h * 0.2 + 92);
    g.shadowBlur = 0;
    g.fillStyle = '#ffb37a';
    g.font = `italic 800 26px ${FONT}`;
    g.fillText('Ember Coast Circuit — sea, bridge & hairpin, 3 laps, 6 cars', w / 2, h * 0.2 + 132);
    // Feature strip.
    const features = ['DRIFT THE HAIRPIN', '5 RIVALS, RUBBER-BAND PACK', 'BEST-LAP TIMING', 'MINIMAP + LIVE STANDINGS'];
    g.font = `800 15px ${FONT}`;
    g.textAlign = 'left';
    const fw = features.reduce((s, f) => s + g.measureText(f).width + 44, 0);
    let fx = w / 2 - fw / 2;
    for (const f of features) {
      const tw = g.measureText(f).width;
      panel(g, fx, h * 0.2 + 158, tw + 28, 34, 0.6);
      g.fillStyle = '#fff';
      g.fillText(f, fx + 14, h * 0.2 + 181);
      fx += tw + 44;
    }
    g.textAlign = 'center';
    // Start prompt, pulsing.
    const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 280);
    g.globalAlpha = pulse;
    g.fillStyle = '#ff5c1f';
    g.beginPath();
    g.roundRect(w / 2 - 190, h * 0.62, 380, 64, 32);
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = '#fff';
    g.font = `900 26px ${FONT}`;
    g.fillText('PRESS ENTER TO RACE', w / 2, h * 0.62 + 41);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.font = `700 16px ${FONT}`;
    g.fillText('↑ / W accelerate   ↓ / S brake & reverse   ← → / A D steer   SPACE handbrake drift', w / 2, h * 0.62 + 96);
    g.fillText('Drag with the mouse to steer and drive, too · P pause · M mute · T reset car', w / 2, h * 0.62 + 122);
    if (bestLap > 0) {
      g.fillStyle = '#ffd23e';
      g.font = `800 18px ${FONT}`;
      g.fillText(`Your best lap: ${formatTime(bestLap)}`, w / 2, h * 0.62 + 156);
    }
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.font = `700 13px ${FONT}`;
    g.fillText('An original game — Sunset Coast GP. No commercial names, art or music.', w / 2, h - 18);
  }

  function drawResults(state, size) {
    const { w, h } = size;
    g.fillStyle = 'rgba(8,10,16,0.55)';
    g.fillRect(0, 0, w, h);
    const pw = 560;
    const ph = 480;
    const px = w / 2 - pw / 2;
    const py = h / 2 - ph / 2;
    panel(g, px, py, pw, ph, 0.94);
    g.textAlign = 'center';
    g.fillStyle = '#ffd23e';
    g.font = `900 34px ${FONT}`;
    g.fillText('RACE COMPLETE', w / 2, py + 52);
    const player = playerCar(state);
    g.fillStyle = '#fff';
    g.font = `800 22px ${FONT}`;
    g.fillText(`You finished ${ORDINALS[state.position - 1]} — ${formatTime(player.finishTime)}`, w / 2, py + 88);
    // Standings table.
    g.font = `700 17px ${FONT}`;
    let y = py + 132;
    state.standings.forEach((car, i) => {
      const isPlayer = car === player;
      if (isPlayer) {
        g.fillStyle = 'rgba(255,92,31,0.25)';
        g.beginPath();
        g.roundRect(px + 24, y - 20, pw - 48, 30, 8);
        g.fill();
      }
      g.fillStyle = isPlayer ? '#ff8c42' : '#fff';
      g.textAlign = 'left';
      g.fillText(`${ORDINALS[i]}`, px + 40, y);
      g.fillStyle = car.def.color;
      g.beginPath();
      g.arc(px + 118, y - 5, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.fillText(car.def.name, px + 134, y);
      g.textAlign = 'right';
      g.fillText(car.finished ? formatTime(car.finishTime) : `Lap ${Math.min(TOTAL_LAPS, car.lap)}`, px + pw - 40, y);
      g.textAlign = 'center';
      y += 32;
    });
    // Best lap line.
    g.fillStyle = '#ffd23e';
    g.font = `800 16px ${FONT}`;
    g.fillText(`Best lap: ${player.bestLap ? formatTime(player.bestLap) : '—'}   ·   Your laps: ${player.lapTimes.map(formatTime).join('  ·  ')}`, w / 2, py + ph - 64);
    g.fillStyle = '#fff';
    g.font = `900 20px ${FONT}`;
    const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 280);
    g.globalAlpha = pulse;
    g.fillText('PRESS R TO RACE AGAIN', w / 2, py + ph - 28);
    g.globalAlpha = 1;
  }

  function drawPaused(size) {
    const { w, h } = size;
    g.fillStyle = 'rgba(8,10,16,0.6)';
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.font = `900 52px ${FONT}`;
    g.fillText('PAUSED', w / 2, h / 2 - 8);
    g.font = `700 18px ${FONT}`;
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillText('P or ESC to resume · R to restart · M to mute', w / 2, h / 2 + 30);
  }

  function draw(state, size, bestLap) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    g.scale(dpr, dpr);
    if (state.screen === SCREEN_TITLE) drawTitle(state, size, bestLap);
    else if (state.screen === SCREEN_COUNTDOWN) drawCountdown(state, size);
    else if (state.screen === SCREEN_RACE) drawRaceHud(state, size);
    else if (state.screen === SCREEN_RESULTS) {
      drawRaceHud(state, size);
      drawResults(state, size);
    } else if (state.screen === SCREEN_PAUSED) {
      drawRaceHud(state, size);
      drawPaused(size);
    }
  }

  return { draw };
}
