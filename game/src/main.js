// Meridian Post — the game itself: boot the archipelago, run the
// roster, fly the sortie, chalk the debrief. Everything else lives in
// its own file; this one only conducts.
//
// Demo views for screenshots (renders of the game's own code, flown by
// a simple autopilot): ?demo=chase | cockpit | coast | title

import * as THREE from 'three';
import { buildWorld, buildRings, STRIPS } from './world.js';
import { buildPlane, newFlightState, stepFlight, posePlane } from './plane.js';
import { SORTIES, SortieRun, windAt } from './missions.js';
import { initInput, readStick, takeCameraToggle } from './input.js';
import { updateCamera } from './camera.js';
import { showHud, setMission, showBanner, updateHud, showCockpit, paintCockpitGauges, toKt, toFt } from './hud.js';
import { SoundBox } from './audio.js';

const params = new URLSearchParams(location.search);
const demo = params.get('demo');

const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 20000);
const { clouds } = buildWorld(scene);
const plane = buildPlane();
scene.add(plane);
const rings = buildRings(scene, 4);
const sound = new SoundBox();
initInput(renderer.domElement);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

let mode = 'title';            // title | flying | debrief
let camMode = 'chase';         // chase | cockpit
let flight = null;
let run = null;
let selected = 0;
let endTimer = -1;
const windVec = new THREE.Vector3();

// ——— Title screen ———
const listEl = document.getElementById('sortie-list');
SORTIES.forEach((sortie, i) => {
  const div = document.createElement('div');
  div.className = 'sortie' + (i === selected ? ' sel' : '');
  div.innerHTML = `<b>${sortie.name}</b><small>${sortie.brief}</small>`;
  div.addEventListener('click', () => {
    selected = i;
    listEl.querySelectorAll('.sortie').forEach((el, j) => el.classList.toggle('sel', j === i));
  });
  listEl.appendChild(div);
});
document.getElementById('fly-btn').addEventListener('click', () => { sound.start(); startSortie(selected); });
document.getElementById('again-btn').addEventListener('click', backToTitle);

function parkAtStrip(stripIndex) {
  flight = newFlightState(STRIPS[stripIndex]);
  flight.fuel = SORTIES[selected].startFuel;
  posePlane(plane, flight);
}

function startSortie(i) {
  selected = i;
  const sortie = SORTIES[i];
  flight = newFlightState(STRIPS[sortie.startStrip]);
  flight.fuel = sortie.startFuel;
  run = new SortieRun(sortie, rings);
  document.getElementById('title-screen').classList.add('hidden');
  document.getElementById('debrief').classList.add('hidden');
  showHud(true);
  setMission(sortie.name.toUpperCase(), run.objectiveText(), sortie.brief);
  showBanner('The mail must get through.', 2.6);
  mode = 'flying';
  endTimer = -1;
}

function backToTitle() {
  document.getElementById('debrief').classList.add('hidden');
  document.getElementById('title-screen').classList.remove('hidden');
  showHud(false);
  showCockpit(false);
  plane.visible = true;
  rings.forEach((r) => (r.visible = false));
  parkAtStrip(SORTIES[selected].startStrip);
  mode = 'title';
}

function showDebrief() {
  const d = run.debrief(flight);
  const title = document.getElementById('debrief-title');
  title.textContent = run.failed ? 'THE POST IS LOST' : 'MAIL DELIVERED';
  const rows = document.getElementById('debrief-rows');
  const failNote = run.failed ? `<div class="row"><span>What happened</span><span>${run.failWhy}</span></div>` : '';
  const flightRows = d.rows.map(([k, v]) => `<div class="row"><span>${k}</span><span>${v}</span></div>`).join('');
  const totalRow = run.failed ? '' : `<div class="row total"><span>Total</span><span>${d.total}</span></div>`;
  rows.innerHTML = failNote + flightRows + totalRow +
    `<div class="row"><span>Flight time</span><span>${Math.floor(flight.elapsed / 60)}:${String(Math.floor(flight.elapsed % 60)).padStart(2, '0')}</span></div>`;
  document.getElementById('debrief').classList.remove('hidden');
  showHud(false);
  showCockpit(false);
  plane.visible = true;
  mode = 'debrief';
}

