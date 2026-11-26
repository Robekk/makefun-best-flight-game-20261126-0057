// Meridian Post — the heads-up display: the four numbers a pilot flies
// by, the compass tape across the top, and the three bars that decide
// whether the sortie comes home (throttle, fuel, hull).

const $ = (id) => document.getElementById(id);
const CARDS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
let tapeBuilt = false;
let bannerTimer = 0;

function buildTape() {
  const tape = $('compass-tape');
  let html = '';
  for (let rep = 0; rep < 3; rep++) {
    for (let d = 0; d < 360; d += 15) {
      const card = d % 45 === 0;
      const label = d % 90 === 0 ? CARDS[d / 45] : String(d).padStart(3, '0');
      html += `<b class="${card ? 'card' : ''}">${label}</b>`;
    }
  }
  tape.innerHTML = html;
  tapeBuilt = true;
}

// Conversions the whole game shares: metres and m/s on the inside,
// feet and knots on the dials, the way real instruments read.
export const toKt = (ms) => ms * 1.94384;
export const toFt = (m) => m * 3.28084;

export function showHud(on) {
  $('hud').classList.toggle('hidden', !on);
}

export function setMission(title, text, sub) {
  $('mission-title').textContent = title;
  $('mission-text').textContent = text;
  $('mission-sub').textContent = sub || '';
}

export function showBanner(text, seconds = 2.2) {
  const b = $('banner');
  b.textContent = text;
  b.classList.remove('hidden');
  bannerTimer = seconds;
}

export function updateHud(s, score, dt) {
  if (!tapeBuilt) buildTape();
  $('g-speed').textContent = String(Math.round(toKt(s.speed)));
  $('g-alt').textContent = String(Math.round(toFt(Math.max(0, s.pos.y - 2.1))));
  const hdg = ((THREE_DEG(s.heading) % 360) + 360) % 360;
  $('g-hdg').textContent = `${String(Math.round(hdg)).padStart(3, '0')}°`;
  $('g-hdg-card').textContent = CARDS[Math.round(hdg / 45) % 8];
  const vs = Math.round(toFt(s.vspeed) * 60);
  $('g-vs').textContent = (vs > 0 ? '+' : '') + String(vs);
  $('bar-throttle').style.width = `${Math.round(s.throttle * 100)}%`;
  $('bar-fuel').style.width = `${Math.round(s.fuel)}%`;
  $('bar-fuel').style.background = s.fuel < 22 ? '#c0392b' : '#57b26a';
  $('bar-hull').style.width = `${Math.round(100 - s.damage)}%`;
  $('bar-hull').style.background = s.damage > 60 ? '#c0392b' : '#7fb3d5';
  $('score').textContent = String(score);
  const t = Math.floor(s.elapsed);
  $('timer').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  $('warn').classList.toggle('hidden', !s.stall);
  // Compass tape: 60px per 15°, three wraps so it never runs out.
  const tape = $('compass-tape');
  const px = 150 - (hdg / 15) * 60 - 24 * 60;
  tape.style.transform = `translateX(${px}px)`;
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) $('banner').classList.add('hidden');
  }
}

function THREE_DEG(rad) { return rad * 180 / Math.PI; }

// ——— The cockpit panel: three dials painted on 2D canvases ———
export function showCockpit(on) {
  $('cockpit').classList.toggle('hidden', !on);
}

function dial(ctx, value, max, sub) {
  const C = 64, R = 56;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#f3ecd9';
  ctx.beginPath(); ctx.arc(C, C, R + 4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#23272b'; ctx.lineWidth = 2;
  ctx.fillStyle = '#23272b'; ctx.textAlign = 'center';
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * (R - 9), C + Math.sin(a) * (R - 9));
    ctx.lineTo(C + Math.cos(a) * R, C + Math.sin(a) * R);
    ctx.stroke();
    if (i % 2 === 0) {
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(String(Math.round(max * i / 10)), C + Math.cos(a) * (R - 20), C + Math.sin(a) * (R - 20) + 4);
    }
  }
  const a = Math.PI * 0.75 + Math.min(1, Math.max(0, value / max)) * Math.PI * 1.5;
  ctx.strokeStyle = '#b03a2a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(C, C); ctx.lineTo(C + Math.cos(a) * (R - 8), C + Math.sin(a) * (R - 8)); ctx.stroke();
  ctx.fillStyle = '#23272b';
  ctx.beginPath(); ctx.arc(C, C, 4, 0, Math.PI * 2); ctx.fill();
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(sub, C, C + 30);
}

function attitude(ctx, pitchRad, rollRad) {
  const C = 64, R = 58;
  ctx.save();
  ctx.beginPath(); ctx.arc(C, C, R, 0, Math.PI * 2); ctx.clip();
  ctx.translate(C, C); ctx.rotate(-rollRad);
  const lift = pitchRad * 110;
  ctx.fillStyle = '#7db3d9'; ctx.fillRect(-R, -R, R * 2, R + lift);
  ctx.fillStyle = '#8a6b45'; ctx.fillRect(-R, lift, R * 2, R * 2 - lift);
  ctx.strokeStyle = '#f3ecd9'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-R, lift); ctx.lineTo(R, lift); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(C - 18, C); ctx.lineTo(C - 5, C); ctx.lineTo(C, C + 5); ctx.lineTo(C + 5, C); ctx.lineTo(C + 18, C); ctx.stroke();
  ctx.strokeStyle = '#23272b'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(C, C, R, 0, Math.PI * 2); ctx.stroke();
}

// Called each frame in cockpit view with the same numbers the HUD shows.
export function paintCockpitGauges(speedKt, altFt, pitchRad, rollRad) {
  dial($('cg-asi').getContext('2d'), speedKt, 140, `${Math.round(speedKt)} kt`);
  dial($('cg-alt').getContext('2d'), altFt, 3000, `${Math.round(altFt)} ft`);
  attitude($('cg-att').getContext('2d'), pitchRad, rollRad);
}
