import * as THREE from "three";

export interface GardenEnvironment {
  group: THREE.Group;
  targetRing: THREE.Mesh;
  update: (time: number, isDark: boolean) => void;
  dispose: () => void;
}

/**
 * Provides the full-screen sunlit afternoon / moonlit twilight lighting rig,
 * subtle atmospheric depth, and click-to-move target ring without boxing the
 * lawn inside a fence or border.
 */
export function createGardenEnvironment(scene: THREE.Scene): GardenEnvironment {
  const group = new THREE.Group();

  // Sky/ground hemisphere bounce lighting
  const hemiLight = new THREE.HemisphereLight(0xd9efff, 0x3b5c24, 1.12);
  group.add(hemiLight);

  // Primary directional sun / moonlight with soft shadows across the full viewport
  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.3);
  sunLight.position.set(11, 20, 9);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 55;
  sunLight.shadow.camera.left = -16;
  sunLight.shadow.camera.right = 16;
  sunLight.shadow.camera.top = 14;
  sunLight.shadow.camera.bottom = -14;
  sunLight.shadow.bias = -0.0005;
  group.add(sunLight);

  // Warm opposite rim fill so grass blades and mower deck pop in 3D
  const fillLight = new THREE.DirectionalLight(0xffcb8c, 0.55);
  fillLight.position.set(-10, 8, -8);
  group.add(fillLight);

  // Subtle click-to-move target ripple ring on the lawn
  const ringGeom = new THREE.RingGeometry(0.24, 0.35, 28);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const targetRing = new THREE.Mesh(ringGeom, ringMat);
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.09;
  group.add(targetRing);

  const dayBg = new THREE.Color(0x3a6424);
  const nightBg = new THREE.Color(0x132014);
  const currentBg = dayBg.clone();
  scene.background = currentBg;

  let darkMix = 0;

  function update(_time: number, isDark: boolean) {
    const targetDark = isDark ? 1 : 0;
    darkMix += (targetDark - darkMix) * 0.07;

    currentBg.lerpColors(dayBg, nightBg, darkMix);
    scene.background = currentBg;

    hemiLight.intensity = THREE.MathUtils.lerp(1.12, 0.74, darkMix);
    hemiLight.color.setHex(isDark ? 0x7b9cc4 : 0xd9efff);
    sunLight.intensity = THREE.MathUtils.lerp(2.3, 1.05, darkMix);
    sunLight.color.setHex(isDark ? 0xb8d0f2 : 0xfff1d6);
    fillLight.intensity = THREE.MathUtils.lerp(0.55, 0.45, darkMix);
  }

  function dispose() {
    ringGeom.dispose();
    ringMat.dispose();
  }

  return {
    group,
    targetRing,
    update,
    dispose,
  };
}
