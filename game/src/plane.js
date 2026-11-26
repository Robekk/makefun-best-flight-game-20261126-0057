// Meridian Post — the aeroplane: a single-engine mail plane built from
// primitives, and the flight model that flies it. The model is an
// honest arcade: throttle makes thrust, speed makes lift, banks make
// turns, and a stall is a stall — slow down and the nose drops.

import * as THREE from 'three';
import { groundHeight, stripAt } from './world.js';

export const PLANE_TUNING = {
  maxThrust: 26,          // m/s^2 at full throttle
  idleDrag: 0.012,
  stallSpeed: 21,         // m/s — below this the wing gives up
  rotateSpeed: 24,
  maxSpeed: 68,
  fuelCapacity: 100,
  fuelBurn: 0.55,         // per second at full throttle
};

const PAINT = {
  body: new THREE.MeshLambertMaterial({ color: 0xe8e2d2, flatShading: true }),
  trim: new THREE.MeshLambertMaterial({ color: 0xb03a2a, flatShading: true }),
  dark: new THREE.MeshLambertMaterial({ color: 0x2c2f33, flatShading: true }),
  glass: new THREE.MeshPhongMaterial({ color: 0x9fd4e8, shininess: 120, specular: 0xdff4ff }),
  brass: new THREE.MeshLambertMaterial({ color: 0xd9a441, flatShading: true }),
};

// Build the mail plane: high-wing monoplane, mail satchel stripes, a
// propeller that spins with the throttle and wheels that stay down.
export function buildPlane() {
  const plane = new THREE.Group();

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.62, 8.6, 8), PAINT.body);
  fuselage.rotation.x = Math.PI / 2;
  plane.add(fuselage);

  const nose = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.05, 1.5, 8), PAINT.trim);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = -4.6;
  plane.add(nose);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.28, 2.1), PAINT.body);
  wing.position.set(0, 1.05, -0.7);
  plane.add(wing);
  const wingStripe = new THREE.Mesh(new THREE.BoxGeometry(13.45, 0.3, 0.55), PAINT.trim);
  wingStripe.position.set(0, 1.05, -0.15);
  plane.add(wingStripe);
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.1, 5), PAINT.dark);
    strut.position.set(side * 2.6, 0.1, -0.7);
    strut.rotation.z = side * 0.62;
    plane.add(strut);
  }

  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 1.3), PAINT.trim);
  tailWing.position.set(0, 0.42, 4.1);
  plane.add(tailWing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 1.5), PAINT.trim);
  fin.position.set(0, 1.2, 4.1);
  plane.add(fin);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.02, 10, 8), PAINT.glass);
  canopy.scale.set(0.92, 0.72, 1.7);
  canopy.position.set(0, 0.95, -0.4);
  plane.add(canopy);

  // The post bag bulge behind the cockpit, brass mail badge on the nose.
  const bag = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 2.2), PAINT.brass);
  bag.position.set(0, 0.55, 2.1);
  plane.add(bag);

  const prop = new THREE.Group();
  const bladeGeo = new THREE.BoxGeometry(0.34, 4.6, 0.12);
  const blade1 = new THREE.Mesh(bladeGeo, PAINT.dark);
  const blade2 = new THREE.Mesh(bladeGeo, PAINT.dark);
  blade2.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), PAINT.brass);
  // A faint disc reads as the spinning blur a pilot actually sees.
  const blur = new THREE.Mesh(new THREE.CircleGeometry(2.35, 24),
    new THREE.MeshBasicMaterial({ color: 0x1c1e20, transparent: true, opacity: 0.15, side: THREE.DoubleSide }));
  blur.position.z = -0.08;
  prop.add(blade1, blade2, hub, blur);
  prop.position.z = -5.5;
  plane.add(prop);

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.5, 5), PAINT.dark);
    leg.position.set(side * 1.25, -1.15, -1.1);
    leg.rotation.z = side * 0.35;
    plane.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.4, 10), PAINT.dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.5, -1.85, -1.1);
    plane.add(wheel);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 8), PAINT.dark);
  tailWheel.rotation.z = Math.PI / 2;
  tailWheel.position.set(0, -0.75, 4.2);
  plane.add(tailWheel);

  plane.userData.prop = prop;
  plane.userData.blades = [blade1, blade2];
  return plane;
}

// Fresh flight state, parked at a strip's threshold facing its heading.
export function newFlightState(strip) {
  return {
    pos: new THREE.Vector3(
      strip.x - Math.sin(strip.heading) * (strip.length / 2 - 30),
      strip.height + 2.1,
      strip.z + Math.cos(strip.heading) * (strip.length / 2 - 30),
    ),
    heading: strip.heading, pitch: 0, roll: 0,
    speed: 0, throttle: 0, vspeed: 0,
    fuel: PLANE_TUNING.fuelCapacity, damage: 0,
    onGround: true, crashed: false, landed: false, stall: false,
    gearRate: 0, elapsed: 0,
  };
}

