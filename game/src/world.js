// Meridian Post — the archipelago: three islands in a cold green sea.
// One analytic height function shapes everything: the terrain mesh, the
// flattened airstrips, and the collision checks all read the same maths,
// so what the pilot sees is exactly what the aeroplane can hit.

import * as THREE from 'three';

export const WORLD = {
  size: 6400,          // metres, sea spans the whole square
  seaLevel: 0,
};

// Each island: a soft dome of land with a ridge, flattened where its
// airstrip lies. Heights are metres above the sea.
export const ISLANDS = [
  { name: 'Meridian', x: -1500, z: 1200, radius: 1250, peak: 120 },
  { name: 'Gull Rock', x: 1500, z: 500, radius: 950, peak: 88 },
  { name: 'Far Meridian', x: 300, z: -2100, radius: 1050, peak: 105 },
];

// Airstrips: flat rectangles of packed earth. heading is the direction a
// landing aircraft should fly, in radians clockwise from north (-Z).
export const STRIPS = [
  { name: 'Meridian Field', island: 0, x: -2119, z: 581, heading: 0.79, length: 340, width: 30, height: 15 },
  { name: 'Gull Rock Strip', island: 1, x: 1084, z: 916, heading: 2.36, length: 300, width: 28, height: 15 },
  { name: 'Far Meridian Strip', island: 2, x: 820, z: -1580, heading: 0.79, length: 320, width: 28, height: 14 },
];

// Deterministic lumpy noise from sines — no tables, no randomness, so
// every run of the game raises the same hills.
function ridge(x, z) {
  return (
    Math.sin(x * 0.011 + z * 0.006) * 0.5 +
    Math.sin(x * 0.004 - z * 0.009 + 1.7) * 0.35 +
    Math.sin((x + z) * 0.017 + 0.6) * 0.15
  );
}

// Rotate a point into a strip's local frame: along the strip's heading
// and across it. The strip's direction vector is (sin h, -cos h).
function stripLocal(strip, x, z) {
  const dx = x - strip.x, dz = z - strip.z;
  return {
    along: dx * Math.sin(strip.heading) - dz * Math.cos(strip.heading),
    across: dx * Math.cos(strip.heading) + dz * Math.sin(strip.heading),
  };
}

// Raw island height before the strips flatten it.
function islandHeight(x, z) {
  let h = -14; // seabed
  for (const isl of ISLANDS) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    if (d < isl.radius * 1.6) {
      const t = Math.max(0, 1 - d / isl.radius);
      const dome = t * t * (3 - 2 * t); // smoothstep
      h = Math.max(h, dome * isl.peak * (0.82 + 0.18 * ridge(x, z)) + dome * ridge(x * 1.7, z * 1.7) * 6 - 4);
    }
  }
  return h;
}

// The one true ground height, strips included.
export function groundHeight(x, z) {
  let h = islandHeight(x, z);
  for (const strip of STRIPS) {
    const { along, across } = stripLocal(strip, x, z);
    const edge = Math.max(Math.abs(along) / (strip.length / 2 + 170), Math.abs(across) / (strip.width / 2 + 110));
    if (edge < 1) {
      const blend = edge * edge * (3 - 2 * edge);
      h = h * blend + strip.height * (1 - blend);
    }
  }
  return h;
}

// Which strip (if any) a point sits on, with room to spare.
export function stripAt(x, z) {
  for (const strip of STRIPS) {
    const { along, across } = stripLocal(strip, x, z);
    if (Math.abs(along) <= strip.length / 2 && Math.abs(across) <= strip.width / 2) return { strip, along, across };
  }
  return null;
}

const PALETTE = {
  sand: new THREE.Color(0xd9c489),
  grass: new THREE.Color(0x5d8a4a),
  scrub: new THREE.Color(0x7d9b52),
  rock: new THREE.Color(0x8b8578),
  peak: new THREE.Color(0xcfd4d2),
  sea: new THREE.Color(0x1b5e6e),
};

function groundColor(h, slope, out) {
  if (h < 1.6) return out.copy(PALETTE.sand);
  if (h < 26) return out.copy(PALETTE.grass).lerp(PALETTE.scrub, Math.min(1, h / 26));
  if (h < 62 || slope > 0.55) return out.copy(PALETTE.rock);
  return out.copy(PALETTE.peak);
}

