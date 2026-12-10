"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { GyroState, InputMode } from "./types";

const noopSubscribe = () => () => {};

function detectTouchDevice(): boolean {
  return window.matchMedia("(pointer: coarse)").matches;
}

function detectGyroSupported(): boolean {
  return typeof window.DeviceOrientationEvent !== "undefined";
}

function detectGyroPermissionNeeded(): boolean {
  const ctor = window.DeviceOrientationEvent as
    | (typeof DeviceOrientationEvent & {
        requestPermission?: () => Promise<"granted" | "denied">;
      })
    | undefined;
  return typeof ctor !== "undefined" && typeof ctor.requestPermission === "function";
}

export interface MowerInputRef {
  /** Keyboard velocity intent (-1..1 on X and Z) */
  keyX: number;
  keyZ: number;
  /** Gyroscope tilt velocity intent (-1..1 on X and Z) */
  gyroX: number;
  gyroZ: number;
  /** Pointer target in world coordinates (null if none) */
  pointerTarget: { x: number; z: number } | null;
  /** Whether pointer button/touch is currently held down */
  pointerDown: boolean;
  /** Most recently used input mode */
  mode: InputMode;
}

type DeviceOrientationCtor = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};

export function useMowerControls(enabled: boolean) {
  const inputRef = useRef<MowerInputRef>({
    keyX: 0,
    keyZ: 0,
    gyroX: 0,
    gyroZ: 0,
    pointerTarget: null,
    pointerDown: false,
    mode: "idle",
  });

  const pressedKeys = useRef<Set<string>>(new Set());
  const gyroBaseline = useRef<{ beta: number; gamma: number } | null>(null);
  const gyroListening = useRef(false);

  const isTouchDevice = useSyncExternalStore(
    noopSubscribe,
    detectTouchDevice,
    () => false,
  );
  const gyroSupported = useSyncExternalStore(
    noopSubscribe,
    detectGyroSupported,
    () => false,
  );
  const initialPermissionNeeded = useSyncExternalStore(
    noopSubscribe,
    detectGyroPermissionNeeded,
    () => false,
  );

  const [gyroRuntime, setGyroRuntime] = useState({
    active: false,
    denied: false,
    tiltX: 0,
    tiltY: 0,
  });

  const gyroState: GyroState = {
    supported: gyroSupported,
    permissionNeeded: initialPermissionNeeded && !gyroRuntime.active,
    active: gyroRuntime.active,
    denied: gyroRuntime.denied,
    tiltX: gyroRuntime.tiltX,
    tiltY: gyroRuntime.tiltY,
  };

  const recomputeKeyboard = useCallback(() => {
    const keys = pressedKeys.current;
    let x = 0;
    let z = 0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) x -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) x += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW")) z -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) z += 1;

    if (x !== 0 && z !== 0) {
      const inv = 1 / Math.SQRT2;
      x *= inv;
      z *= inv;
    }

    inputRef.current.keyX = x;
    inputRef.current.keyZ = z;
    if (x !== 0 || z !== 0) {
      inputRef.current.pointerTarget = null;
      inputRef.current.mode = "keyboard";
    }
  }, []);

  // Keyboard listeners (Arrow keys + WASD)
  useEffect(() => {
    if (!enabled) {
      pressedKeys.current.clear();
      inputRef.current.keyX = 0;
      inputRef.current.keyZ = 0;
      return;
    }

    const trackedCodes = new Set([
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
    ]);

    const onKeyDown = (e: KeyboardEvent) => {
      if (!trackedCodes.has(e.code)) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      e.preventDefault();
      pressedKeys.current.add(e.code);
      recomputeKeyboard();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!trackedCodes.has(e.code)) return;
      pressedKeys.current.delete(e.code);
      recomputeKeyboard();
    };

    const onBlur = () => {
      pressedKeys.current.clear();
      recomputeKeyboard();
    };

    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [enabled, recomputeKeyboard]);

  // Device orientation (gyroscope / phone tilt) handler
  const handleOrientation = useCallback((event: DeviceOrientationEvent) => {
    if (event.beta === null || event.gamma === null) return;

    // Capture natural holding angle on first event (or after Re-center)
    if (!gyroBaseline.current) {
      gyroBaseline.current = {
        beta: event.beta,
        gamma: event.gamma,
      };
    }

    const base = gyroBaseline.current;
    let rawX = event.gamma - base.gamma;
    let rawZ = event.beta - base.beta;

    // Adjust for screen rotation
    const angle =
      typeof window.screen?.orientation?.angle === "number"
        ? window.screen.orientation.angle
        : 0;
    if (angle === 90) {
      const tmp = rawX;
      rawX = rawZ;
      rawZ = -tmp;
    } else if (angle === -90 || angle === 270) {
      const tmp = rawX;
      rawX = -rawZ;
      rawZ = tmp;
    }

    const deadzone = 4;
    const maxTilt = 26;

    const norm = (deg: number) => {
      if (Math.abs(deg) < deadzone) return 0;
      const sign = Math.sign(deg);
      return sign * Math.min(1, (Math.abs(deg) - deadzone) / (maxTilt - deadzone));
    };

    const tx = norm(rawX);
    const tz = norm(rawZ);

    inputRef.current.gyroX = tx;
    inputRef.current.gyroZ = tz;

    if (
      !inputRef.current.pointerDown &&
      (Math.abs(tx) > 0.05 || Math.abs(tz) > 0.05)
    ) {
      inputRef.current.pointerTarget = null;
      inputRef.current.mode = "gyro";
    }

    setGyroRuntime((prev) => ({
      ...prev,
      active: true,
      tiltX: tx,
      tiltY: tz,
    }));
  }, []);

  // Auto-attach deviceorientation listener on Android / non-permission mobile browsers
  useEffect(() => {
    if (gyroSupported && !initialPermissionNeeded && isTouchDevice) {
      gyroListening.current = true;
      window.addEventListener("deviceorientation", handleOrientation, true);
    }

    return () => {
      if (gyroListening.current) {
        window.removeEventListener("deviceorientation", handleOrientation, true);
        gyroListening.current = false;
      }
    };
  }, [gyroSupported, initialPermissionNeeded, isTouchDevice, handleOrientation]);

  const enableGyro = useCallback(async () => {
    const ctor = window.DeviceOrientationEvent as
      | DeviceOrientationCtor
      | undefined;
    if (!ctor) return false;

    try {
      if (typeof ctor.requestPermission === "function") {
        const res = await ctor.requestPermission();
        if (res !== "granted") {
          setGyroRuntime((prev) => ({ ...prev, denied: true }));
          return false;
        }
      }

      gyroBaseline.current = null;
      if (!gyroListening.current) {
        gyroListening.current = true;
        window.addEventListener("deviceorientation", handleOrientation, true);
      }
      setGyroRuntime((prev) => ({
        ...prev,
        active: true,
        denied: false,
      }));
      return true;
    } catch {
      setGyroRuntime((prev) => ({ ...prev, denied: true }));
      return false;
    }
  }, [handleOrientation]);

  const calibrateGyro = useCallback(() => {
    gyroBaseline.current = null;
  }, []);

  const setPointerTarget = useCallback(
    (x: number, z: number, down: boolean) => {
      inputRef.current.pointerTarget = { x, z };
      inputRef.current.pointerDown = down;
      inputRef.current.mode = "pointer";
    },
    [],
  );

  const releasePointer = useCallback(() => {
    inputRef.current.pointerDown = false;
  }, []);

  const clearInputs = useCallback(() => {
    pressedKeys.current.clear();
    inputRef.current.keyX = 0;
    inputRef.current.keyZ = 0;
    inputRef.current.gyroX = 0;
    inputRef.current.gyroZ = 0;
    inputRef.current.pointerTarget = null;
    inputRef.current.pointerDown = false;
  }, []);

  return {
    inputRef,
    isTouchDevice,
    gyroState,
    enableGyro,
    calibrateGyro,
    setPointerTarget,
    releasePointer,
    clearInputs,
  };
}
