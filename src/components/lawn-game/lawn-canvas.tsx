"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { createGardenEnvironment } from "./garden-environment";
import { createGrassField } from "./grass-field";
import { createMowerModel } from "./mower-model";
import { createParticleSystem } from "./particles";
import {
  CLEAR_THRESHOLD,
  HALF_LAWN_D,
  HALF_LAWN_W,
  LAWN_DEPTH,
  LAWN_WIDTH,
  MOW_CUT_RADIUS,
  type GamePhase,
  type MowStats,
} from "./types";
import type { MowerInputRef } from "./use-mower-controls";

interface LawnCanvasProps {
  inputRef: MutableRefObject<MowerInputRef>;
  isDark: boolean;
  phase: GamePhase;
  resetCounter: number;
  onPointerTarget: (x: number, z: number, down: boolean) => void;
  onPointerRelease: () => void;
  onProgress: (stats: MowStats) => void;
  onStartCelebrating: () => void;
  onCleared: (stats: MowStats) => void;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function LawnCanvas({
  inputRef,
  isDark,
  phase,
  resetCounter,
  onPointerTarget,
  onPointerRelease,
  onProgress,
  onStartCelebrating,
  onCleared,
}: LawnCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Keep latest props in refs so the Three.js loop never tears down on state updates
  const isDarkRef = useRef(isDark);
  const phaseRef = useRef(phase);
  const callbacksRef = useRef({
    onPointerTarget,
    onPointerRelease,
    onProgress,
    onStartCelebrating,
    onCleared,
  });

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    callbacksRef.current = {
      onPointerTarget,
      onPointerRelease,
      onProgress,
      onStartCelebrating,
      onCleared,
    };
  }, [
    onPointerTarget,
    onPointerRelease,
    onProgress,
    onStartCelebrating,
    onCleared,
  ]);

  const resetFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (resetCounter > 0 && resetFnRef.current) {
      resetFnRef.current();
    }
  }, [resetCounter]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      120,
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    container.appendChild(renderer.domElement);

    // Build 3D world modules
    const environment = createGardenEnvironment(scene);
    scene.add(environment.group);

    const grassField = createGrassField();
    scene.add(grassField.group);

    const particles = createParticleSystem();
    scene.add(particles.group);

    const mower = createMowerModel();
    scene.add(mower.group);

    // Camera framing calculation so the full yard fits nicely on desktop & portrait mobile
    const baseCamPos = new THREE.Vector3();
    const baseLookAt = new THREE.Vector3(0, 0, 0.25);

    function computeCameraFraming() {
      const w = container?.clientWidth ?? window.innerWidth;
      const h = Math.max(1, container?.clientHeight ?? window.innerHeight);
      const aspect = w / h;
      camera.aspect = aspect;
      camera.fov = aspect < 0.85 ? 50 : 42;
      camera.updateProjectionMatrix();

      const vFovRad = THREE.MathUtils.degToRad(camera.fov);
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);

      const targetW = LAWN_WIDTH + 3.0;
      const targetD = LAWN_DEPTH + 3.4;

      const distForH = (targetD * 0.52) / Math.tan(vFovRad / 2);
      const distForW = (targetW * 0.56) / Math.tan(hFovRad / 2);
      const dist = Math.max(distForH, distForW, 13.5);

      const elevation = aspect < 0.85 ? 0.96 : 0.78; // Higher angle on portrait mobile
      baseCamPos.set(
        0,
        Math.sin(elevation) * dist,
        Math.cos(elevation) * dist + 0.8,
      );
      baseLookAt.set(0, 0, 0.25);
    }

    computeCameraFraming();
    camera.position.copy(baseCamPos);
    camera.lookAt(baseLookAt);

    // Mower simulation state
    const mowerPos = new THREE.Vector3(0, 0, HALF_LAWN_D - 1.35);
    const mowerVel = new THREE.Vector3(0, 0, 0);
    let mowerHeading = Math.PI; // Facing -Z (into the lawn)
    let startTime = 0;
    let hasMoved = false;
    let celebratingTimer = 0;
    let clearedNotified = false;
    let lastReportedProgress = -1;
    let ringPulse = 0;

    function resetSimulation() {
      grassField.reset();
      mowerPos.set(0, 0, HALF_LAWN_D - 1.35);
      mowerVel.set(0, 0, 0);
      mowerHeading = Math.PI;
      mower.group.position.copy(mowerPos);
      mower.group.rotation.y = mowerHeading;
      startTime = 0;
      hasMoved = false;
      celebratingTimer = 0;
      clearedNotified = false;
      lastReportedProgress = -1;
      // Mow the initial spot under the mower so it sits cleanly on cut turf
      grassField.mowAt(mowerPos.x, mowerPos.z, mowerHeading, MOW_CUT_RADIUS * 0.85);
      callbacksRef.current.onProgress({
        progress: grassField.getCoverage(),
        elapsedSeconds: 0,
        bladesCut: grassField.getBladesCut(),
      });
    }

    resetFnRef.current = resetSimulation;
    resetSimulation();

    // Pointer raycasting onto the y = 0 lawn plane
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();

    function projectPointer(clientX: number, clientY: number) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        const clampedX = THREE.MathUtils.clamp(
          hitPoint.x,
          -HALF_LAWN_W + 0.35,
          HALF_LAWN_W - 0.35,
        );
        const clampedZ = THREE.MathUtils.clamp(
          hitPoint.z,
          -HALF_LAWN_D + 0.35,
          HALF_LAWN_D - 0.35,
        );
        return { x: clampedX, z: clampedZ };
      }
      return null;
    }

    const onPointerDown = (e: PointerEvent) => {
      if (phaseRef.current !== "playing") return;
      renderer.domElement.setPointerCapture(e.pointerId);
      const pt = projectPointer(e.clientX, e.clientY);
      if (pt) {
        callbacksRef.current.onPointerTarget(pt.x, pt.z, true);
        ringPulse = 1.0;
        environment.targetRing.position.set(pt.x, 0.08, pt.z);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (phaseRef.current !== "playing") return;
      if (!inputRef.current.pointerDown) return;
      const pt = projectPointer(e.clientX, e.clientY);
      if (pt) {
        callbacksRef.current.onPointerTarget(pt.x, pt.z, true);
        environment.targetRing.position.set(pt.x, 0.08, pt.z);
        ringPulse = 0.7;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (renderer.domElement.hasPointerCapture(e.pointerId)) {
        renderer.domElement.releasePointerCapture(e.pointerId);
      }
      callbacksRef.current.onPointerRelease();
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);

    const onResize = () => {
      if (!container) return;
      renderer.setSize(container.clientWidth, container.clientHeight);
      computeCameraFraming();
    };
    window.addEventListener("resize", onResize);

    // Reusable vectors for animation loop
    const desiredVel = new THREE.Vector3();
    const dischargeWorld = new THREE.Vector3();
    const rightDir = new THREE.Vector3();
    const flowerPos = new THREE.Vector3();
    const camTargetPos = new THREE.Vector3();
    const camLookTarget = new THREE.Vector3();

    let lastFrameMs = performance.now();
    const startEpochMs = lastFrameMs;
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const nowMs = performance.now();
      const dt = Math.min((nowMs - lastFrameMs) / 1000, 0.05);
      lastFrameMs = nowMs;
      const elapsed = (nowMs - startEpochMs) / 1000;
      const dark = isDarkRef.current;
      const currentPhase = phaseRef.current;

      const maxSpeed = 7.4;
      let turnRate = 0;

      if (currentPhase === "playing") {
        const inp = inputRef.current;
        desiredVel.set(0, 0, 0);

        if (inp.keyX !== 0 || inp.keyZ !== 0) {
          desiredVel.set(inp.keyX * maxSpeed, 0, inp.keyZ * maxSpeed);
        } else if (Math.abs(inp.gyroX) > 0.04 || Math.abs(inp.gyroZ) > 0.04) {
          desiredVel.set(inp.gyroX * maxSpeed, 0, inp.gyroZ * maxSpeed);
        } else if (inp.pointerTarget) {
          const dx = inp.pointerTarget.x - mowerPos.x;
          const dz = inp.pointerTarget.z - mowerPos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.16) {
            const speedScale = Math.min(1, dist / 1.1);
            desiredVel.set(
              (dx / dist) * maxSpeed * speedScale,
              0,
              (dz / dist) * maxSpeed * speedScale,
            );
          } else if (!inp.pointerDown) {
            inp.pointerTarget = null;
          }
        }

        // Smooth acceleration & friction
        const accel = desiredVel.lengthSq() > 0.01 ? 11.5 : 8.5;
        mowerVel.lerp(desiredVel, Math.min(1, dt * accel));

        const speed = mowerVel.length();
        if (speed > 0.08) {
          if (!hasMoved) {
            hasMoved = true;
            startTime = elapsed;
          }

          const targetHeading = Math.atan2(mowerVel.x, mowerVel.z);
          const diff = shortestAngleDiff(mowerHeading, targetHeading);
          const step = diff * Math.min(1, dt * 11.5);
          mowerHeading += step;
          turnRate = step / Math.max(dt, 0.001);

          mowerPos.x += mowerVel.x * dt;
          mowerPos.z += mowerVel.z * dt;

          // Keep mower neatly inside the stone curb
          const minX = -HALF_LAWN_W + 0.55;
          const maxX = HALF_LAWN_W - 0.55;
          const minZ = -HALF_LAWN_D + 0.55;
          const maxZ = HALF_LAWN_D - 0.55;
          mowerPos.x = THREE.MathUtils.clamp(mowerPos.x, minX, maxX);
          mowerPos.z = THREE.MathUtils.clamp(mowerPos.z, minZ, maxZ);

          // Cut the grass under the deck!
          const hit = grassField.mowAt(
            mowerPos.x,
            mowerPos.z,
            mowerHeading,
            MOW_CUT_RADIUS,
          );

          if (hit.newlyCutPixels > 0) {
            dischargeWorld
              .copy(mower.dischargeLocalPos)
              .applyAxisAngle(THREE.Object3D.DEFAULT_UP, mowerHeading)
              .add(mowerPos);
            rightDir.set(Math.cos(mowerHeading), 0, -Math.sin(mowerHeading));
            const emitCount = Math.min(16, Math.max(2, Math.round(hit.newlyCutPixels * 0.45)));
            particles.emitClippings(dischargeWorld, rightDir, emitCount);
          }

          if (hit.clippedFlowers.length > 0) {
            rightDir.set(Math.cos(mowerHeading), 0, -Math.sin(mowerHeading));
            for (const fl of hit.clippedFlowers) {
              flowerPos.set(fl.x, 0.35, fl.z);
              particles.emitClippings(flowerPos, rightDir, 5, fl.color);
            }
          }

          const coverage = grassField.getCoverage();
          if (Math.abs(coverage - lastReportedProgress) >= 0.005) {
            lastReportedProgress = coverage;
            callbacksRef.current.onProgress({
              progress: Math.min(1, coverage / CLEAR_THRESHOLD),
              elapsedSeconds: hasMoved ? elapsed - startTime : 0,
              bladesCut: grassField.getBladesCut(),
            });
          }

          if (coverage >= CLEAR_THRESHOLD) {
            callbacksRef.current.onStartCelebrating();
            particles.emitCelebrationBurst(mowerPos.x, mowerPos.z);
          }
        }
      } else if (currentPhase === "celebrating") {
        celebratingTimer += dt;
        mowerVel.multiplyScalar(Math.max(0, 1 - dt * 5));
        grassField.sweepAll(Math.min(1, celebratingTimer / 0.65));

        if (!clearedNotified && celebratingTimer >= 1.25) {
          clearedNotified = true;
          callbacksRef.current.onCleared({
            progress: 1,
            elapsedSeconds: hasMoved ? elapsed - startTime : 0,
            bladesCut: grassField.getBladesCut(),
          });
        }
      }

      // Update mower rig
      mower.group.position.copy(mowerPos);
      mower.group.rotation.y = mowerHeading;
      mower.update(dt, mowerVel.length(), turnRate, dark, elapsed);

      // Target click ring pulse fade
      const ringMat = environment.targetRing.material as THREE.MeshBasicMaterial;
      if (ringPulse > 0.01 && currentPhase === "playing") {
        ringPulse = Math.max(0, ringPulse - dt * 1.8);
        ringMat.opacity = ringPulse * 0.75;
        const s = 1 + (1 - ringPulse) * 0.8;
        environment.targetRing.scale.set(s, s, 1);
      } else {
        ringMat.opacity = 0;
      }

      // Subtle dynamic camera follow + celebratory lift
      if (currentPhase === "celebrating" || currentPhase === "cleared") {
        const orbit = Math.sin(elapsed * 0.35) * 1.4;
        camTargetPos.set(
          baseCamPos.x + orbit,
          baseCamPos.y + 1.4,
          baseCamPos.z + 1.1,
        );
        camLookTarget.set(0, 0, 0);
      } else {
        camTargetPos.set(
          baseCamPos.x + mowerPos.x * 0.14,
          baseCamPos.y,
          baseCamPos.z + mowerPos.z * 0.1,
        );
        camLookTarget.set(
          baseLookAt.x + mowerPos.x * 0.12,
          baseLookAt.y,
          baseLookAt.z + mowerPos.z * 0.08,
        );
      }
      camera.position.lerp(camTargetPos, Math.min(1, dt * 3.5));
      camera.lookAt(camLookTarget);

      // Update shaders, lighting, and particles
      grassField.update(elapsed, mowerPos.x, mowerPos.z, dark);
      environment.update(elapsed, dark);
      particles.update(dt, elapsed, dark);

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerUp);

      grassField.dispose();
      particles.dispose();
      environment.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [inputRef]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 h-full w-full select-none"
      aria-label="Interactive 3D lawn mowing game"
    />
  );
}
