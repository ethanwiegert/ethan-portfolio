import * as THREE from "three";

export interface MowerRig {
  group: THREE.Group;
  body: THREE.Group;
  blade: THREE.Mesh;
  wheels: THREE.Group[];
  headlightSpots: THREE.SpotLight[];
  headlightBulbs: THREE.MeshStandardMaterial[];
  dischargeLocalPos: THREE.Vector3;
  update: (
    dt: number,
    speed: number,
    turnRate: number,
    isDark: boolean,
    time: number,
  ) => void;
}

/**
 * Builds a detailed, tactile 3D push/self-propelled lawn mower:
 * - Sculpted crimson metallic deck (echoing Ethan's warm crimson accent)
 * - Side grass discharge chute, engine cowling with cooling fins, fuel cap, pull starter
 * - Spinning under-deck steel cutting blade
 * - Four treaded rubber wheels with silver hubcaps
 * - Chrome tubular handle with cushioned grip and bail bar
 * - Rear woven grass-catcher bag
 * - Dual front LED headlights that illuminate in twilight/dark mode
 */
export function createMowerModel(): MowerRig {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  // Materials
  const deckRedMat = new THREE.MeshStandardMaterial({
    color: 0xb82918,
    metalness: 0.45,
    roughness: 0.28,
  });
  const deckDarkMat = new THREE.MeshStandardMaterial({
    color: 0x222022,
    metalness: 0.5,
    roughness: 0.55,
  });
  const engineMetalMat = new THREE.MeshStandardMaterial({
    color: 0x383c42,
    metalness: 0.72,
    roughness: 0.35,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9dde2,
    metalness: 0.9,
    roughness: 0.16,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1b1c1e,
    metalness: 0.05,
    roughness: 0.9,
  });
  const bagFabricMat = new THREE.MeshStandardMaterial({
    color: 0x272a26,
    metalness: 0.05,
    roughness: 0.92,
  });
  const accentAmberMat = new THREE.MeshStandardMaterial({
    color: 0xffb25e,
    metalness: 0.2,
    roughness: 0.4,
  });

  // Main cutting deck (rounded box + lower skirt)
  const deckBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.72, 0.22, 24),
    deckRedMat,
  );
  deckBase.position.set(0, 0.24, 0.06);
  deckBase.scale.set(1.02, 1, 1.12);
  deckBase.castShadow = true;
  deckBase.receiveShadow = true;
  body.add(deckBase);

  // Front nose bumper
  const bumper = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.12, 0.22),
    deckDarkMat,
  );
  bumper.position.set(0, 0.22, 0.78);
  bumper.castShadow = true;
  body.add(bumper);

  // Side discharge chute (right side +X)
  const chute = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.14, 0.34),
    deckDarkMat,
  );
  chute.position.set(0.72, 0.23, 0.1);
  chute.rotation.z = -0.22;
  chute.castShadow = true;
  body.add(chute);

  // Deck top raised cowling ring
  const cowlRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.56, 0.12, 20),
    deckDarkMat,
  );
  cowlRing.position.set(0, 0.38, 0.08);
  cowlRing.castShadow = true;
  body.add(cowlRing);

  // Engine block & cooling shroud
  const engineShroud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.38, 0.26, 18),
    engineMetalMat,
  );
  engineShroud.position.set(0, 0.53, 0.08);
  engineShroud.castShadow = true;
  body.add(engineShroud);

  // Engine top crimson cap
  const engineCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.33, 0.09, 18),
    deckRedMat,
  );
  engineCap.position.set(0, 0.68, 0.08);
  engineCap.castShadow = true;
  body.add(engineCap);

  // Recoil starter hub + amber stripe
  const starterHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.15, 0.05, 16),
    deckDarkMat,
  );
  starterHub.position.set(0, 0.74, 0.08);
  body.add(starterHub);

  const starterBadge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.02, 16),
    accentAmberMat,
  );
  starterBadge.position.set(0, 0.77, 0.08);
  body.add(starterBadge);

  // Fuel cap + air filter box on engine side
  const fuelCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.06, 12),
    deckDarkMat,
  );
  fuelCap.position.set(-0.22, 0.67, 0.26);
  body.add(fuelCap);

  const airFilter = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.16, 0.22),
    deckDarkMat,
  );
  airFilter.position.set(-0.34, 0.52, 0.05);
  airFilter.castShadow = true;
  body.add(airFilter);

  // Spinning under-deck steel blade
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.025, 0.12),
    chromeMat,
  );
  blade.position.set(0, 0.12, 0.06);
  body.add(blade);

  // Rear grass catcher bag
  const bagGroup = new THREE.Group();
  const bagMain = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.42, 0.64),
    bagFabricMat,
  );
  bagMain.position.set(0, 0.52, -0.78);
  bagMain.rotation.x = 0.12;
  bagMain.castShadow = true;
  bagMain.receiveShadow = true;
  bagGroup.add(bagMain);

  const bagTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.08, 0.56),
    deckDarkMat,
  );
  bagTop.position.set(0, 0.73, -0.76);
  bagTop.rotation.x = 0.12;
  bagGroup.add(bagTop);
  body.add(bagGroup);

  // Tubular chrome push handle (left + right arms + crossbar + foam grip + bail)
  const handleGroup = new THREE.Group();
  const armGeom = new THREE.CylinderGeometry(0.028, 0.028, 1.38, 10);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(armGeom, chromeMat);
    arm.position.set(side * 0.42, 0.84, -0.92);
    arm.rotation.x = -0.68;
    arm.castShadow = true;
    handleGroup.add(arm);
  }

  const gripBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.9, 12),
    rubberMat,
  );
  gripBar.rotation.z = Math.PI / 2;
  gripBar.position.set(0, 1.35, -1.34);
  gripBar.castShadow = true;
  handleGroup.add(gripBar);

  // Red operator-presence bail bar
  const bailBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.78, 10),
    deckRedMat,
  );
  bailBar.rotation.z = Math.PI / 2;
  bailBar.position.set(0, 1.43, -1.3);
  handleGroup.add(bailBar);
  body.add(handleGroup);

  // Dual front LED headlights
  const headlightSpots: THREE.SpotLight[] = [];
  const headlightBulbs: THREE.MeshStandardMaterial[] = [];

  for (const side of [-1, 1]) {
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: 0xffd27a,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    headlightBulbs.push(bulbMat);

    const lampHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.085, 0.1, 14),
      deckDarkMat,
    );
    lampHousing.rotation.x = Math.PI / 2;
    lampHousing.position.set(side * 0.34, 0.33, 0.78);
    body.add(lampHousing);

    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.065, 14),
      bulbMat,
    );
    lens.position.set(side * 0.34, 0.33, 0.835);
    body.add(lens);

    const spot = new THREE.SpotLight(0xffe19c, 0, 10, Math.PI / 4.2, 0.65, 1.4);
    spot.position.set(side * 0.34, 0.34, 0.85);
    const target = new THREE.Object3D();
    target.position.set(side * 0.45, 0.0, 4.4);
    body.add(target);
    spot.target = target;
    body.add(spot);
    headlightSpots.push(spot);
  }

  // 4 chunky treaded wheels (front slightly smaller, rear larger)
  const wheels: THREE.Group[] = [];
  const wheelSpecs = [
    { x: -0.68, z: 0.52, r: 0.2 },
    { x: 0.68, z: 0.52, r: 0.2 },
    { x: -0.72, z: -0.46, r: 0.25 },
    { x: 0.72, z: -0.46, r: 0.25 },
  ];

  for (const spec of wheelSpecs) {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(spec.x, spec.r, spec.z);

    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.r, spec.r, 0.14, 18),
      rubberMat,
    );
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wheelGroup.add(tire);

    // Hubcap
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.r * 0.58, spec.r * 0.58, 0.155, 12),
      chromeMat,
    );
    hub.rotation.z = Math.PI / 2;
    wheelGroup.add(hub);

    // Lug spokes so wheel spin is clearly visible
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.165, spec.r * 0.95, 0.045),
      deckRedMat,
    );
    wheelGroup.add(spoke);

    group.add(wheelGroup);
    wheels.push(wheelGroup);
  }

  const dischargeLocalPos = new THREE.Vector3(0.86, 0.24, 0.12);

  function update(
    dt: number,
    speed: number,
    turnRate: number,
    isDark: boolean,
    time: number,
  ) {
    // Fast spinning under-deck blade
    blade.rotation.y += dt * (28 + speed * 4);

    // Subtle engine vibration & dynamic suspension tilt
    const vib = Math.sin(time * 58) * 0.0055 + Math.cos(time * 83) * 0.003;
    body.position.y = vib;
    const targetPitch = -Math.min(speed * 0.012, 0.05);
    const targetRoll = THREE.MathUtils.clamp(turnRate * 0.045, -0.09, 0.09);
    body.rotation.x += (targetPitch - body.rotation.x) * Math.min(1, dt * 10);
    body.rotation.z += (targetRoll - body.rotation.z) * Math.min(1, dt * 10);

    // Rotate wheels proportional to forward travel
    for (let i = 0; i < wheels.length; i++) {
      const r = wheelSpecs[i].r;
      wheels[i].rotation.x += (speed * dt) / r;
    }

    // Headlights glow warmly in dark/twilight mode
    const targetIntensity = isDark ? 9.0 : 0.0;
    const targetEmissive = isDark ? 2.6 : 0.25;
    for (let i = 0; i < headlightSpots.length; i++) {
      headlightSpots[i].intensity +=
        (targetIntensity - headlightSpots[i].intensity) * Math.min(1, dt * 6);
      headlightBulbs[i].emissiveIntensity +=
        (targetEmissive - headlightBulbs[i].emissiveIntensity) *
        Math.min(1, dt * 6);
    }
  }

  return {
    group,
    body,
    blade,
    wheels,
    headlightSpots,
    headlightBulbs,
    dischargeLocalPos,
    update,
  };
}
