"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { Compass, RotateCw, SkipForward, Smartphone } from "lucide-react";
import { useTheme } from "next-themes";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { ClearedScreen } from "./cleared-screen";
import { LawnCanvas } from "./lawn-canvas";
import type { GamePhase, MowStats } from "./types";
import { useMowerControls } from "./use-mower-controls";

export function LawnGame() {
  const { resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const isDark = mounted ? resolvedTheme === "dark" : true;

  const [phase, setPhase] = useState<GamePhase>("playing");
  const [resetCounter, setResetCounter] = useState(0);
  const [stats, setStats] = useState<MowStats>({
    progress: 0,
    elapsedSeconds: 0,
    bladesCut: 0,
  });

  const {
    inputRef,
    isTouchDevice,
    gyroState,
    enableGyro,
    calibrateGyro,
    setPointerTarget,
    releasePointer,
    clearInputs,
  } = useMowerControls(phase === "playing");

  const handleStartCelebrating = useCallback(() => {
    clearInputs();
    setPhase("celebrating");
  }, [clearInputs]);

  const handleCleared = useCallback((finalStats: MowStats) => {
    setStats(finalStats);
    setPhase("cleared");
  }, []);

  const handleMowAgain = useCallback(() => {
    clearInputs();
    setStats({ progress: 0, elapsedSeconds: 0, bladesCut: 0 });
    setPhase("playing");
    setResetCounter((c) => c + 1);
  }, [clearInputs]);

  const handleSkip = useCallback(() => {
    clearInputs();
    setPhase("cleared");
  }, [clearInputs]);

  const percent = Math.min(100, Math.round(stats.progress * 100));

  return (
    <main className="relative isolate flex min-h-svh flex-1 flex-col overflow-hidden bg-background">
      {/* Full-viewport Three.js 3D Lawn */}
      <LawnCanvas
        inputRef={inputRef}
        isDark={isDark}
        phase={phase}
        resetCounter={resetCounter}
        onPointerTarget={setPointerTarget}
        onPointerRelease={releasePointer}
        onProgress={setStats}
        onStartCelebrating={handleStartCelebrating}
        onCleared={handleCleared}
      />

      {/* Gameplay HUD */}
      {phase !== "cleared" && (
        <>
          {/* Top bar */}
          <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-3 p-3 sm:p-5">
            {/* Brand + Mow Progress Card */}
            <div className="pointer-events-auto flex flex-col gap-1.5 rounded-2xl border border-border/70 bg-background/80 px-3.5 py-2.5 shadow-md backdrop-blur-md sm:min-w-60">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-foreground">
                  Ethan · Mow to Reveal
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-primary dark:text-ring">
                  {percent}%
                </span>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Lawn mowed progress"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-lime-500 to-amber-400 transition-[width] duration-150 ease-out"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>

            {/* Right controls */}
            <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-border/70 bg-background/80 p-1 shadow-md backdrop-blur-md">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleSkip}
                className="h-8 gap-1 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground"
                title="Skip straight to agent command"
              >
                <span className="hidden sm:inline">Skip</span>
                <SkipForward className="size-3.5" />
              </Button>
              <ThemeToggle />
            </div>
          </div>

          {/* Celebratory banner while final grass sweeps */}
          {phase === "celebrating" && (
            <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-4">
              <div className="rounded-2xl border border-emerald-400/40 bg-background/88 px-6 py-4 text-center shadow-xl backdrop-blur-md animate-in zoom-in-95 duration-300">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-600 dark:text-emerald-400">
                  100% Cleared
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                  Freshly mowed!
                </p>
              </div>
            </div>
          )}

          {/* Bottom Controls Hint + Mobile Gyro/Tilt Controls */}
          {phase === "playing" && (
            <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-3 sm:p-5">
              {/* Mobile Gyroscope / Tilt action button */}
              {(isTouchDevice || gyroState.permissionNeeded || gyroState.active) &&
                gyroState.supported && (
                  <div className="pointer-events-auto flex items-center gap-2">
                    {!gyroState.active ? (
                      <Button
                        size="sm"
                        onClick={enableGyro}
                        className="gap-1.5 rounded-full shadow-lg"
                      >
                        <Smartphone className="size-3.5" />
                        Enable Tilt / Gyro
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={calibrateGyro}
                        className="gap-1.5 rounded-full border border-border/80 bg-background/85 shadow-md backdrop-blur-md"
                      >
                        <Compass className="size-3.5 text-emerald-500" />
                        Tilt active · Re-center
                        <RotateCw className="size-3 opacity-70" />
                      </Button>
                    )}
                  </div>
                )}

              {gyroState.denied && (
                <p className="rounded-full bg-background/85 px-3 py-1 text-xs text-muted-foreground backdrop-blur-md">
                  Motion permission denied — drag on the lawn to mow.
                </p>
              )}

              {/* Control instructions pill */}
              <div className="rounded-full border border-border/70 bg-background/80 px-4 py-1.5 text-center text-xs text-foreground/85 shadow-md backdrop-blur-md">
                {isTouchDevice ? (
                  gyroState.active ? (
                    <span>Tilt your phone to steer · or drag on the lawn</span>
                  ) : (
                    <span>Drag to mow · or tap Enable Tilt to steer by tilting</span>
                  )
                ) : (
                  <span>
                    Click / drag or use{" "}
                    <kbd className="rounded border border-border bg-muted px-1 py-0.5 font-mono text-[11px]">
                      Arrow keys
                    </kbd>{" "}
                    /{" "}
                    <kbd className="rounded border border-border bg-muted px-1 py-0.5 font-mono text-[11px]">
                      WASD
                    </kbd>{" "}
                    to clear the lawn
                  </span>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* New screen rendered once lawn is cleared */}
      {phase === "cleared" && (
        <ClearedScreen stats={stats} onMowAgain={handleMowAgain} />
      )}
    </main>
  );
}