export function buildWorld(scene) {
  scene.fog = new THREE.Fog(0xcfe4ea, 900, 5200);

  // Sky: a tall gradient dome painted on a canvas, sun baked into it.
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 32; skyCanvas.height = 256;
  const g = skyCanvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#2e6da8'); grad.addColorStop(0.45, '#7db3d9');
  grad.addColorStop(0.72, '#cfe4ea'); grad.addColorStop(1, '#eef3e4');
  g.fillStyle = grad; g.fillRect(0, 0, 32, 256);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(9000, 24, 16),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(skyCanvas), side: THREE.BackSide, fog: false }),
  );
  scene.add(sky);

  const sun = new THREE.DirectionalLight(0xfff2d8, 2.6);
  sun.position.set(-2600, 3200, -1800);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbfd9e8, 0x5a6b4c, 1.0));
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));

  // Sea: one wide sheet with a soft sheen.
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.size * 3, WORLD.size * 3),
    new THREE.MeshPhongMaterial({ color: PALETTE.sea, shininess: 90, specular: 0x99c4cc }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = WORLD.seaLevel;
  scene.add(sea);

  // Land: a grid whose vertices follow groundHeight, coloured by
  // altitude and slope, flat-shaded so the hills read as country.
  const SEG = 150, SIZE = WORLD.size;
  const landGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  landGeo.rotateX(-Math.PI / 2);
  const pos = landGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = groundHeight(x, z);
    pos.setY(i, h);
    const slope = Math.abs(groundHeight(x + 14, z) - h) / 14 + Math.abs(groundHeight(x, z + 14) - h) / 14;
    groundColor(h, slope, c);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  landGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  landGeo.computeVertexNormals();
  const land = new THREE.Mesh(landGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  scene.add(land);

  buildStrips(scene);
  buildProps(scene);
  const clouds = buildClouds(scene);
  return { clouds };
}

function buildStrips(scene) {
  const earthMat = new THREE.MeshLambertMaterial({ color: 0x6e6257 });
  const paintMat = new THREE.MeshBasicMaterial({ color: 0xf3eedd });
  for (const strip of STRIPS) {
    const group = new THREE.Group();
    group.position.set(strip.x, strip.height + 0.25, strip.z);
    group.rotation.y = -strip.heading;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(strip.width, 0.5, strip.length), earthMat);
    group.add(slab);
    // Threshold bars and a centreline of dashes, the way real strips read.
    for (const end of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        if (i === 0) continue;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.56, 9), paintMat);
        bar.position.set(i * 5.4, 0, end * (strip.length / 2 - 10));
        group.add(bar);
      }
    }
    for (let d = -strip.length / 2 + 34; d < strip.length / 2 - 30; d += 26) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.56, 9), paintMat);
      dash.position.set(0, 0, d);
      group.add(dash);
    }
    scene.add(group);
  }
}

function buildProps(scene) {
  // Pines: one instanced mesh of a cone on a trunk, scattered where the
  // land is green and gentle. Placement uses a fixed seed walk so the
  // forest is the same forest on every flight.
  const trunkGeo = new THREE.CylinderGeometry(0.5, 0.7, 4, 5);
  const crownGeo = new THREE.ConeGeometry(3.6, 11, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
  const crownMat = new THREE.MeshLambertMaterial({ color: 0x39543a, flatShading: true });
  const COUNT = 420;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, COUNT);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, COUNT);
  const m = new THREE.Matrix4();
  let placed = 0, seed = 1234567;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  while (placed < COUNT) {
    const x = (rand() * 2 - 1) * WORLD.size * 0.46;
    const z = (rand() * 2 - 1) * WORLD.size * 0.46;
    const h = groundHeight(x, z);
    if (h < 3 || h > 55 || stripAt(x, z)) continue;
    const s = 0.8 + rand() * 0.9;
    m.makeScale(s, s, s).setPosition(x, h + 2 * s, z);
    trunks.setMatrixAt(placed, m);
    m.makeScale(s, s, s).setPosition(x, h + (4 + 5.5) * s, z);
    crowns.setMatrixAt(placed, m);
    placed++;
  }
  scene.add(trunks, crowns);

  // Houses: little white cottages with red roofs near each strip — a
  // village is how a pilot knows he is nearly home.
  const wallMat = new THREE.MeshLambertMaterial({ color: 0xf1ead8 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0xa8442f, flatShading: true });
  for (const strip of STRIPS) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + strip.heading;
      const x = strip.x + Math.cos(a) * (120 + (i % 3) * 46);
      const z = strip.z + Math.sin(a) * (120 + (i % 3) * 46);
      const h = groundHeight(x, z);
      if (h < 2 || stripAt(x, z)) continue;
      const house = new THREE.Group();
      house.position.set(x, h, z);
      house.rotation.y = a;
      const walls = new THREE.Mesh(new THREE.BoxGeometry(11, 6, 9), wallMat);
      walls.position.y = 3;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(9.4, 4.6, 4), roofMat);
      roof.position.y = 8.3; roof.rotation.y = Math.PI / 4;
      house.add(walls, roof);
      scene.add(house);
    }
  }

  // Lighthouses on the two far headlands: striped towers, the
  // archipelago's own signposts.
  for (const [x, z] of [[2280, 1050], [-320, -3050]]) {
    const h = Math.max(groundHeight(x, z), 2);
    const tower = new THREE.Group();
    tower.position.set(x, h, z);
    for (let i = 0; i < 4; i++) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(4.6 - i * 0.5, 5 - i * 0.5, 6, 10),
        new THREE.MeshLambertMaterial({ color: i % 2 ? 0xb03a2a : 0xf3eedd }),
      );
      band.position.y = 3 + i * 6;
      tower.add(band);
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(2.4, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe9a3 }));
    lamp.position.y = 26.5;
    tower.add(lamp);
    scene.add(tower);
  }
}

function buildClouds(scene) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  const clouds = new THREE.Group();
  let seed = 987654;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const puff = new THREE.Group();
    const n = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < n; j++) {
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(16 + rand() * 22, 0), mat);
      ball.position.set(j * 22 - n * 10, rand() * 6, rand() * 14 - 7);
      ball.scale.y = 0.42;
      puff.add(ball);
    }
    puff.position.set((rand() * 2 - 1) * 3000, 300 + rand() * 170, (rand() * 2 - 1) * 3000);
    clouds.add(puff);
  }
  scene.add(clouds);
  return clouds;
}

// Target rings: torus gates hung in the air on a sortie's route. The
// mission code moves and recolours them; world.js only builds them.
export function buildRings(scene, count) {
  const rings = [];
  const geo = new THREE.TorusGeometry(16, 1.6, 10, 28);
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xd9a441 });
    const ring = new THREE.Mesh(geo, mat);
    ring.visible = false;
    scene.add(ring);
    rings.push(ring);
  }
  return rings;
}
