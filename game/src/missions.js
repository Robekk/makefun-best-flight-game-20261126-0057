// Meridian Post — the sorties: three jobs on the post office roster,
// each a small story. Fly rings for the joy of it, land on strips to
// deliver, and watch the fuel — a sortie is a chain of decisions, and
// the score remembers every one of them.

import * as THREE from 'three';
import { STRIPS } from './world.js';

export const SORTIES = [
  {
    id: 'first-post',
    name: 'Sortie 1 — First Post',
    brief: 'Your first morning on the roster. Take off from Meridian Field, fly the four brass rings out over the bay, and land back home. Gently.',
    startStrip: 0,
    startFuel: 100,
    wind: false,
    steps: [
      { type: 'rings', label: 'Fly the brass rings over the bay', points: [
        [-1750, 120, 300], [-1200, 150, -350], [-350, 130, -250], [-950, 110, 620],
      ] },
      { type: 'land', strip: 0, label: 'Land back at Meridian Field' },
    ],
  },
  {
    id: 'island-hop',
    name: 'Sortie 2 — The Island Hop',
    brief: 'Mail for both neighbours. Land at Gull Rock, then at Far Meridian, then bring her home to Meridian. She refuels while parked — if you stop long enough.',
    startStrip: 0,
    startFuel: 100,
    wind: false,
    steps: [
      { type: 'land', strip: 1, label: 'Deliver at Gull Rock Strip', mail: true },
      { type: 'takeoff', label: 'Take off again — the post waits for no one' },
      { type: 'land', strip: 2, label: 'Deliver at Far Meridian Strip', mail: true },
      { type: 'takeoff', label: 'Take off for home' },
      { type: 'land', strip: 0, label: 'Land back at Meridian Field' },
    ],
  },
  {
    id: 'storm-ledger',
    name: 'Sortie 3 — The Storm Ledger',
    brief: 'A gusty crosswind, half a tank, and the tax ledgers must reach Meridian by dusk. Three rings mark the safe line through the weather. Start at Far Meridian.',
    startStrip: 2,
    startFuel: 55,
    wind: true,
    steps: [
      { type: 'rings', label: 'Thread the rings on the weather line', points: [
        [-250, 170, -1300], [-900, 150, -500], [-1350, 130, 250],
      ] },
      { type: 'land', strip: 0, label: 'Deliver the ledgers at Meridian Field' },
    ],
  },
];

const LANDING_POINTS = { grease: 300, firm: 200, heavy: 120 };

// A running sortie: which step we are on, which rings are lit, and the
// score so far. The main loop feeds it flight events; it answers with
// banners and score changes.
export class SortieRun {
  constructor(sortie, rings) {
    this.sortie = sortie;
    this.rings = rings;
    this.stepIndex = 0;
    this.ringsHit = 0;
    this.score = 0;
    this.deliveries = 0;
    this.done = false;
    this.failed = false;
    this.failWhy = '';
    this.armStep();
  }

  get step() { return this.sortie.steps[this.stepIndex]; }

  armStep() {
    const step = this.step;
    this.ringsHit = 0;
    this.rings.forEach((ring, i) => {
      if (step && step.type === 'rings' && i < step.points.length) {
        const [x, y, z] = step.points[i];
        ring.position.set(x, y, z);
        // Face the hoop along the route: toward the next ring, or —
        // for the last one — straight on from the previous.
        const pts = step.points;
        const face = i + 1 < pts.length ? pts[i + 1]
          : [2 * x - pts[i - 1][0], 2 * y - pts[i - 1][1], 2 * z - pts[i - 1][2]];
        ring.lookAt(face[0], face[1], face[2]);
        ring.visible = true;
        ring.material.color.set(0xd9a441);
      } else {
        ring.visible = false;
      }
    });
  }

  objectiveText() {
    const step = this.step;
    if (!step) return 'All jobs done.';
    if (step.type === 'rings') return `${step.label} — ${this.ringsHit}/${step.points.length}`;
    return step.label;
  }

  // Feed one frame: plane state plus the physics events it raised.
  // Returns a banner string when something worth shouting happens.
  update(s, events) {
    if (this.done || this.failed) return null;
    let banner = null;
    for (const ev of events) {
      if (ev.type === 'crashed') {
        this.failed = true;
        this.failWhy = ev.why;
        return 'CRASHED';
      }
      if (ev.type === 'scraped') banner = ev.why;
      if (ev.type === 'touchedDown' && this.step?.type === 'land' && ev.strip === STRIPS[this.step.strip]) {
        const pts = LANDING_POINTS[ev.quality] || 120;
        this.score += pts;
        if (this.step.mail) { this.score += 250; this.deliveries++; }
        banner = ev.quality === 'grease' ? `A greaser of a landing. +${pts}` :
                 ev.quality === 'firm' ? `Firm arrival. +${pts}` : `Heavy arrival — the gear groans. +${pts}`;
        this.advance();
      }
      if (ev.type === 'tookOff' && this.step?.type === 'takeoff') this.advance();
      if (ev.type === 'tookOff' && this.step?.type === 'land') {
        // Airborne again before delivering: no penalty, the step waits.
      }
    }
    const step = this.step;
    if (step && step.type === 'rings') {
      for (let i = this.ringsHit; i < step.points.length; i++) {
        const ring = this.rings[i];
        if (ring.visible && s.pos.distanceTo(ring.position) < 17) {
          ring.visible = false;
          this.ringsHit++;
          this.score += 150;
          banner = `Ring ${this.ringsHit} of ${step.points.length}. +150`;
          if (this.ringsHit >= step.points.length) this.advance();
          break;
        }
      }
    }
    if (s.fuel <= 0 && !s.onGround && s.speed < 8) {
      this.failed = true;
      this.failWhy = 'Out of fuel, out of sky.';
      return 'ENGINE DEAD';
    }
    return banner;
  }

  advance() {
    this.stepIndex++;
    if (this.stepIndex >= this.sortie.steps.length) {
      this.done = true;
    } else {
      this.armStep();
    }
  }

  // The debrief arithmetic, itemised the way a postmaster likes it.
  debrief(s) {
    const timeBonus = this.done ? Math.max(0, 900 - Math.floor(s.elapsed) * 3) : 0;
    const hullBonus = Math.round((100 - s.damage) * 2);
    return {
      rows: [
        ['Rings, landings and mail', this.score],
        ['Time bonus', timeBonus],
        ['Hull bonus (undamaged = 200)', hullBonus],
      ],
      total: this.score + timeBonus + hullBonus,
      timeBonus, hullBonus,
    };
  }
}

// The storm sortie's weather: a crosswind that breathes in gusts —
// it shoves, eases, and sometimes lets go entirely, so a pilot who
// works the stick can hold the line. (An earlier version blew at a
// constant 4–11 m/s forever and simply carried the aeroplane away.)
export function windAt(t, out) {
  const gust = Math.sin(t * 0.35) * Math.sin(t * 0.13 + 2);
  out.set(-(1.5 + 4.5 * gust), 0, 2.2 * Math.sin(t * 0.21 + 1));
  return out;
}
