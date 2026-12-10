import * as THREE from "three";
import { createGroundTexture } from "./textures";
import {
  HALF_LAWN_D,
  HALF_LAWN_W,
  LAWN_DEPTH,
  LAWN_WIDTH,
} from "./types";

const MASK_SIZE = 160;
const BLADE_COUNT = 68000;
const FLOWER_COUNT = 540;

export interface MowHitResult {
  newlyCutPixels: number;
  clippedFlowers: Array<{ x: number; z: number; color: THREE.Color }>;
}

export interface GrassFieldSystem {
  group: THREE.Group;
  updateVisibleMask: (camera: THREE.PerspectiveCamera) => void;
  mowAt: (
    worldX: number,
    worldZ: number,
    headingRad: number,
    radius: number,
  ) => MowHitResult;
  getCoverage: () => number;
  getBladesCut: () => number;
  sweepAll: (alpha: number) => void;
  reset: () => void;
  update: (
    time: number,
    mowerX: number,
    mowerZ: number,
    isDark: boolean,
  ) => void;
  dispose: () => void;
}

/**
 * Builds a single tapered, slightly curved 3D grass blade geometry (3 height segments).
 * Base at y=0, tip at y=1.
 */
function createGrassBladeGeometry(): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const positions = new Float32Array([
    -0.048, 0.0, 0.0,
     0.048, 0.0, 0.0,
    -0.038, 0.34, 0.028,
     0.038, 0.34, 0.028,
    -0.022, 0.68, 0.088,
     0.022, 0.68, 0.088,
     0.0, 1.0, 0.175,
  ]);

  const uvs = new Float32Array([
    0, 0,
    1, 0,
    0, 0.34,
    1, 0.34,
    0, 0.68,
    1, 0.68,
    0.5, 1.0,
  ]);

  const indices = [
    0, 1, 2,
    2, 1, 3,
    2, 3, 4,
    4, 3, 5,
    4, 5, 6,
  ];

  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

const GRASS_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uMowMask;
  uniform vec2 uLawnSize;
  uniform vec2 uMowerPos;

  attribute vec3 aOffset;
  attribute float aScale;
  attribute float aAngle;
  attribute float aLean;
  attribute float aTint;

  varying float vHeight;
  varying float vCut;
  varying float vStripe;
  varying float vTint;
  varying float vShade;

  void main() {
    vec2 lawnUV = (aOffset.xz + uLawnSize * 0.5) / uLawnSize;
    vec4 mask = texture2D(uMowMask, clamp(lawnUV, 0.0, 1.0));
    float cut = mask.r;
    float stripe = mask.g;

    vHeight = uv.y;
    vCut = cut;
    vStripe = stripe;
    vTint = aTint;

    float tallH = 0.62 + aScale * 0.38;
    float shortH = 0.10 + aScale * 0.038;
    float bladeH = mix(tallH, shortH, cut);

    vec3 localPos = position;
    localPos.x *= (0.88 + aScale * 0.36);
    localPos.y *= bladeH;
    localPos.z *= mix(1.0 + aLean * 0.6, 0.25, cut);

    float c = cos(aAngle);
    float s = sin(aAngle);
    vec3 rotPos = vec3(
      localPos.x * c - localPos.z * s,
      localPos.y,
      localPos.x * s + localPos.z * c
    );

    // Rolling wind gusts across the lawn
    float gust1 = sin(uTime * 1.9 + aOffset.x * 0.45 + aOffset.z * 0.32);
    float gust2 = cos(uTime * 3.1 + aOffset.x * 0.9 - aOffset.z * 0.75) * 0.4;
    float windStrength = (gust1 + gust2) * (0.15 * (1.0 - cut * 0.88)) * (uv.y * uv.y);
    rotPos.x += windStrength;
    rotPos.z += windStrength * 0.55;

    // Subtle bend away from the mower deck rim
    vec2 toBlade = aOffset.xz - uMowerPos;
    float dist = length(toBlade);
    float push = smoothstep(1.5, 0.65, dist) * (1.0 - cut * 0.65) * uv.y;
    if (dist > 0.001) {
      vec2 dir = toBlade / dist;
      rotPos.xz += dir * push * 0.28;
      rotPos.y -= push * 0.10;
    }

    vec3 worldPos = aOffset + rotPos;

    float sunFacing = 0.68 + 0.32 * (c * 0.6 + s * 0.8);
    vShade = mix(0.46, 1.08, uv.y) * sunFacing;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
  }
