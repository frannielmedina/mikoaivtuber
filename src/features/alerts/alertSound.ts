import { buildUrl } from "@/utils/buildUrl";

// ── Alert sounds ────────────────────────────────────────────────────────────
// Every alert kind plays a sound when it appears. Out of the box the sounds are synthesised
// with the Web Audio API (no asset files needed). To use your own, drop a file at
//   public/sounds/alerts/<kind>.mp3        e.g. follow.mp3, sub.mp3, bits.mp3, raid.mp3
// (kinds: follow, sub, gift_sub, resub, streak, bits, bits_large, raid, test) and it is used instead.

const STORE_KEY = "mikoAlertAudio";

export type AlertAudioSettings = { enabled: boolean; volume: number };
const DEFAULTS: AlertAudioSettings = { enabled: true, volume: 0.6 };

export function getAlertAudioSettings(): AlertAudioSettings {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return DEFAULTS;
    const p = JSON.parse(raw);
    return {
      enabled: p.enabled !== false,
      volume: Math.min(1, Math.max(0, Number(p.volume ?? DEFAULTS.volume))),
    };
  } catch {
    return DEFAULTS;
  }
}

export function setAlertAudioSettings(s: AlertAudioSettings) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

type Wave = OscillatorType;
function tone(c: AudioContext, out: AudioNode, freq: number, start: number, dur: number, type: Wave, vol: number, slideTo?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g);
  g.connect(out);
  o.start(start);
  o.stop(start + dur + 0.05);
}

// note frequencies
const N = { G3: 196, C4: 261.6, D4: 293.7, E4: 329.6, G4: 392, A4: 440, C5: 523.3, D5: 587.3, E5: 659.3, G5: 784, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568 };

function synth(kind: string, large: boolean, volume: number) {
  const c = audio();
  if (!c) return;
  const master = c.createGain();
  master.gain.value = volume * 0.5;
  master.connect(c.destination);
  const t = c.currentTime + 0.02;

  switch (kind) {
    case "follow":
      tone(c, master, N.C6, t, 0.25, "triangle", 0.8);
      tone(c, master, N.E6, t + 0.12, 0.4, "triangle", 0.8);
      tone(c, master, N.G6, t + 0.24, 0.5, "sine", 0.5);
      break;
    case "sub":
    case "resub":
    case "streak":
    case "gift_sub": {
      const arp = kind === "resub" ? [N.G4, N.C5, N.E5, N.G5, N.C6] : [N.C5, N.E5, N.G5, N.C6, N.E6];
      arp.forEach((f, i) => tone(c, master, f, t + i * 0.09, 0.45, "triangle", 0.7));
      tone(c, master, N.C6, t + 0.5, 0.9, "sine", 0.5);
      tone(c, master, N.G5, t + 0.5, 0.9, "sine", 0.4);
      if (kind === "gift_sub") for (let i = 0; i < 6; i++) tone(c, master, 1800 + i * 260, t + 0.55 + i * 0.06, 0.18, "sine", 0.25);
      break;
    }
    case "bits": {
      // coin pings; more of them for a big cheer
      const pings = large ? 9 : 4;
      for (let i = 0; i < pings; i++) {
        const f = 1400 + Math.random() * 900;
        tone(c, master, f, t + i * 0.07, 0.16, "square", 0.22, f * 1.5);
        tone(c, master, f * 1.5, t + i * 0.07 + 0.04, 0.2, "sine", 0.35);
      }
      if (large) {
        [N.C5, N.E5, N.G5, N.C6].forEach((f) => tone(c, master, f, t + 0.55, 1.1, "triangle", 0.35));
      }
      break;
    }
    case "raid":
      // two brassy horn swells
      for (const o of [0, 0.7]) {
        tone(c, master, N.G3, t + o, 0.6, "sawtooth", 0.32, N.G3 * 1.02);
        tone(c, master, N.D4, t + o, 0.6, "sawtooth", 0.28);
        tone(c, master, N.G4, t + o + 0.05, 0.55, "square", 0.16);
      }
      tone(c, master, N.C5, t + 1.4, 0.9, "triangle", 0.5);
      break;
    case "poll":
    case "prediction":
      tone(c, master, N.E5, t, 0.15, "sine", 0.6);
      tone(c, master, N.A5, t + 0.12, 0.25, "sine", 0.6);
      break;
    default:
      tone(c, master, N.A5, t, 0.5, "sine", 0.7);
      tone(c, master, N.E6, t + 0.1, 0.5, "sine", 0.4);
  }
}

// Which custom files exist (probed once per kind, so we don't 404-spam).
const fileCache = new Map<string, Promise<string | null>>();
function customFile(name: string): Promise<string | null> {
  let p = fileCache.get(name);
  if (!p) {
    const url = buildUrl(`/sounds/alerts/${name}.mp3`);
    p = fetch(url, { method: "HEAD" })
      .then((r) => (r.ok && /audio|octet/i.test(r.headers.get("content-type") || "") ? url : null))
      .catch(() => null);
    fileCache.set(name, p);
  }
  return p;
}

export async function playAlertSound(kind: string, large = false) {
  const s = getAlertAudioSettings();
  if (!s.enabled || s.volume <= 0 || kind === "ad_countdown") return;
  const name = kind === "bits" && large ? "bits_large" : kind;
  const file = (await customFile(name)) ?? (name !== kind ? await customFile(kind) : null);
  if (file) {
    const a = new Audio(file);
    a.volume = s.volume;
    a.play().catch(() => synth(kind, large, s.volume));
    return;
  }
  synth(kind, large, s.volume);
}
