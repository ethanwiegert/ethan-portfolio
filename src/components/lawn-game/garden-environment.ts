import * as THREE from "three";
import { createWoodTexture } from "./textures";
import { HALF_LAWN_D, HALF_LAWN_W, LAWN_DEPTH, LAWN_WIDTH } from "./types";

export interface GardenEnvironment {
  group: THREE.Group;
  targetRing: THREE.Mesh;
  update: (time: number, isDark: boolean) => void;
  dispose: () => void;
}

/**
 * Builds the cozy backyard environment around the playable lawn:
 * - Warm cedar wooden fence with posts, rails, and varied planks
 * - Outer lawn/garden border, layered corner shrubs, garden stones, and stepping stones
 * - Dynamic day (golden afternoon) / night (warm twilight) lighting rig
 * - Subtle glowing target indicator ring for click-to-mow feedback
 */
export function createGardenEnvironment(scene: THREE.Scene): GardenEnvironment {
  const group = new THREE.Group();

  // Lighting rig
  const hemiLight = new THREE.HemisphereLight(0xd9efff, 0x3b5c24, 1.05);
  group.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.25);
  sunLight.position.set(11, 18, 9);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 45;
  sunLight.shadow.camera.left = -12;
  sunLight.shadow.camera.right = 12;
  sunLight.shadow.camera.top = 10;
  sunLight.shadow.camera.bottom = -10;
  sunLight.shadow.bias = -0.0005;
  group.add(sunLight);

  // Soft warm rim fill from opposite side
  const fillLight = new THREE.DirectionalLight(0xffcb8c, 0.55);
  fillLight.position.set(-10, 7, -8);
  group.add(fillLight);

  // Warm corner garden lantern point lights (glow warmly in dark/twilight mode)
  const lanternLights: THREE.PointLight[] = [];
  const lanternBulbMats: THREE.MeshStandardMaterial[] = [];

  // Outer surround ground (darker garden mulch & border grass)
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0x344a27,
    roughness: 0.95,
    metalness: 0.0,
  });
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    outerGroundMat,
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.03;
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // Warm stone edging curb around the playable lawn
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xb9aa96,
    roughness: 0.88,
    metalness: 0.04,
  });
  const curbThick = 0.22;
  const curbH = 0.14;
  const curbN = new THREE.Mesh(
    new THREE.BoxGeometry(LAWN_WIDTH + curbThick * 2, curbH, curbThick),
    curbMat,
  );
  curbN.position.set(0, curbH * 0.4, -HALF_LAWN_D - curbThick * 0.5);
  curbN.receiveShadow = true;
  group.add(curbN);

  const curbS = curbN.clone();
  curbS.position.z = HALF_LAWN_D + curbThick * 0.5;
  group.add(curbS);

  const curbW = new THREE.Mesh(
    new THREE.BoxGeometry(curbThick, curbH, LAWN_DEPTH),
    curbMat,
  );
  curbW.position.set(-HALF_LAWN_W - curbThick * 0.5, curbH * 0.4, 0);
  curbW.receiveShadow = true;
  group.add(curbW);

  const curbE = curbW.clone();
  curbE.position.x = HALF_LAWN_W + curbThick * 0.5;
  group.add(curbE);

  // Cedar wood fence perimeter (back, left, right — keep front open so camera never gets blocked!)
  const woodTex = createWoodTexture();
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.84,
    metalness: 0.02,
  });
  const postMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: 0xd8c3aa,
    roughness: 0.88,
  });

  const fenceOffset = 0.58;
  const fx = HALF_LAWN_W + fenceOffset;
  const fz = HALF_LAWN_D + fenceOffset;

  function buildFenceRun(
    startX: number,
    startZ: number,
    endX: number,
    endZ: number,
    height: number,
  ) {
    const dx = endX - startX;
    const dz = endZ - startZ;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    const runGroup = new THREE.Group();
    runGroup.position.set((startX + endX) / 2, 0, (startZ + endZ) / 2);
    runGroup.rotation.y = angle;

    // Horizontal rails
    const railGeom = new THREE.BoxGeometry(0.08, 0.1, len);
    for (const ry of [height * 0.3, height * 0.74]) {
      const rail = new THREE.Mesh(railGeom, postMat);
      rail.position.set(0, ry, 0);
      rail.castShadow = true;
      rail.receiveShadow = true;
      runGroup.add(rail);
    }

    // Vertical planks
    const plankStep = 0.24;
    const plankCount = Math.floor(len / plankStep);
    const plankGeom = new THREE.BoxGeometry(0.045, height, 0.21);
    for (let i = 0; i < plankCount; i++) {
      const zPos = -len / 2 + (i + 0.5) * plankStep;
      const plank = new THREE.Mesh(plankGeom, woodMat);
      const jitterH = 0.96 + ((i * 37) % 10) * 0.008;
      plank.scale.y = jitterH;
      plank.position.set(0.03, (height * jitterH) / 2, zPos);
      plank.castShadow = true;
      plank.receiveShadow = true;
      runGroup.add(plank);
    }

    // Posts every ~2.5 units
    const postCount = Math.max(2, Math.round(len / 2.6) + 1);
    const postGeom = new THREE.BoxGeometry(0.16, height + 0.14, 0.16);
    for (let i = 0; i < postCount; i++) {
      const t = i / (postCount - 1);
      const post = new THREE.Mesh(postGeom, postMat);
      post.position.set(-0.02, (height + 0.14) / 2, -len / 2 + t * len);
      post.castShadow = true;
      post.receiveShadow = true;
      runGroup.add(post);
    }

    group.add(runGroup);
  }

  // Back fence (-Z) and side fences (-X, +X)
  buildFenceRun(-fx, -fz, fx, -fz, 1.38);
  buildFenceRun(-fx, -fz, -fx, fz, 1.15);
  buildFenceRun(fx, -fz, fx, fz, 1.15);

  // Corner post lanterns (back-left & back-right) for twilight ambiance
  const lanternPostCoords = [
    [-fx, -fz],
    [fx, -fz],
    [-fx, fz],
    [fx, fz],
  ];
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x2a2420,
    metalness: 0.6,
    roughness: 0.4,
  });

  for (const [lx, lz] of lanternPostCoords) {
    const postY = lz < 0 ? 1.56 : 1.34;
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffb25e,
      emissiveIntensity: 0.25,
      roughness: 0.25,
    });
    lanternBulbMats.push(bulbMat);

    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.2, 0.16),
      bulbMat,
    );
    glass.position.set(lx, postY + 0.1, lz);
    group.add(glass);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.17, 0.11, 4),
      capMat,
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.set(lx, postY + 0.25, lz);
    group.add(roof);

    const light = new THREE.PointLight(0xffb866, 0, 11, 1.6);
    light.position.set(lx, postY + 0.18, lz);
    group.add(light);
    lanternLights.push(light);
  }

  // Stylized corner garden shrubs & smooth river rocks outside the fence
  const shrubMatA = new THREE.MeshStandardMaterial({
    color: 0x356426,
    roughness: 0.85,
  });
  const shrubMatB = new THREE.MeshStandardMaterial({
    color: 0x4a7d2f,
    roughness: 0.85,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x7e7971,
    roughness: 0.9,
  });

  const shrubClusters = [
    { x: -fx - 0.95, z: -fz - 0.7, s: 1.05 },
    { x: -fx - 1.4, z: -fz + 1.5, s: 0.85 },
    { x: fx + 0.95, z: -fz - 0.75, s: 1.15 },
    { x: fx + 1.3, z: -fz + 1.8, s: 0.9 },
    { x: -3.2, z: -fz - 1.1, s: 1.25 },
    { x: 3.6, z: -fz - 1.15, s: 1.1 },
    { x: -fx - 1.1, z: fz - 1.2, s: 0.8 },
    { x: fx + 1.1, z: fz - 1.0, s: 0.85 },
  ];

  const bushGeom = new THREE.IcosahedronGeometry(0.75, 1);
  for (let i = 0; i < shrubClusters.length; i++) {
    const c = shrubClusters[i];
    for (let j = 0; j < 3; j++) {
      const m = new THREE.Mesh(bushGeom, j % 2 === 0 ? shrubMatA : shrubMatB);
      const angle = (j / 3) * Math.PI * 2 + i;
      m.position.set(
        c.x + Math.cos(angle) * 0.42 * c.s,
        0.48 * c.s + (j === 0 ? 0.22 : 0),
        c.z + Math.sin(angle) * 0.38 * c.s,
      );
      m.scale.set(
        (0.75 + j * 0.12) * c.s,
        (0.65 + (j === 0 ? 0.25 : 0)) * c.s,
        (0.75 + j * 0.1) * c.s,
      );
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
  }

  // Smooth decorative garden stones along the front stone walk
  const stoneGeom = new THREE.CylinderGeometry(0.55, 0.62, 0.08, 9);
  for (let i = -2; i <= 2; i++) {
    const stone = new THREE.Mesh(stoneGeom, curbMat);
    stone.position.set(i * 1.45, 0.015, HALF_LAWN_D + 1.15 + (i % 2) * 0.14);
    stone.scale.set(1.1, 1, 0.72);
    stone.rotation.y = i * 0.35;
    stone.receiveShadow = true;
    group.add(stone);
  }

  // Accent rocks near corners
  const rockGeom = new THREE.DodecahedronGeometry(0.32, 0);
  const rockCoords = [
    [-fx - 0.5, fz + 0.65],
    [fx + 0.55, fz + 0.55],
    [-fx - 0.75, -0.5],
    [fx + 0.75, 0.8],
  ];
  for (let i = 0; i < rockCoords.length; i++) {
    const [rx, rz] = rockCoords[i];
    const rock = new THREE.Mesh(rockGeom, rockMat);
    rock.position.set(rx, 0.14, rz);
    rock.scale.set(1.2, 0.68, 0.95);
    rock.rotation.set(0.2, i * 1.1, 0.1);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Subtle click-to-move target ripple ring on the lawn
  const ringGeom = new THREE.RingGeometry(0.22, 0.32, 28);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const targetRing = new THREE.Mesh(ringGeom, ringMat);
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.08;
  group.add(targetRing);

  const dayBg = new THREE.Color(0xcfe8c8);
  const nightBg = new THREE.Color(0x161b18);
  const currentBg = dayBg.clone();
  const fog = new THREE.FogExp2(0xcfe8c8, 0.016);
  scene.background = currentBg;
  scene.fog = fog;

  let darkMix = 0;

  function update(time: number, isDark: boolean) {
    const targetDark = isDark ? 1 : 0;
    darkMix += (targetDark - darkMix) * 0.07;

    currentBg.lerpColors(dayBg, nightBg, darkMix);
    scene.background = currentBg;
    fog.color.copy(currentBg);
    fog.density = THREE.MathUtils.lerp(0.014, 0.024, darkMix);

    // Lighting adaptation
    hemiLight.intensity = THREE.MathUtils.lerp(1.12, 0.72, darkMix);
    hemiLight.color.setHex(isDark ? 0x7b9cc4 : 0xd9efff);
    sunLight.intensity = THREE.MathUtils.lerp(2.3, 0.98, darkMix);
    sunLight.color.setHex(isDark ? 0xb8d0f2 : 0xfff1d6);
    fillLight.intensity = THREE.MathUtils.lerp(0.55, 0.42, darkMix);

    // Warm lanterns glow softly in dark mode
    const lanternTarget = isDark ? 4.4 + Math.sin(time * 3.2) * 0.25 : 0;
    const bulbTarget = isDark ? 2.6 : 0.15;
    for (let i = 0; i < lanternLights.length; i++) {
      lanternLights[i].intensity += (lanternTarget - lanternLights[i].intensity) * 0.1;
      lanternBulbMats[i].emissiveIntensity +=
        (bulbTarget - lanternBulbMats[i].emissiveIntensity) * 0.1;
    }

    // Outer ground darkens harmoniously
    outerGroundMat.color.setHex(isDark ? 0x1b291c : 0x38542a);
  }

  function dispose() {
    woodTex.dispose();
    woodMat.dispose();
    postMat.dispose();
    outerGroundMat.dispose();
    curbMat.dispose();
    shrubMatA.dispose();
    shrubMatB.dispose();
    rockMat.dispose();
    capMat.dispose();
    ringGeom.dispose();
    ringMat.dispose();
    for (const m of lanternBulbMats) m.dispose();
  }

  return {
    group,
    targetRing,
    update,
    dispose,
  };
}