`;

const GRASS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uDarkMix;

  varying float vHeight;
  varying float vCut;
  varying float vStripe;
  varying float vTint;
  varying float vShade;

  void main() {
    // Rich sunlit day palette
    vec3 dayBase = vec3(0.11, 0.27, 0.07);
    vec3 dayTipTall = mix(vec3(0.36, 0.64, 0.14), vec3(0.50, 0.72, 0.19), vTint);
    vec3 dayTipCutA = vec3(0.24, 0.52, 0.12);
    vec3 dayTipCutB = vec3(0.46, 0.76, 0.22);
    vec3 dayTipCut = mix(dayTipCutA, dayTipCutB, vStripe);

    vec3 dayColor = mix(dayBase, mix(dayTipTall, dayTipCut, vCut), pow(vHeight, 0.78));

    // Cozy twilight / evening garden palette
    vec3 nightBase = vec3(0.06, 0.15, 0.07);
    vec3 nightTipTall = mix(vec3(0.17, 0.37, 0.17), vec3(0.24, 0.44, 0.21), vTint);
    vec3 nightTipCutA = vec3(0.13, 0.31, 0.14);
    vec3 nightTipCutB = vec3(0.25, 0.49, 0.24);
    vec3 nightTipCut = mix(nightTipCutA, nightTipCutB, vStripe);

    vec3 nightColor = mix(nightBase, mix(nightTipTall, nightTipCut, vCut), pow(vHeight, 0.78));

    vec3 col = mix(dayColor, nightColor, uDarkMix) * vShade;

    // Subtle sunlit golden specular glint near blade tips
    float glint = smoothstep(0.62, 1.0, vHeight) * (1.0 - uDarkMix * 0.72) * 0.11;
    col += vec3(0.95, 0.92, 0.55) * glint;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const GROUND_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GROUND_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uGroundTex;
  uniform sampler2D uMowMask;
  uniform float uDarkMix;

  varying vec2 vUv;

  void main() {
    vec2 maskUv = vec2(vUv.x, 1.0 - vUv.y);
    vec4 mask = texture2D(uMowMask, maskUv);
    vec3 texCol = texture2D(uGroundTex, vUv * vec2(9.0, 7.5)).rgb;

    float cut = mask.r;
    float stripe = mask.g;

    vec3 uncutDay = texCol * vec3(0.62, 0.72, 0.56);
    vec3 stripeLight = texCol * vec3(1.28, 1.54, 0.94);
    vec3 stripeDark = texCol * vec3(0.76, 1.00, 0.66);
    vec3 cutDay = mix(stripeDark, stripeLight, stripe);

    vec3 dayFinal = mix(uncutDay, cutDay, cut);
    vec3 nightFinal = dayFinal * vec3(0.45, 0.58, 0.58);

    vec3 col = mix(dayFinal, nightFinal, uDarkMix);
    gl_FragColor = vec4(col, 1.0);
  }
`;

interface FlowerRecord {
  x: number;
  z: number;
  scale: number;
  rotY: number;
  color: THREE.Color;
  cut: boolean;
}

