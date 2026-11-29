import * as THREE from 'three';

// Procedural "lady in white": tattered dress, long black hair over a pale face,
// hollow eyes with a faint red glint, and very long arms.
export function buildLady() {
  const root = new THREE.Group();
  const body = new THREE.Group();          // everything that bobs / floats
  root.add(body);

  const dressMat = new THREE.MeshStandardMaterial({ color: 0x6f685d, roughness: 1, side: THREE.DoubleSide, emissive: 0x0c0b0a });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.6, emissive: 0x141210 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x050404, roughness: 0.5, side: THREE.DoubleSide });
  const blackMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });

  // dress with ragged hem
  const dg = new THREE.CylinderGeometry(0.17, 0.62, 1.3, 28, 12, true);
  const p = dg.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < -0.2) {
      const k = (-0.2 - y) / 0.45;
      const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x);
      const r = Math.hypot(x, z) * (1 + Math.sin(a * 7) * 0.06 * k + (Math.random() - 0.5) * 0.1 * k);
      p.setX(i, Math.cos(a) * r); p.setZ(i, Math.sin(a) * r);
      p.setY(i, y - Math.random() * 0.18 * k * k);
    }
  }
  dg.computeVertexNormals();
  const dress = new THREE.Mesh(dg, dressMat);
  dress.position.y = 0.7;
  body.add(dress);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.48, 16), dressMat);
  torso.position.y = 1.58; body.add(torso);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.14, 10), skinMat);
  neck.position.y = 1.86; body.add(neck);

  // head
  const head = new THREE.Group();
  head.position.y = 1.98; body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 18), skinMat);
  skull.scale.set(0.88, 1.18, 0.95); head.add(skull);
  for (const s of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), blackMat);
    socket.scale.set(1, 1.3, 0.5); socket.position.set(0.042 * s, 0.02, 0.1); head.add(socket);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), eyeMat);
    glint.position.set(0.042 * s, 0.018, 0.113); head.add(glint);
  }
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), blackMat);
  mouth.scale.set(0.9, 2.0, 0.4); mouth.position.set(0, -0.07, 0.1); head.add(mouth);

  // hair strands
  const hair = [];
  for (let i = 0; i < 70; i++) {
    let a = Math.random() * Math.PI * 2;
    const front = Math.cos(a) > 0.55;
    if (front && Math.random() < 0.55) continue;           // leave gaps so the face peeks through
    const len = front ? 0.55 + Math.random() * 0.35 : 0.7 + Math.random() * 0.45;
    const w = 0.025 + Math.random() * 0.04;
    const g = new THREE.PlaneGeometry(w, len, 1, 4); g.translate(0, -len / 2, 0);
    const strand = new THREE.Mesh(g, hairMat);
    strand.rotation.order = 'YXZ';
    strand.position.set(Math.sin(a) * 0.1, 0.1 + Math.random() * 0.04, Math.cos(a) * 0.105);
    strand.rotation.y = a;
    strand.rotation.x = -0.08 - Math.random() * 0.1;
    strand.userData.base = strand.rotation.x; strand.userData.ph = Math.random() * 10;
    head.add(strand); hair.push(strand);
  }
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.128, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  cap.scale.set(0.92, 1.2, 1); cap.position.y = 0.01; cap.rotation.x = -0.25; head.add(cap);

  // arms
  const arms = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(0.19 * s, 1.76, 0); body.add(pivot);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.85, 8).translate(0, -0.425, 0), skinMat);
    pivot.add(upper);
    const hand = new THREE.Group(); hand.position.y = -0.85; pivot.add(hand);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.004, 0.16, 5).translate(0, -0.08, 0), skinMat);
      finger.position.x = (f - 1.5) * 0.014; finger.rotation.z = (f - 1.5) * 0.12; hand.add(finger);
    }
    pivot.rotation.z = 0.08 * s;
    arms.push(pivot);
  }

  root.traverse(o => { if (o.isMesh) { o.castShadow = true; } });

  let reach = 0;
  function animate(t, dt, mode) {
    // mode: 'idle' | 'walk' | 'chase' | 'scare'
    const target = mode === 'chase' || mode === 'scare' ? 1 : 0;
    reach += (target - reach) * Math.min(1, dt * 4);
    body.position.y = 0.06 + Math.sin(t * 2.1) * 0.04;
    body.rotation.z = Math.sin(t * 1.3) * 0.03;
    arms.forEach((a, i) => {
      a.rotation.x = -reach * 1.45 + Math.sin(t * 3 + i * 2) * (0.06 + reach * 0.12);
    });
    if (mode === 'chase' || mode === 'scare') {
      head.rotation.z = Math.sin(t * 23) * 0.05 + (Math.random() < 0.04 ? (Math.random() - 0.5) * 0.6 : 0);
      head.rotation.x = 0.15 + Math.sin(t * 17) * 0.04;
    } else {
      head.rotation.z = Math.sin(t * 0.7) * 0.25 + 0.15;
      head.rotation.x = 0.2;
    }
    hair.forEach(h => { h.rotation.x = h.userData.base + Math.sin(t * 2 + h.userData.ph) * 0.03; });
  }

  return { root, body, head, arms, animate };
}
