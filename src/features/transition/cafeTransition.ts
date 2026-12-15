import { useSyncExternalStore } from "react";
import type { Viewer } from "@/features/vrmViewer/viewer";

// ─────────────────────────────────────────────────────────────────────────────
// Café Mochi door transition. One small store drives the full-screen overlay
// (<CafeTransitionOverlay/>) so the !reset sequence can be scripted from anywhere.
// The loading screen uses the same <CafeDoors/> component with its own state.
// ─────────────────────────────────────────────────────────────────────────────

/** How long the doors take to swing open / shut (ms). Keep in sync with cafeDoors.tsx. */
export const DOORS_MS = 1500;

export type CafeTransitionState = {
  /** Doors drawn on screen. */
  visible: boolean;
  /** Doors swung open (true) or shut (false). */
  open: boolean;
  /** Black layer under the doors: 0 = lights on … 1 = pitch dark. */
  shade: number;
  /** How long the shade takes to change (ms). */
  shadeMs: number;
  /** Text on the sign over the doors. */
  message: string | null;
  /** The overlay is blocking input (a sequence is running). */
  busy: boolean;
};

const IDLE: CafeTransitionState = { visible: false, open: true, shade: 0, shadeMs: 1000, message: null, busy: false };

let state: CafeTransitionState = IDLE;
const listeners = new Set<() => void>();

export const cafeTransition = {
  get: () => state,
  set(patch: Partial<CafeTransitionState>) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function useCafeTransition(): CafeTransitionState {
  return useSyncExternalStore(cafeTransition.subscribe, cafeTransition.get, () => IDLE);
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Resolves once a VRM finished loading after `since` (performance.now()), or after the timeout. */
export async function waitForVrmLoad(viewer: Viewer, since: number, timeoutMs = 20000): Promise<void> {
  const t0 = performance.now();
  while (viewer.lastVrmLoadedAt <= since && performance.now() - t0 < timeoutMs) await sleep(100);
}

let running = false;

/**
 * !reset: Miko leaves through the main entrance → the cafe lights go off → it goes dark → the doors
 * close and the sign says "Cleaning up..." → the doors open again and she walks back in from the
 * main entrance. `cleanup` (clear chat history, reload the model…) runs behind the closed doors and
 * the doors stay shut until it has finished.
 */
export async function runResetSequence(viewer: Viewer, cleanup: () => Promise<void> | void): Promise<void> {
  if (running) return;
  running = true;
  const MIN_CLEANING_MS = 2500;
  try {
    cafeTransition.set({ ...IDLE, busy: true });

    // 1. She walks out of the cafe.
    await viewer.cafe.playExit();

    // 2. Lights off …
    cafeTransition.set({ shade: 0.8, shadeMs: 1200 });
    await sleep(1300);
    // 3. … and everything goes dark.
    cafeTransition.set({ shade: 1, shadeMs: 800 });
    await sleep(900);

    // 4. The doors close, then the sign says what is going on.
    cafeTransition.set({ visible: true, open: false });
    await sleep(DOORS_MS + 100);
    cafeTransition.set({ message: "Cleaning up..." });

    // 5. Clean-up (chat history + model reload) happens now; the doors stay shut until it is done.
    await Promise.all([Promise.resolve().then(cleanup).catch((e) => console.warn("[reset] clean-up failed", e)), sleep(MIN_CLEANING_MS)]);

    // 6. Doors open, lights come back, she walks in from the main entrance.
    cafeTransition.set({ message: null });
    await sleep(300);
    cafeTransition.set({ open: true, shade: 0, shadeMs: 1400 });
    void viewer.cafe.playEntrance({ greet: false });
    await sleep(DOORS_MS);
  } finally {
    cafeTransition.set({ ...IDLE });
    running = false;
  }
}

/**
 * Cafe <-> gaming mode switch. The Café Mochi doors close, the scene is swapped behind them and the
 * doors open on the new scene:
 *  - toGaming: the 3D cafe is switched off, the corner "facecam" Miko + the shared screen take over
 *  - back to the cafe: the 3D cafe is loaded again and shown when the doors open
 * `apply` flips the app state (start / stop the screen share). If another sequence is already running
 * the switch just happens without the doors.
 */
export async function runSceneSwitch(viewer: Viewer, apply: () => void, toGaming: boolean): Promise<void> {
  if (cafeTransition.get().busy) {
    apply();
    return;
  }
  const until = async (cond: () => boolean, timeoutMs: number) => {
    const t0 = performance.now();
    while (!cond() && performance.now() - t0 < timeoutMs) await sleep(50);
  };
  try {
    // 1. doors close; once they are shut the scene behind them goes dark
    cafeTransition.set({ ...IDLE, busy: true, visible: true, open: false });
    await sleep(DOORS_MS + 100);
    cafeTransition.set({ shade: 0.9, shadeMs: 400 });
    await sleep(450);

    // 2. swap the scene behind the closed doors
    apply();
    if (toGaming) {
      await until(() => !viewer.cafe.active, 3000); // 3D environment unloaded
      await sleep(1200); // corner box + shared screen settle
    } else {
      await until(() => viewer.cafe.active, 3000); // 3D environment loaded again
      await sleep(900);
    }

    // 3. doors open on the new scene
    cafeTransition.set({ open: true, shade: 0, shadeMs: 900 });
    await sleep(DOORS_MS);
  } finally {
    cafeTransition.set({ ...IDLE });
  }
}
