import * as THREE from "three";
import { createSoftGlowTexture } from "./textures";
import { LAWN_DEPTH, LAWN_WIDTH } from "./types";

const MAX_CLIPPINGS = 420;
const AMBIENT_COUNT = 55;

interface ClippingParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
}

export interface ParticleSystem {
  group: THREE.Group;
  emitClippings: (
    worldPos: THREE.Vector3,
    rightDir: THREE.Vector3,
    count: number,
    color?: THREE.Color,
  ) => void;
  emitCelebrationBurst: (centerX: number, centerZ: number) => void;
  update: (dt: number, time: number, isDark: boolean) => void;
  dispose: () => void;
}

export function createParticleSystem(): ParticleSystem {
  const group = new THREE.Group();

  // 1. Instanced grass clippings & petals
  const clipGeom = new THREE.BoxGeometry(0.035, 0.012, 0.15);
  const clipMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.7,
    metalness: 0.02,
  });
  const clipMesh = new THREE.InstancedMesh(clipGeom, clipMat, MAX_CLIPPINGS);
  clipMesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const clippings: ClippingParticle[] = [];
  const defaultGrassColors = [
    new THREE.Color(0x5da126),
    new THREE.Color(0x74b832),
    new THREE.Color(0x47851c),
    new THREE.Color(0x88c940),
  ];

  for (let i = 0; i < MAX_CLIPPINGS; i++) {
    clippings.push({
      active: false,
      pos: new THREE.Vector3(0, -10, 0),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      rotVel: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
      scale: 1,
    });
    dummy.position.set(0, -10, 0);
    dummy.scale.set(0.0001, 0.0001, 0.0001);
    dummy.updateMatrix();
    clipMesh.setMatrixAt(i, dummy.matrix);
    clipMesh.setColorAt(i, defaultGrassColors[i % defaultGrassColors.length]);
  }
  clipMesh.instanceMatrix.needsUpdate = true;
  if (clipMesh.instanceColor) clipMesh.instanceColor.needsUpdate = true;
  group.add(clipMesh);

  let cursor = 0;

  function emitClippings(
    worldPos: THREE.Vector3,
    rightDir: THREE.Vector3,
    count: number,
    customColor?: THREE.Color,
  ) {
    const n = Math.min(count, 24);
    for (let i = 0; i < n; i++) {
      const p = clippings[cursor];
      const idx = cursor;
      cursor = (cursor + 1) % MAX_CLIPPINGS;

      p.active = true;
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.55;
      p.scale = 0.75 + Math.random() * 0.65;
      p.pos.copy(worldPos);
      p.pos.x += (Math.random() - 0.5) * 0.22;
      p.pos.z += (Math.random() - 0.5) * 0.22;

      const speed = 2.0 + Math.random() * 2.4;
      p.vel.set(
        rightDir.x * speed + (Math.random() - 0.5) * 1.4,
        1.6 + Math.random() * 2.1,
        rightDir.z * speed + (Math.random() - 0.5) * 1.4,
      );
      p.rot.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI,
      );
      p.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
      );

      const col =
        customColor ??
        defaultGrassColors[Math.floor(Math.random() * defaultGrassColors.length)];
      clipMesh.setColorAt(idx, col);
    }
    if (clipMesh.instanceColor) clipMesh.instanceColor.needsUpdate = true;
  }

  function emitCelebrationBurst(centerX: number, centerZ: number) {
    const festiveColors = [
      new THREE.Color(0xffb25e),
      new THREE.Color(0x7ad43f),
      new THREE.Color(0xfff4d6),
      new THREE.Color(0xe65c3b),
      new THREE.Color(0xffd447),
    ];

    for (let i = 0; i < 120; i++) {
      const p = clippings[cursor];
      const idx = cursor;
      cursor = (cursor + 1) % MAX_CLIPPINGS;

      p.active = true;
      p.life = 0;
      p.maxLife = 1.4 + Math.random() * 1.1;
      p.scale = 1.15 + Math.random() * 0.9;
      p.pos.set(
        centerX + (Math.random() - 0.5) * 6,
        0.3 + Math.random() * 0.8,
        centerZ + (Math.random() - 0.5) * 4,
      );
      const angle = Math.random() * Math.PI * 2;
      const radial = 1.2 + Math.random() * 3.8;
      p.vel.set(
        Math.cos(angle) * radial,
        4.2 + Math.random() * 4.0,
        Math.sin(angle) * radial,
      );
      p.rot.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI,
      );
      p.rotVel.set(
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12,
      );

      clipMesh.setColorAt(
        idx,
        festiveColors[Math.floor(Math.random() * festiveColors.length)],
      );
    }
    if (clipMesh.instanceColor) clipMesh.instanceColor.needsUpdate = true;
  }

  // 2. Ambient pollen / twilight fireflies
  const ambientPositions = new Float32Array(AMBIENT_COUNT * 3);
  const ambientSeeds = new Float32Array(AMBIENT_COUNT * 3);
  for (let i = 0; i < AMBIENT_COUNT; i++) {
    ambientPositions[i * 3 + 0] = (Math.random() - 0.5) * (LAWN_WIDTH + 3);
    ambientPositions[i * 3 + 1] = 0.45 + Math.random() * 2.8;
    ambientPositions[i * 3 + 2] = (Math.random() - 0.5) * (LAWN_DEPTH + 3);

    ambientSeeds[i * 3 + 0] = Math.random() * Math.PI * 2;
    ambientSeeds[i * 3 + 1] = 0.4 + Math.random() * 0.8;
    ambientSeeds[i * 3 + 2] = 0.3 + Math.random() * 0.9;
  }

  const ambientGeom = new THREE.BufferGeometry();
  ambientGeom.setAttribute(
    "position",
    new THREE.BufferAttribute(ambientPositions, 3),
  );
  const glowTex = createSoftGlowTexture();
  const ambientMat = new THREE.PointsMaterial({
    size: 0.28,
    map: glowTex,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: 0xffe89e,
  });
  const ambientPoints = new THREE.Points(ambientGeom, ambientMat);
  group.add(ambientPoints);

  function update(dt: number, time: number, isDark: boolean) {
    let anyActive = false;

    for (let i = 0; i < MAX_CLIPPINGS; i++) {
      const p = clippings[i];
      if (!p.active) continue;
      anyActive = true;
      p.life += dt;

      if (p.life >= p.maxLife) {
        p.active = false;
        dummy.position.set(0, -10, 0);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
        dummy.updateMatrix();
        clipMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      p.vel.y -= 9.2 * dt;
      p.vel.multiplyScalar(1 - Math.min(0.4, dt * 1.4));
      p.pos.addScaledVector(p.vel, dt);

      if (p.pos.y < 0.05) {
        p.pos.y = 0.05;
        p.vel.y *= -0.25;
        p.vel.x *= 0.6;
        p.vel.z *= 0.6;
      }

      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      const fade = 1 - Math.max(0, (p.life - p.maxLife * 0.6) / (p.maxLife * 0.4));
      dummy.position.copy(p.pos);
      dummy.rotation.copy(p.rot);
      dummy.scale.setScalar(p.scale * fade);
      dummy.updateMatrix();
      clipMesh.setMatrixAt(i, dummy.matrix);
    }

    if (anyActive) {
      clipMesh.instanceMatrix.needsUpdate = true;
    }

    // Drift ambient motes / fireflies
    const posAttr = ambientGeom.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < AMBIENT_COUNT; i++) {
      const phase = ambientSeeds[i * 3 + 0];
      const speed = ambientSeeds[i * 3 + 1];
      const amp = ambientSeeds[i * 3 + 2];

      let x = posAttr.getX(i) + Math.sin(time * speed + phase) * dt * 0.35;
      let y = posAttr.getY(i) + Math.cos(time * speed * 1.3 + phase) * dt * 0.22 * amp;
      let z = posAttr.getZ(i) + Math.cos(time * speed * 0.8 + phase) * dt * 0.3;

      if (x > LAWN_WIDTH * 0.65) x = -LAWN_WIDTH * 0.65;
      if (x < -LAWN_WIDTH * 0.65) x = LAWN_WIDTH * 0.65;
      if (z > LAWN_DEPTH * 0.65) z = -LAWN_DEPTH * 0.65;
      if (z < -LAWN_DEPTH * 0.65) z = LAWN_DEPTH * 0.65;
      y = THREE.MathUtils.clamp(y, 0.35, 3.3);

      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;

    // Brighter warm firefly glow in dark mode, gentle golden pollen in light mode
    ambientMat.size = isDark ? 0.36 : 0.22;
    ambientMat.opacity = isDark
      ? 0.72 + Math.sin(time * 2.5) * 0.18
      : 0.45;
    ambientMat.color.setHex(isDark ? 0xffcf6e : 0xfff5cc);
  }

  function dispose() {
    clipGeom.dispose();
    clipMat.dispose();
    ambientGeom.dispose();
    ambientMat.dispose();
    glowTex.dispose();
  }

  return {
    group,
    emitClippings,
    emitCelebrationBurst,
    update,
    dispose,
  };
}
