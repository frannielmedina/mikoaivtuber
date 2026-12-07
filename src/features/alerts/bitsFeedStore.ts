// Cheers shown in the chat overlay. Each entry disappears 60 seconds after it arrived.
export type BitsFeedItem = {
  id: string;
  name: string;
  bits: number;
  message: string;
  large: boolean; // more than 100 bits
  at: number;
};

export const BITS_FEED_TTL_MS = 60_000;
export const LARGE_BITS_THRESHOLD = 100; // "more than 100 bits" = large alert

type Listener = (items: BitsFeedItem[]) => void;

class BitsFeedStore {
  private items: BitsFeedItem[] = [];
  private listeners = new Set<Listener>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();

  push(name: string, bits: number, message: string) {
    const id = `bits-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const item: BitsFeedItem = { id, name, bits, message, large: bits > LARGE_BITS_THRESHOLD, at: Date.now() };
    this.items = [...this.items, item].slice(-6);
    this.timers.set(id, setTimeout(() => this.remove(id), BITS_FEED_TTL_MS));
    this.emit();
  }

  remove(id: string) {
    const t = this.timers.get(id);
    if (t) clearTimeout(t);
    this.timers.delete(id);
    const before = this.items.length;
    this.items = this.items.filter((i) => i.id !== id);
    if (before !== this.items.length) this.emit();
  }

  clear() {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    this.items = [];
    this.emit();
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    l(this.items);
    return () => void this.listeners.delete(l);
  }

  private emit() {
    this.listeners.forEach((l) => l(this.items));
  }
}

export const bitsFeedStore = new BitsFeedStore();