// One physics step. input: {pitch, roll, rudder, throttleDelta, brake}.
// Returns events the caller scores: tookOff, touchedDown (with quality),
// crashed (with why), scraped.
export function stepFlight(s, input, dt, wind) {
  const events = [];
  const T = PLANE_TUNING;
  s.elapsed += dt;

  s.throttle = THREE.MathUtils.clamp(s.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (s.fuel <= 0) s.throttle = 0;
  s.fuel = Math.max(0, s.fuel - T.fuelBurn * (0.15 + s.throttle) * dt);

  // Control authority grows with airspeed — a parked plane's stick does
  // nothing, a fast one's bites.
  const authority = THREE.MathUtils.clamp(s.speed / 30, 0, 1);
  const pitchRate = input.pitch * 0.85 * authority;
  const rollRate = input.roll * 1.7 * authority;
  s.pitch = THREE.MathUtils.clamp(s.pitch + pitchRate * dt, -0.62, 0.55);
  s.roll += (rollRate - s.roll * 1.4 * authority) * dt * 3.2;
  s.roll = THREE.MathUtils.clamp(s.roll, -1.15, 1.15);

  // Coordinated turn: bank swings the nose, rudder helps.
  const turnRate = Math.sin(s.roll) * 0.55 * authority + input.rudder * 0.35 * authority;
  s.heading += turnRate * dt;

  // Speed: thrust against drag, gravity trading height for speed.
  const thrust = s.throttle * T.maxThrust;
  const drag = T.idleDrag * s.speed * s.speed + Math.abs(input.pitch) * 2.2 * authority + (input.brake && s.onGround ? 14 : 0);
  s.speed += (thrust - drag - Math.sin(s.pitch) * 9.4) * dt;
  s.speed = THREE.MathUtils.clamp(s.speed, 0, T.maxSpeed);

  // Vertical: the wing holds the plane up in proportion to speed;
  // below the stall it sinks and drags the nose down.
  const liftRatio = THREE.MathUtils.clamp(s.speed / T.stallSpeed, 0, 1);
  s.stall = !s.onGround && s.speed < T.stallSpeed;
  if (s.stall) s.pitch -= 0.35 * dt;
  const climb = Math.sin(s.pitch) * s.speed * (0.35 + 0.65 * liftRatio);
  const sink = (1 - liftRatio * liftRatio) * 11;
  s.vspeed = s.onGround ? 0 : climb - sink * (s.onGround ? 0 : 1);

  // Heading convention: heading 0 faces -Z (north), growing clockwise.
  const fwd = new THREE.Vector3(Math.sin(s.heading), 0, -Math.cos(s.heading));
  s.pos.addScaledVector(fwd, s.speed * Math.cos(s.pitch) * dt);
  s.pos.y += s.vspeed * dt;
  // On the ground the gear and the grass grip: the wind gets only a
  // third of its say until the wings are flying.
  if (wind) s.pos.addScaledVector(wind, dt * (s.onGround ? 0.3 : 1));

  const ground = groundHeight(s.pos.x, s.pos.z);
  const floorY = ground + 2.1;

  if (s.onGround) {
    s.pos.y = floorY;
    if (s.speed > T.rotateSpeed && s.pitch > 0.06) {
      s.onGround = false;
      events.push({ type: 'tookOff' });
    } else if (!stripAt(s.pos.x, s.pos.z) && ground > 3) {
      // Rolled off the strip into the rough: it shakes the plane apart.
      s.damage += 9 * dt;
      if (s.damage >= 100) { s.crashed = true; events.push({ type: 'crashed', why: 'The rough ground tore the gear off.' }); }
    }
  } else if (s.pos.y <= floorY) {
    s.pos.y = floorY;
    const hit = stripAt(s.pos.x, s.pos.z);
    const sinkRate = -s.vspeed;
    if (hit) {
      const headingErr = Math.abs(((s.heading - hit.strip.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      const aligned = headingErr < 0.45 || Math.abs(headingErr - Math.PI) < 0.45;
      if (!aligned || s.speed > 46) {
        s.damage += 34; s.vspeed = 2.5; s.pos.y += 1.5;
        events.push({ type: 'scraped', why: 'That arrival bent something. Line up with the strip and slow down.' });
      } else if (sinkRate > 7.5) {
        s.damage += 26; s.vspeed = 3; s.pos.y += 1.2;
        events.push({ type: 'scraped', why: 'A very hard arrival. Come in flatter and slower.' });
      } else {
        s.onGround = true; s.landed = true; s.pitch = 0; s.vspeed = 0;
        const quality = sinkRate < 2.2 && s.speed < 33 ? 'grease' : sinkRate < 4.5 ? 'firm' : 'heavy';
        events.push({ type: 'touchedDown', quality, strip: hit.strip });
        if (quality === 'heavy') s.damage += 8;
      }
    } else if (ground <= 0.4) {
      s.crashed = true;
      events.push({ type: 'crashed', why: 'Into the sea. The mail is very wet.' });
    } else {
      s.crashed = true;
      events.push({ type: 'crashed', why: 'Terrain. The archipelago keeps that mailbag.' });
    }
    if (s.damage >= 100 && !s.crashed) {
      s.crashed = true;
      events.push({ type: 'crashed', why: 'The aeroplane came apart.' });
    }
  }

  // Rolling to a stop on a strip refuels her — slowly, by hand pump.
  if (s.onGround && s.speed < 0.4 && stripAt(s.pos.x, s.pos.z)) {
    s.fuel = Math.min(T.fuelCapacity, s.fuel + 6 * dt);
  }
  return events;
}

// Write the flight state onto the plane mesh (and spin the prop).
export function posePlane(plane, s) {
  plane.position.copy(s.pos);
  plane.rotation.set(0, 0, 0);
  plane.rotateY(-s.heading);
  plane.rotateX(s.pitch);
  plane.rotateZ(-s.roll);
  const prop = plane.userData.prop;
  prop.rotation.z += (2 + s.throttle * 55 + s.speed * 0.35) * 0.016 * 3;
}
