// Chat commands that control the stream (mods + channel owner):
//   !screenshare <vdo.ninja code> [mute]   share a VDO.Ninja screen (gaming mode)
//   !screenshare stop                      stop sharing (alias: !stopscreenshare)
//   !video <link> [audio]                  play a video on the cafe projector
//   !videostop                             stop it and close the projector

export type StreamCommand =
  | { type: "screenshare"; url: string; audio: boolean }
  | { type: "screenshareStop" }
  | { type: "video"; url: string; audio: boolean }
  | { type: "videoStop" }
  /** A stream command with a missing / bad argument: swallow it and do nothing. */
  | { type: "invalid" };

/** "CODE" or a vdo.ninja link -> viewer URL. Returns "" if it is neither. */
export function toVdoViewerUrl(input: string): string {
  const raw = (input ?? "").trim();
  if (!raw) return "";
  // bare room code, optionally followed by &params (e.g. CODE&password=abc)
  if (/^[\w-]{1,64}(&[\w\-.=%]*)*$/.test(raw)) return `https://vdo.ninja/?view=${raw}`;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (url.hostname !== "vdo.ninja" && !url.hostname.endsWith(".vdo.ninja")) return "";
    // people often paste the push link: turn it into the viewer link
    const push = url.searchParams.get("push");
    if (push && !url.searchParams.has("view")) {
      url.searchParams.delete("push");
      url.searchParams.set("view", push);
    }
    if (!url.searchParams.get("view")) return "";
    url.protocol = "https:";
    return url.toString();
  } catch {
    return "";
  }
}

function toVideoUrl(input: string): string {
  const raw = (input ?? "").trim();
  if (!raw) return "";
  try {
    // accept "youtu.be/xyz" as well as full links
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.hostname.includes(".") ? url.toString() : "";
  } catch {
    return "";
  }
}

/** Returns null when the message is not a stream command. */
export function parseStreamCommand(text: string): StreamCommand | null {
  // some chat extensions append invisible characters to repeated messages
  const clean = (text ?? "").replace(/[\u034F\u200B-\u200D\uFEFF]|\uDB40[\uDC00-\uDC7F]/g, "").trim();
  const [head = "", ...args] = clean.split(/\s+/);
  const has = (re: RegExp) => args.slice(1).some((a) => re.test(a));

  switch (head.toLowerCase()) {
    case "!screenshare": {
      if (/^(stop|off)$/i.test(args[0] ?? "")) return { type: "screenshareStop" };
      const url = toVdoViewerUrl(args[0] ?? "");
      return url ? { type: "screenshare", url, audio: !has(/^(mute|noaudio)$/i) } : { type: "invalid" };
    }
    case "!stopscreenshare":
      return { type: "screenshareStop" };
    case "!video": {
      if (/^(stop|off)$/i.test(args[0] ?? "")) return { type: "videoStop" };
      const url = toVideoUrl(args[0] ?? "");
      return url ? { type: "video", url, audio: has(/^(audio|sound)$/i) } : { type: "invalid" };
    }
    case "!videostop":
      return { type: "videoStop" };
    default:
      return null;
  }
}
