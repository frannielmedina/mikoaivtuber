// Cheermotes: "Cheer100", "Kappa500", ... inside a chat message / cheer message.
// Images come from Twitch's public cheermote CDN.

const PREFIXES = [
  "cheer", "biblethump", "cheerwhal", "corgo", "uni", "showlove", "party", "seemsgood", "pride",
  "kappa", "frankerz", "heyguys", "dansgame", "elegiggle", "trihard", "kreygasm", "4head",
  "swiftrage", "notlikethis", "failfish", "vohiyo", "pjsalt", "mrdestructoid", "bday", "ripcheer",
  "shamrock", "streamlabs", "muxy", "holidaycheer", "goodlife", "anon",
];

const CHEER_RE = new RegExp(`\\b(${PREFIXES.join("|")})(\\d{1,6})\\b`, "gi");

export const BIT_TIERS = [1, 100, 1000, 5000, 10000] as const;
export const BIT_TIER_COLORS: Record<number, string> = {
  1: "#979797",
  100: "#9c3ee8",
  1000: "#1db2a5",
  5000: "#0099fe",
  10000: "#f43021",
};

export function bitTier(bits: number): number {
  let t = 1;
  for (const tier of BIT_TIERS) if (bits >= tier) t = tier;
  return t;
}

export function cheermoteUrl(prefix: string, bits: number, scale: "1" | "2" | "3" | "4" = "2"): string {
  return `https://d3aqoihi2n8ty8.cloudfront.net/actions/${prefix.toLowerCase()}/dark/animated/${bitTier(bits)}/${scale}.gif`;
}

export type CheerPart =
  | { type: "text"; text: string }
  | { type: "cheer"; prefix: string; bits: number; url: string; color: string };

export function parseCheermotes(message: string): CheerPart[] {
  const parts: CheerPart[] = [];
  let last = 0;
  for (const m of message.matchAll(CHEER_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) parts.push({ type: "text", text: message.slice(last, idx) });
    const bits = Number(m[2]);
    parts.push({ type: "cheer", prefix: m[1], bits, url: cheermoteUrl(m[1], bits), color: BIT_TIER_COLORS[bitTier(bits)] });
    last = idx + m[0].length;
  }
  if (last < message.length) parts.push({ type: "text", text: message.slice(last) });
  return parts;
}

/** The message with cheermote tokens removed (used as the plain text under an alert). */
export function stripCheermotes(message: string): string {
  return message.replace(CHEER_RE, "").replace(/\s{2,}/g, " ").trim();
}
