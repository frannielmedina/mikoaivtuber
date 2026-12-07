// Tiny pub/sub so plain modules (Twitch alerts, test buttons) can trigger things that live
// inside the 3D cafe (confetti, bits rain, spins) without knowing anything about three.js.

export type EffectEvent =
  | { type: "confetti"; seconds: number }
  | { type: "bitsRain"; bits: number }
  | { type: "spin"; times: number };

// A listener returns true when it actually showed the effect (e.g. the cafe is the background).
type Listener = (e: EffectEvent) => boolean | void;

class EffectsBus {
  private listeners = new Set<Listener>();
  on(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }
  /** Returns true if at least one listener handled (showed) the effect. */
  emit(e: EffectEvent): boolean {
    let handled = false;
    this.listeners.forEach((l) => {
      if (l(e) === true) handled = true;
    });
    return handled;
  }
}

export const effectsBus = new EffectsBus();
