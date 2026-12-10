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
      40,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      120,
    );

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
        alpha: false,
      });
    } catch {
      // Fallback cleanly to the portfolio/agent screen if WebGL is unavailable
      callbacksRef.current.onCleared({
        progress: 1,
        elapsedSeconds: 0,
        bladesCut: 0,
      });
      return;
    }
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

    const environment = createGardenEnvironment(scene);
    scene.add(environment.group);

    const grassField = createGrassField();
    scene.add(grassField.group);

    const particles = createParticleSystem();
    scene.add(particles.group);

    const mower = createMowerModel();
    scene.add(mower.group);

    // Raycasting helpers for viewport bounds & pointer picking
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();

    // Visible playable ground bounds (updated on mount & resize)
    let visibleMinZ = -5;
    let visibleMaxZ = 5;
    let visibleHalfWTop = 7;
    let visibleHalfWBottom = 5.5;

    const baseCamPos = new THREE.Vector3();
    const baseLookAt = new THREE.Vector3(0, 0, 0);

    function projectNdcToGround(nx: number, ny: number, out: THREE.Vector3) {
      pointerNdc.set(nx, ny);
      raycaster.setFromCamera(pointerNdc, camera);
      return raycaster.ray.intersectPlane(groundPlane, out);
    }

    function computeCameraFraming() {
      const w = container?.clientWidth ?? window.innerWidth;
      const h = Math.max(1, container?.clientHeight ?? window.innerHeight);
      const aspect = w / h;
      camera.aspect = aspect;
      camera.fov = 40;
      camera.updateProjectionMatrix();

      // Immersive elevated 3D angle where the lush lawn fills 100% of the viewport
      // Slightly closer on tall portrait phones so mower & grass stay chunky & responsive
      const dist = aspect < 0.85 ? 12.8 : 13.4;
      const elevation = aspect < 0.85 ? 1.18 : 1.12;
      baseCamPos.set(
        0,
        Math.sin(elevation) * dist,
        Math.cos(elevation) * dist,
      );
      baseLookAt.set(0, 0, 0);
      camera.position.copy(baseCamPos);
      camera.lookAt(baseLookAt);
      camera.updateMatrixWorld();

      // Raycast the 4 viewport corners onto y=0 to get exact on-screen playable bounds
      const topRight = new THREE.Vector3();
      const bottomRight = new THREE.Vector3();
      if (
        projectNdcToGround(0.95, 0.94, topRight) &&
        projectNdcToGround(0.95, -0.92, bottomRight)
      ) {
        visibleMinZ = Math.max(-HALF_LAWN_D + 0.6, topRight.z);
        visibleMaxZ = Math.min(HALF_LAWN_D - 0.6, bottomRight.z);
        visibleHalfWTop = Math.min(HALF_LAWN_W - 0.6, Math.abs(topRight.x));
        visibleHalfWBottom = Math.min(
          HALF_LAWN_W - 0.6,
          Math.abs(bottomRight.x),
        );
      }

      grassField.updateVisibleMask(camera);
    }

    /** Clamps a world (x, z) position inside the visible on-screen trapezoid */
    function clampToVisibleLawn(x: number, z: number) {
      const cz = THREE.MathUtils.clamp(z, visibleMinZ, visibleMaxZ);
      const t =
        visibleMaxZ > visibleMinZ
          ? (cz - visibleMinZ) / (visibleMaxZ - visibleMinZ)
          : 0.5;
      const halfW = THREE.MathUtils.lerp(
        visibleHalfWTop,
        visibleHalfWBottom,
        t,
      );
      const cx = THREE.MathUtils.clamp(x, -halfW, halfW);
      return { x: cx, z: cz };
    }

    computeCameraFraming();

    // Mower simulation state
    const mowerPos = new THREE.Vector3(0, 0, visibleMaxZ * 0.65);
    const mowerVel = new THREE.Vector3(0, 0, 0);
    let mowerHeading = Math.PI;
    let startTime = 0;
    let hasMoved = false;
    let celebratingTimer = 0;
    let clearedNotified = false;
    let lastReportedProgress = -1;
    let ringPulse = 0;

    function resetSimulation() {
      camera.position.copy(baseCamPos);
      camera.lookAt(baseLookAt);
      camera.updateMatrixWorld();
      grassField.reset();
      grassField.updateVisibleMask(camera);
      mowerPos.set(0, 0, visibleMaxZ * 0.65);
      mowerVel.set(0, 0, 0);
      mowerHeading = Math.PI;
      mower.group.position.copy(mowerPos);
      mower.group.rotation.y = mowerHeading;
      startTime = 0;
      hasMoved = false;
      celebratingTimer = 0;
      clearedNotified = false;
      lastReportedProgress = -1;
      grassField.mowAt(
        mowerPos.x,
        mowerPos.z,
        mowerHeading,
        MOW_CUT_RADIUS * 0.85,
      );
      callbacksRef.current.onProgress({
        progress: grassField.getCoverage(),
        elapsedSeconds: 0,
        bladesCut: grassField.getBladesCut(),
      });
    }

    resetFnRef.current = resetSimulation;
    resetSimulation();

    function projectPointer(clientX: number, clientY: number) {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
      if (projectNdcToGround(nx, ny, hitPoint)) {
        return clampToVisibleLawn(hitPoint.x, hitPoint.z);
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
        environment.targetRing.position.set(pt.x, 0.09, pt.z);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (phaseRef.current !== "playing") return;
      if (!inputRef.current.pointerDown) return;
      const pt = projectPointer(e.clientX, e.clientY);
      if (pt) {
        callbacksRef.current.onPointerTarget(pt.x, pt.z, true);
        environment.targetRing.position.set(pt.x, 0.09, pt.z);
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
      const clamped = clampToVisibleLawn(mowerPos.x, mowerPos.z);
      mowerPos.x = clamped.x;
      mowerPos.z = clamped.z;
    };
    window.addEventListener("resize", onResize);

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

      const maxSpeed = 7.6;
      let turnRate = 0;

      if (currentPhase === "playing") {
        const inp = inputRef.current;
        desiredVel.set(0, 0, 0);

        if (inp.keyX !== 0 || inp.keyZ !== 0) {
          desiredVel.set(inp.keyX * maxSpeed, 0, inp.keyZ * maxSpeed);
        } else if (inp.pointerDown && inp.pointerTarget) {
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
          }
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
          } else {
            inp.pointerTarget = null;
          }
        }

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

          const clamped = clampToVisibleLawn(
            mowerPos.x + mowerVel.x * dt,
            mowerPos.z + mowerVel.z * dt,
          );
          mowerPos.x = clamped.x;
          mowerPos.z = clamped.z;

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
            const emitCount = Math.min(
              16,
              Math.max(2, Math.round(hit.newlyCutPixels * 0.45)),
            );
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

      mower.group.position.copy(mowerPos);
      mower.group.rotation.y = mowerHeading;
      mower.update(dt, mowerVel.length(), turnRate, dark, elapsed);

      const ringMat = environment.targetRing.material as THREE.MeshBasicMaterial;
      if (ringPulse > 0.01 && currentPhase === "playing") {
        ringPulse = Math.max(0, ringPulse - dt * 1.8);
        ringMat.opacity = ringPulse * 0.75;
        const s = 1 + (1 - ringPulse) * 0.8;
        environment.targetRing.scale.set(s, s, 1);
      } else {
        ringMat.opacity = 0;
      }

      // Keep camera locked cleanly over the full-screen grass expanse with subtle celebration drift
      if (currentPhase === "celebrating" || currentPhase === "cleared") {
        const orbit = Math.sin(elapsed * 0.35) * 0.6;
        camTargetPos.set(baseCamPos.x + orbit, baseCamPos.y + 0.8, baseCamPos.z + 0.5);
        camLookTarget.set(0, 0, 0);
      } else {
        camTargetPos.copy(baseCamPos);
        camLookTarget.copy(baseLookAt);
      }
      camera.position.lerp(camTargetPos, Math.min(1, dt * 4));
      camera.lookAt(camLookTarget);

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
