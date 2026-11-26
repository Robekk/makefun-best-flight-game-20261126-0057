// Meridian Post — the controls: keyboard first, mouse as a second
// stick. Everything is read as a smooth axis between -1 and 1 so the
// aeroplane answers the hand instead of snapping at it.

const keys = new Set();
const mouse = { active: false, x: 0, y: 0 };
const touch = { thr: 0, brake: false };
let cameraToggle = false;
let anyKey = false;

function holdButton(id, on, off) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); on(); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, off);
}

export function initInput(canvas) {
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyC' && !keys.has('KeyC')) cameraToggle = true;
    keys.add(e.code);
    anyKey = true;
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointerdown', (e) => { mouse.active = true; mouse.x = e.clientX; mouse.y = e.clientY; });
  addEventListener('pointerup', () => { mouse.active = false; });
  addEventListener('pointermove', (e) => {
    if (!mouse.active) return;
    mouse.x = e.clientX; mouse.y = e.clientY;
  });
  // Touch buttons: throttle is a hold, the brake is a hold, the
  // camera is a tap. The stick itself is the steering finger.
  holdButton('t-thr-up', () => { touch.thr = 1; }, () => { if (touch.thr > 0) touch.thr = 0; });
  holdButton('t-thr-dn', () => { touch.thr = -1; }, () => { if (touch.thr < 0) touch.thr = 0; });
  holdButton('t-brk', () => { touch.brake = true; }, () => { touch.brake = false; });
  const cam = document.getElementById('t-cam');
  if (cam) cam.addEventListener('pointerdown', (e) => { e.preventDefault(); cameraToggle = true; });
}

function axis(negCode, posCode) {
  return (keys.has(posCode) ? 1 : 0) - (keys.has(negCode) ? 1 : 0);
}

// The stick, this frame: pitch (+ = nose up), roll (+ = bank right),
// rudder, throttle movement and the brake.
export function readStick() {
  let pitch = axis('ArrowDown', 'ArrowUp');
  let roll = axis('ArrowLeft', 'ArrowRight');
  if (mouse.active) {
    const nx = (mouse.x / innerWidth - 0.5) * 2;
    const ny = (mouse.y / innerHeight - 0.5) * 2;
    roll += Math.max(-1, Math.min(1, nx * 1.4));
    pitch += Math.max(-1, Math.min(1, -ny * 1.4));
  }
  return {
    pitch: Math.max(-1, Math.min(1, pitch)),
    roll: Math.max(-1, Math.min(1, roll)),
    rudder: axis('KeyQ', 'KeyE'),
    throttleDelta: Math.max(-1, Math.min(1, axis('KeyS', 'KeyW') + touch.thr)),
    brake: keys.has('Space') || touch.brake,
  };
}

export function takeCameraToggle() {
  const t = cameraToggle;
  cameraToggle = false;
  return t;
}

export function takeAnyKey() {
  const k = anyKey;
  anyKey = false;
  return k;
}
