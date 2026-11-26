// Meridian Post — the cameras: a chase view that trails the tail with
// a spring in it, and a cockpit view from the pilot's seat. The chase
// camera lags bank and climb a touch, so the aeroplane moves inside
// the frame instead of the world spinning around a nailed-down plane.

import * as THREE from 'three';

const chasePos = new THREE.Vector3();
let initialised = false;

// mode: 'chase' | 'cockpit'. In cockpit mode the caller hides the
// plane's exterior and shows the cockpit; here we only place the eye.
export function updateCamera(camera, plane, s, mode, dt) {
  if (mode === 'cockpit') {
    // The eye rides in the plane's own frame, just above the panel;
    // the view leans halfway into the bank, the way a pilot's head does.
    camera.position.copy(plane.localToWorld(new THREE.Vector3(0, 0.95, -0.6)));
    const target = plane.localToWorld(new THREE.Vector3(0, 0.2, -30));
    const planeUp = new THREE.Vector3(0, 1, 0).applyQuaternion(plane.quaternion);
    camera.up.copy(new THREE.Vector3(0, 1, 0).lerp(planeUp, 0.55).normalize());
    camera.lookAt(target);
    initialised = false;
    return;
  }
  camera.up.set(0, 1, 0);
  const back = new THREE.Vector3(Math.sin(s.heading), 0, -Math.cos(s.heading)).multiplyScalar(-19);
  const wanted = s.pos.clone().add(back).add(new THREE.Vector3(0, 6.2, 0));
  if (!initialised) { chasePos.copy(wanted); initialised = true; }
  const k = 1 - Math.exp(-dt * 4.2);
  chasePos.lerp(wanted, k);
  camera.position.copy(chasePos);
  const look = s.pos.clone().add(new THREE.Vector3(Math.sin(s.heading), 0, -Math.cos(s.heading)).multiplyScalar(24));
  look.y += 1.2;
  camera.lookAt(look);
}
