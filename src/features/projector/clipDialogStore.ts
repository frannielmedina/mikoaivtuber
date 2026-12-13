import type { Clip } from "./projectorStore";

/** Longest the clip window stays up, whatever the clip says. */
export const CLIP_DIALOG_MAX_SECONDS = 60;

export type ClipDialog = { clip: Clip; label: string } | null;

// The pop-up clip used when there is no cafe projector (screen sharing, other backgrounds).
class ClipDialogStore {
  state: ClipDialog = null;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  open(clip: Clip, label: string): boolean {
    if (this.state) return false;
    this.state = { clip, label };
    // direct videos close themselves when they end; embeds can't tell us, so use their length
    const secs = clip.media.kind === "iframe" && clip.duration ? clip.duration + 2.5 : CLIP_DIALOG_MAX_SECONDS;
    this.timer = setTimeout(() => this.close(), Math.min(secs, CLIP_DIALOG_MAX_SECONDS) * 1000);
    this.emit();
    return true;
  }

  close() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.state) return;
    this.state = null;
    this.emit();
  }

  private emit() {
    this.listeners.forEach((l) => l());
  }
}

export const clipDialogStore = new ClipDialogStore();
