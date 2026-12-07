// Big banner captions at the top of the stage ("WELCOME RAIDERS~!", "CHECK OUT NAME~!").
// ttlMs = 0 means "stays until hide(id) is called" (e.g. when a clip ends).
export type TopCaption = { id: string; text: string };
type Listener = (c: TopCaption[]) => void;

class TopCaptionStore {
  private items: TopCaption[] = [];
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private listeners = new Set<Listener>();

  show(id: string, text: string, ttlMs = 0) {
    this.clearTimer(id);
    this.items = [...this.items.filter((i) => i.id !== id), { id, text }];
    if (ttlMs > 0) this.timers.set(id, setTimeout(() => this.hide(id), ttlMs));
    this.emit();
  }

  hide(id: string) {
    this.clearTimer(id);
    const before = this.items.length;
    this.items = this.items.filter((i) => i.id !== id);
    if (before !== this.items.length) this.emit();
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    l(this.items);
    return () => void this.listeners.delete(l);
  }

  private clearTimer(id: string) {
    const t = this.timers.get(id);
    if (t) clearTimeout(t);
    this.timers.delete(id);
  }
  private emit() {
    this.listeners.forEach((l) => l(this.items));
  }
}

export const topCaptionStore = new TopCaptionStore();