export function createGrassField(): GrassFieldSystem {
  const group = new THREE.Group();

  // 1. Dynamic Mow Mask DataTexture (160x160 RGBA)
  const maskData = new Uint8Array(MASK_SIZE * MASK_SIZE * 4);
  for (let i = 0; i < MASK_SIZE * MASK_SIZE; i++) {
    maskData[i * 4 + 0] = 0;
    maskData[i * 4 + 1] = 128;
    maskData[i * 4 + 2] = 0;
    maskData[i * 4 + 3] = 255;
  }

  const mowMaskTex = new THREE.DataTexture(
    maskData,
    MASK_SIZE,
    MASK_SIZE,
    THREE.RGBAFormat,
  );
  mowMaskTex.minFilter = THREE.LinearFilter;
  mowMaskTex.magFilter = THREE.LinearFilter;
  mowMaskTex.wrapS = THREE.ClampToEdgeWrapping;
  mowMaskTex.wrapT = THREE.ClampToEdgeWrapping;
  mowMaskTex.needsUpdate = true;

  const totalPixels = MASK_SIZE * MASK_SIZE;
  const pixelClearedFlags = new Uint8Array(totalPixels);
  const pixelPlayableFlags = new Uint8Array(totalPixels);
  pixelPlayableFlags.fill(1);
  let playableTotalPixels = totalPixels;
  let playableClearedPixels = 0;

  // 2. Ground plane beneath the grass with real-time striped turf shader
  const groundTex = createGroundTexture();
  const groundMat = new THREE.ShaderMaterial({
    uniforms: {
      uGroundTex: { value: groundTex },
      uMowMask: { value: mowMaskTex },
      uDarkMix: { value: 0 },
    },
    vertexShader: GROUND_VERTEX_SHADER,
    fragmentShader: GROUND_FRAGMENT_SHADER,
  });

  const groundGeom = new THREE.PlaneGeometry(LAWN_WIDTH, LAWN_DEPTH, 1, 1);
  const groundMesh = new THREE.Mesh(groundGeom, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = 0.002;
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // Soft shadow-receiving overlay plane so mower casts crisp shadows on the grass
  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.34 });
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(LAWN_WIDTH, LAWN_DEPTH),
    shadowMat,
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.01;
  shadowPlane.receiveShadow = true;
  group.add(shadowPlane);

  // 3. Instanced 3D Grass Blades (68,000 blades in 1 GPU draw call)
  const baseBladeGeom = createGrassBladeGeometry();
  const instancedGeom = new THREE.InstancedBufferGeometry();
  instancedGeom.index = baseBladeGeom.index;
  instancedGeom.attributes.position = baseBladeGeom.attributes.position;
  instancedGeom.attributes.uv = baseBladeGeom.attributes.uv;
  instancedGeom.instanceCount = BLADE_COUNT;

  const offsets = new Float32Array(BLADE_COUNT * 3);
  const scales = new Float32Array(BLADE_COUNT);
  const angles = new Float32Array(BLADE_COUNT);
  const leans = new Float32Array(BLADE_COUNT);
  const tints = new Float32Array(BLADE_COUNT);

  const cols = Math.round(Math.sqrt((BLADE_COUNT * LAWN_WIDTH) / LAWN_DEPTH));
  const rows = Math.ceil(BLADE_COUNT / cols);
  const cellW = LAWN_WIDTH / cols;
  const cellD = LAWN_DEPTH / rows;

  for (let i = 0; i < BLADE_COUNT; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = -HALF_LAWN_W + (col + 0.1 + Math.random() * 0.8) * cellW;
    const z = -HALF_LAWN_D + (row + 0.1 + Math.random() * 0.8) * cellD;

    offsets[i * 3 + 0] = THREE.MathUtils.clamp(
      x,
      -HALF_LAWN_W + 0.04,
      HALF_LAWN_W - 0.04,
    );
    offsets[i * 3 + 1] = 0;
    offsets[i * 3 + 2] = THREE.MathUtils.clamp(
      z,
      -HALF_LAWN_D + 0.04,
      HALF_LAWN_D - 0.04,
    );

    scales[i] = Math.random();
    angles[i] = Math.random() * Math.PI * 2;
    leans[i] = Math.random();
    tints[i] = Math.random();
  }

  instancedGeom.setAttribute(
    "aOffset",
    new THREE.InstancedBufferAttribute(offsets, 3),
  );
  instancedGeom.setAttribute(
    "aScale",
    new THREE.InstancedBufferAttribute(scales, 1),
  );
  instancedGeom.setAttribute(
    "aAngle",
    new THREE.InstancedBufferAttribute(angles, 1),
  );
  instancedGeom.setAttribute(
    "aLean",
    new THREE.InstancedBufferAttribute(leans, 1),
  );
  instancedGeom.setAttribute(
    "aTint",
    new THREE.InstancedBufferAttribute(tints, 1),
  );

  const grassMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMowMask: { value: mowMaskTex },
      uLawnSize: { value: new THREE.Vector2(LAWN_WIDTH, LAWN_DEPTH) },
      uMowerPos: { value: new THREE.Vector2(999, 999) },
      uDarkMix: { value: 0 },
    },
    vertexShader: GRASS_VERTEX_SHADER,
    fragmentShader: GRASS_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
  });

  const grassMesh = new THREE.Mesh(instancedGeom, grassMat);
  grassMesh.frustumCulled = false;
  group.add(grassMesh);

  // 4. Instanced Wildflowers (daisies, buttercups, clover blooms)
  const flowerGeom = new THREE.DodecahedronGeometry(0.072, 0);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.55,
    metalness: 0.05,
  });
  const flowerMesh = new THREE.InstancedMesh(
    flowerGeom,
    flowerMat,
    FLOWER_COUNT,
  );
  flowerMesh.castShadow = false;
  flowerMesh.receiveShadow = false;

  const flowerPalette = [
    new THREE.Color(0xfff9e6),
    new THREE.Color(0xffd447),
    new THREE.Color(0xffb25e),
    new THREE.Color(0xf6c9d8),
  ];

  const flowers: FlowerRecord[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < FLOWER_COUNT; i++) {
    const x = (Math.random() - 0.5) * (LAWN_WIDTH - 0.6);
    const z = (Math.random() - 0.5) * (LAWN_DEPTH - 0.6);
    const scale = 0.72 + Math.random() * 0.55;
    const rotY = Math.random() * Math.PI * 2;
    const color =
      flowerPalette[Math.floor(Math.random() * flowerPalette.length)];
    flowers.push({ x, z, scale, rotY, color, cut: false });

    dummy.position.set(x, 0.56 + scale * 0.14, z);
    dummy.rotation.set(0.2, rotY, 0.1);
    dummy.scale.set(scale, scale * 0.65, scale);
    dummy.updateMatrix();
    flowerMesh.setMatrixAt(i, dummy.matrix);
    flowerMesh.setColorAt(i, color);
  }
  flowerMesh.instanceMatrix.needsUpdate = true;
  if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
  group.add(flowerMesh);

  const projVec = new THREE.Vector3();

  /**
   * Computes which cells of the mow mask are actually visible inside the
   * current viewport so clearing 100% of what's on screen completes the game.
   */
  function updateVisibleMask(camera: THREE.PerspectiveCamera) {
    camera.updateMatrixWorld();
    playableTotalPixels = 0;
    playableClearedPixels = 0;

    for (let py = 0; py < MASK_SIZE; py++) {
      const worldZ = ((py + 0.5) / MASK_SIZE) * LAWN_DEPTH - HALF_LAWN_D;
      for (let px = 0; px < MASK_SIZE; px++) {
        const worldX = ((px + 0.5) / MASK_SIZE) * LAWN_WIDTH - HALF_LAWN_W;
        projVec.set(worldX, 0, worldZ).project(camera);

        const idx = py * MASK_SIZE + px;
        const visible =
          projVec.z >= -1 &&
          projVec.z <= 1 &&
          Math.abs(projVec.x) <= 0.96 &&
          Math.abs(projVec.y) <= 0.96;

        pixelPlayableFlags[idx] = visible ? 1 : 0;
        if (visible) {
          playableTotalPixels++;
          if (pixelClearedFlags[idx] === 1) {
            playableClearedPixels++;
          }
        }
      }
    }

    if (playableTotalPixels === 0) {
      playableTotalPixels = 1;
    }
  }

  function mowAt(
    worldX: number,
    worldZ: number,
    headingRad: number,
    radius: number,
  ): MowHitResult {
    const uCenter = (worldX + HALF_LAWN_W) / LAWN_WIDTH;
    const vCenter = (worldZ + HALF_LAWN_D) / LAWN_DEPTH;

    const pxCenter = uCenter * MASK_SIZE;
    const pyCenter = vCenter * MASK_SIZE;
    const rx = (radius / LAWN_WIDTH) * MASK_SIZE;
    const ry = (radius / LAWN_DEPTH) * MASK_SIZE;

    const minX = Math.max(0, Math.floor(pxCenter - rx - 1));
    const maxX = Math.min(MASK_SIZE - 1, Math.ceil(pxCenter + rx + 1));
    const minY = Math.max(0, Math.floor(pyCenter - ry - 1));
    const maxY = Math.min(MASK_SIZE - 1, Math.ceil(pyCenter + ry + 1));

    const stripeVal = Math.round((0.5 + 0.5 * Math.cos(headingRad)) * 255);
    let newlyCutPixels = 0;
    let dirty = false;

    for (let py = minY; py <= maxY; py++) {
      const dy = (py + 0.5 - pyCenter) / ry;
      const dy2 = dy * dy;
      if (dy2 > 1.0) continue;

      for (let px = minX; px <= maxX; px++) {
        const dx = (px + 0.5 - pxCenter) / rx;
        const d2 = dx * dx + dy2;
        if (d2 > 1.0) continue;

        const idx = py * MASK_SIZE + px;
        const off = idx * 4;
        const falloff = d2 < 0.65 ? 1.0 : 1.0 - (d2 - 0.65) / 0.35;
        const targetCut = Math.min(255, Math.round(falloff * 255));

        if (targetCut > maskData[off]) {
          maskData[off] = targetCut;
          maskData[off + 1] = stripeVal;
          maskData[off + 2] = 255;
          dirty = true;

          if (targetCut >= 180 && pixelClearedFlags[idx] === 0) {
            pixelClearedFlags[idx] = 1;
            newlyCutPixels++;
            if (pixelPlayableFlags[idx] === 1) {
              playableClearedPixels++;
            }
          }
        } else if (d2 < 0.72 && maskData[off + 1] !== stripeVal) {
          maskData[off + 1] = stripeVal;
          dirty = true;
        }
      }
    }

    if (dirty) {
      mowMaskTex.needsUpdate = true;
    }

    const clippedFlowers: Array<{ x: number; z: number; color: THREE.Color }> =
      [];
    const r2 = radius * radius;
    let flowerDirty = false;

    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i];
      if (f.cut) continue;
      const dx = f.x - worldX;
      const dz = f.z - worldZ;
      if (dx * dx + dz * dz <= r2) {
        f.cut = true;
        clippedFlowers.push({ x: f.x, z: f.z, color: f.color });
        dummy.position.set(f.x, -2, f.z);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
        dummy.updateMatrix();
        flowerMesh.setMatrixAt(i, dummy.matrix);
        flowerDirty = true;
      }
    }

    if (flowerDirty) {
      flowerMesh.instanceMatrix.needsUpdate = true;
    }

    return { newlyCutPixels, clippedFlowers };
  }

  function sweepAll(alpha: number) {
    const targetVal = Math.min(255, Math.round(alpha * 255));
    for (let i = 0; i < totalPixels; i++) {
      const off = i * 4;
      if (maskData[off] < targetVal) {
        maskData[off] = targetVal;
      }
      if (targetVal >= 180 && pixelClearedFlags[i] === 0) {
        pixelClearedFlags[i] = 1;
        if (pixelPlayableFlags[i] === 1) {
          playableClearedPixels++;
        }
      }
    }
    mowMaskTex.needsUpdate = true;

    if (alpha > 0.5) {
      let flowerDirty = false;
      for (let i = 0; i < flowers.length; i++) {
        if (!flowers[i].cut) {
          flowers[i].cut = true;
          dummy.position.set(flowers[i].x, -2, flowers[i].z);
          dummy.scale.set(0.0001, 0.0001, 0.0001);
          dummy.updateMatrix();
          flowerMesh.setMatrixAt(i, dummy.matrix);
          flowerDirty = true;
        }
      }
      if (flowerDirty) flowerMesh.instanceMatrix.needsUpdate = true;
    }
  }

  function reset() {
    playableClearedPixels = 0;
    pixelClearedFlags.fill(0);
    for (let i = 0; i < totalPixels; i++) {
      maskData[i * 4 + 0] = 0;
      maskData[i * 4 + 1] = 128;
      maskData[i * 4 + 2] = 0;
      maskData[i * 4 + 3] = 255;
    }
    mowMaskTex.needsUpdate = true;

    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i];
      f.cut = false;
      dummy.position.set(f.x, 0.56 + f.scale * 0.14, f.z);
      dummy.rotation.set(0.2, f.rotY, 0.1);
      dummy.scale.set(f.scale, f.scale * 0.65, f.scale);
      dummy.updateMatrix();
      flowerMesh.setMatrixAt(i, dummy.matrix);
    }
    flowerMesh.instanceMatrix.needsUpdate = true;
  }

  let currentDarkMix = 0;

  function update(
    time: number,
    mowerX: number,
    mowerZ: number,
    isDark: boolean,
  ) {
    const targetDark = isDark ? 1 : 0;
    currentDarkMix += (targetDark - currentDarkMix) * 0.08;

    grassMat.uniforms.uTime.value = time;
    grassMat.uniforms.uMowerPos.value.set(mowerX, mowerZ);
    grassMat.uniforms.uDarkMix.value = currentDarkMix;

    groundMat.uniforms.uDarkMix.value = currentDarkMix;
    shadowMat.opacity = isDark ? 0.2 : 0.34;
  }

  function dispose() {
    baseBladeGeom.dispose();
    instancedGeom.dispose();
    grassMat.dispose();
    groundGeom.dispose();
    groundMat.dispose();
    groundTex.dispose();
    shadowPlane.geometry.dispose();
    shadowMat.dispose();
    flowerGeom.dispose();
    flowerMat.dispose();
    mowMaskTex.dispose();
  }

  return {
    group,
    updateVisibleMask,
    mowAt,
    getCoverage: () => playableClearedPixels / playableTotalPixels,
    getBladesCut: () =>
      Math.round(
        (playableClearedPixels / playableTotalPixels) *
          Math.round(BLADE_COUNT * (playableTotalPixels / totalPixels)),
      ),
    sweepAll,
    reset,
    update,
    dispose,
  };
}