// ——— Demo setups: park the story mid-flight for the screenshots ———
function setupDemo(kind) {
  document.getElementById('title-screen').classList.add('hidden');
  showHud(true);
  const sortie = SORTIES[0];
  flight = newFlightState(STRIPS[0]);
  run = new SortieRun(sortie, rings);
  if (kind === 'chase') {
    flight.pos.set(-1738, 124, 445);
    // Aim the nose at the first ring: heading solves (sin h, -cos h).
    const dx = -1750 - flight.pos.x, dz = 300 - flight.pos.z;
    flight.heading = Math.atan2(dx, -dz);
    flight.speed = 34; flight.throttle = 0.72; flight.onGround = false; flight.pitch = 0.02;
    setMission('SORTIE 1 — FIRST POST', run.objectiveText(), 'The brass rings hang over the bay.');
  } else if (kind === 'cockpit') {
    camMode = 'cockpit';
    const strip = STRIPS[0];
    flight.pos.set(strip.x - Math.sin(strip.heading) * 620, strip.height + 68, strip.z + Math.cos(strip.heading) * 620);
    flight.heading = strip.heading;
    flight.speed = 30; flight.throttle = 0.38; flight.onGround = false; flight.pitch = -0.09;
    setMission('SORTIE 1 — FIRST POST', 'Land back at Meridian Field', 'Lined up on final. Speed 58 kt, sink gentle.');
  } else if (kind === 'coast') {
    flight.pos.set(1050, 165, 1080);
    flight.heading = 2.25; flight.roll = 0.42;
    flight.speed = 41; flight.throttle = 0.8; flight.onGround = false;
    setMission('SORTIE 2 — THE ISLAND HOP', 'Deliver at Gull Rock Strip', 'Gull Rock ahead, lighthouse on the point.');
  }
  posePlane(plane, flight);
  mode = 'flying';
}

// A steady-handed autopilot for the demo views: hold the heading and
// altitude it was given, throttle set, and let the world go by.
function demoStick() {
  return { pitch: 0.02, roll: 0, rudder: 0, throttleDelta: 0, brake: false };
}

if (demo) setupDemo(demo);
else parkAtStrip(0);

// ——— The loop ———
const clock = new THREE.Clock();
let titleAngle = 0;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  clouds.rotation.y += dt * 0.004;

  if (mode === 'title') {
    titleAngle += dt * 0.03;
    const cx = -1500 + Math.cos(titleAngle) * 1500;
    const cz = 1200 + Math.sin(titleAngle) * 1500;
    camera.position.set(cx, 330, cz);
    camera.lookAt(-1400, 40, 900);
    renderer.render(scene, camera);
    return;
  }

  if (mode === 'flying' && flight) {
    if (takeCameraToggle()) camMode = camMode === 'chase' ? 'cockpit' : 'chase';
    const stick = demo ? demoStick() : readStick();
    const wind = run && run.sortie.wind ? windAt(flight.elapsed, windVec) : null;
    // The coast demo holds its banked pose; the others fly themselves.
    const events = demo === 'coast' ? [] : stepFlight(flight, stick, dt, wind);
    posePlane(plane, flight);

    if (run) {
      const before = run.score;
      const banner = run.update(flight, events);
      if (banner) {
        showBanner(banner, banner.length > 40 ? 3.6 : 2.2);
        if (banner.startsWith('Ring')) sound.ring();
        setMission(run.sortie.name.toUpperCase(), run.objectiveText(), '');
      }
      for (const ev of events) {
        if (ev.type === 'touchedDown') sound.thud(ev.quality === 'heavy');
        if (ev.type === 'crashed') sound.crash();
        if (ev.type === 'tookOff' && run.step?.type !== 'takeoff') { /* the climb speaks for itself */ }
      }
      if (run.score !== before && run.done) sound.fanfare();
      if ((run.done || run.failed) && endTimer < 0) endTimer = 1.8;
      if (endTimer > 0) {
        endTimer -= dt;
        if (endTimer <= 0) showDebrief();
      }
    }

    // Cockpit view: the aeroplane's body is all around the pilot, so
    // the mesh steps aside and the panel overlay takes its place.
    plane.visible = camMode !== 'cockpit';
    showCockpit(camMode === 'cockpit');
    if (camMode === 'cockpit') {
      paintCockpitGauges(toKt(flight.speed), toFt(Math.max(0, flight.pos.y - 2.1)), flight.pitch, flight.roll);
    }
    updateCamera(camera, plane, flight, camMode, dt);
    updateHud(flight, run ? run.score : 0, dt);
    sound.follow(flight);
  }
  renderer.render(scene, camera);
}
frame();
