import { Clip } from "./projectorStore";
import { MediaSrc, resolveMedia } from "./mediaSource";

// Where `!so` gets its clips from: the broadcaster's (or a named channel's) own clips via
// Twitch Helix — using the same Client ID + token already used for alerts — plus any
// clip/video URLs pasted into Settings.

const HELIX = "https://api.twitch.tv/helix";
const cleanToken = (t: string) => t.replace(/^oauth:/i, "").trim();

// Which Client ID a token belongs to (asked once per token, then remembered).
const ownerCache = new Map<string, string>();

export async function helix(path: string, clientId: string, token: string) {
  // Helix rejects a token paired with another app's Client ID, so ask Twitch which one it belongs to.
  const tok = cleanToken(token);
  let owner = ownerCache.get(tok);
  if (!owner) {
    const v = await fetch("https://id.twitch.tv/oauth2/validate", { headers: { Authorization: `OAuth ${tok}` } })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (v?.client_id) {
      owner = v.client_id as string;
      ownerCache.set(tok, owner);
    }
  }
  const res = await fetch(`${HELIX}${path}`, {
    headers: { "Client-Id": owner || clientId, Authorization: `Bearer ${tok}` },
  });
  if (!res.ok) throw new Error(`Helix ${res.status}`);
  return res.json();
}

// Old-style clip thumbnails ".../<id>-preview-480x272.jpg" sit next to the clip's .mp4. A direct
// <video> autoplays reliably (it falls back to muted if the browser insists); the Twitch embed is
// kept as the fallback for clips whose thumbnail doesn't follow that pattern or whose file won't load.
function mp4FromThumbnail(url?: string): string | null {
  const m = (url ?? "").match(/^(.*)-preview-\d+x\d+\.jpg$/i);
  return m ? `${m[1]}.mp4` : null;
}

function toClip(c: any): Clip | null {
  if (!c?.id) return null;
  const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
  const embed: MediaSrc = {
    kind: "iframe",
    src: `https://clips.twitch.tv/embed?clip=${encodeURIComponent(c.id)}&parent=${host}&autoplay=true&muted=false`,
  };
  const mp4 = mp4FromThumbnail(c.thumbnail_url);
  return {
    id: c.id,
    media: mp4 ? { kind: "video", src: mp4 } : embed,
    fallback: mp4 ? embed : undefined,
    title: c.title,
    by: c.broadcaster_name,
    duration: typeof c.duration === "number" ? c.duration : undefined,
  };
}

export async function fetchChannelClips(clientId: string, token: string, broadcasterId: string): Promise<Clip[]> {
  try {
    const data = await helix(`/clips?broadcaster_id=${encodeURIComponent(broadcasterId)}&first=100`, clientId, token);
    return (data?.data ?? []).map(toClip).filter(Boolean) as Clip[];
  } catch (e) {
    console.warn("[Projector] could not fetch clips", e);
    return [];
  }
}

export async function fetchClipsForLogin(clientId: string, token: string, login: string): Promise<Clip[]> {
  try {
    const u = await helix(`/users?login=${encodeURIComponent(login.toLowerCase())}`, clientId, token);
    const id = u?.data?.[0]?.id;
    return id ? fetchChannelClips(clientId, token, id) : [];
  } catch (e) {
    console.warn("[Projector] could not look up channel", e);
    return [];
  }
}

/** Clips pasted in Settings (one URL per line). */
export function parseManualClips(text: string): Clip[] {
  return (text ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((url, i) => {
      const media = resolveMedia(url, true);
      return media ? ({ id: `manual-${i}`, media, title: url } as Clip) : null;
    })
    .filter(Boolean) as Clip[];
}

export function pickRandom<T>(list: T[]): T | null {
  return list.length ? list[Math.floor(Math.random() * list.length)] : null;
}
