import { TwitchBadge, TwitchMessage } from "@/features/twitch/twitchClient";
import { useEffect, useRef, useState } from "react";
import { CaptionStyle, DEFAULT_CAPTION_STYLE, captionFontStyle } from "./captionSettings";
import { bitsFeedStore, BitsFeedItem } from "@/features/alerts/bitsFeedStore";
import { parseCheermotes } from "@/features/twitch/cheermotes";

type Props = {
  activeMessage: TwitchMessage | null;
  queuedCount: number;
  isConnected: boolean;
  // Shares the caption font settings (Hachi Maru Pop / bold / cursive / slashed)
  captionStyle?: CaptionStyle;
};

// ── Twitch emote rendering ────────────────────────────────────────────────────
interface EmoteRange {
  id: string;
  start: number;
  end: number;
}

function parseEmotesTag(emotesTag: string): EmoteRange[] {
  if (!emotesTag) return [];
  const ranges: EmoteRange[] = [];
  try {
    const emoteGroups = emotesTag.split("/");
    for (const group of emoteGroups) {
      const [id, positions] = group.split(":");
      if (!id || !positions) continue;
      for (const pos of positions.split(",")) {
        const [start, end] = pos.split("-").map(Number);
        if (!isNaN(start) && !isNaN(end)) {
          ranges.push({ id, start, end });
        }
      }
    }
  } catch {
    // ignore malformed emote tags
  }
  return ranges.sort((a, b) => a.start - b.start);
}

// ── Link masking ──────────────────────────────────────────────────────────────
// Spambots often dodge naive URL regexes by adding a space before the dot
// (e.g. "streamboo .com"), so this matches "word[.]tld" with 0-2 spaces
// around the dot, plus regular http(s)/www links.
const LINK_REGEX =
  /\bhttps?:\/\/\S+|\bwww\.\S+\b|\b[a-zA-Z0-9-]{2,}\s{0,2}\.\s{0,2}(?:com|net|org|io|tv|gg|co|me|xyz|info|biz|live|stream|club|online|app|shop|store|link|us|uk|ca|de|ru|top|pro)\b/gi;

function maskLinks(text: string): string {
  return text.replace(LINK_REGEX, "[LINK]");
}

// Plain text with cheermotes ("Cheer100") turned into the animated bit icon + the amount.
function renderText(text: string, keyPrefix: string): React.ReactNode[] {
  return parseCheermotes(text).map((p, i) =>
    p.type === "text" ? (
      <span key={`${keyPrefix}-${i}`}>{maskLinks(p.text)}</span>
    ) : (
      <span key={`${keyPrefix}-${i}`} className="inline-flex items-center" style={{ verticalAlign: "middle" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.url} alt={p.prefix} style={{ width: 24, height: 24 }} />
        <span style={{ color: p.color, fontWeight: 800, marginRight: 3 }}>{p.bits}</span>
      </span>
    )
  );
}

function renderMessageWithEmotes(
  message: string,
  emotesTag?: string
): React.ReactNode[] {
  const emotes = emotesTag ? parseEmotesTag(emotesTag) : [];

  if (emotes.length === 0) {
    return renderText(message, "t");
  }

  const nodes: React.ReactNode[] = [];
  const chars = Array.from(message);
  let cursor = 0;

  for (const emote of emotes) {
    if (emote.start > cursor) {
      const text = chars.slice(cursor, emote.start).join("");
      if (text) nodes.push(...renderText(text, `t-${cursor}`));
    }
    const altText = chars.slice(emote.start, emote.end + 1).join("");
    nodes.push(
      <img
        key={`e-${emote.id}-${emote.start}`}
        src={`https://static-cdn.jtvnw.net/emoticons/v2/${emote.id}/default/dark/1.0`}
        alt={altText}
        title={altText}
        className="inline-block"
        style={{ width: 18, height: 18, verticalAlign: "middle", margin: "0 1px" }}
      />
    );
    cursor = emote.end + 1;
  }

  if (cursor < chars.length) {
    const text = chars.slice(cursor).join("");
    if (text) nodes.push(...renderText(text, "t-end"));
  }

  return nodes;
}

// ── Badge rendering ────────────────────────────────────────────────────────────
// Badges come from a single source of truth (TwitchMessage.badgeImages, already
// de-duplicated in twitchClient.ts) so a user's broadcaster/mod badge never
// renders twice.
const Badge = ({ badge }: { badge: TwitchBadge }) => (
  <img
    src={badge.url}
    alt={badge.label}
    title={badge.label}
    style={{ width: 14, height: 14, display: "inline-block", verticalAlign: "middle" }}
  />
);

// Accent color for the box's left border, based on the user's highest role
function accentColor(msg: TwitchMessage): string {
  if (msg.isBroadcaster) return "#FF617F"; // secondary
  if (msg.isMod) return "#3FCF6E"; // mod green
  if (msg.badgeImages?.some((b) => b.name === "vip")) return "#E5A6FF"; // vip pink-purple
  return "#9146FF"; // twitch purple default
}

// ── Bits feed ─────────────────────────────────────────────────────────────────
// Cheers show up above the chat box with their cheermotes and stay for 60 seconds.
// Cheers of more than 100 bits get a bigger card.
const BitsCard = ({ item, captionStyle }: { item: BitsFeedItem; captionStyle: CaptionStyle }) => {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  const big = item.large;
  return (
    <div
      className="shadow-lg"
      style={{
        ...captionFontStyle(captionStyle),
        padding: big ? "14px 18px" : "8px 12px",
        borderRadius: big ? 20 : 14,
        background: big ? "linear-gradient(135deg, rgba(60,24,96,.92), rgba(120,50,170,.92))" : "rgba(20,12,30,.78)",
        border: `${big ? 4 : 2}px solid ${big ? "#d9a6ff" : "#9c3ee8"}`,
        boxShadow: big ? "0 0 22px rgba(179,107,255,.7)" : undefined,
        color: "#fff",
        opacity: visible ? 1 : 0,
        transform: visible ? "scale(1)" : "scale(.85)",
        transition: "opacity 250ms ease, transform 350ms cubic-bezier(.34,1.5,.64,1)",
      }}
    >
      <div style={{ fontSize: big ? 20 : 14, fontWeight: 800, lineHeight: 1.2 }}>
        💎 {item.name} cheered <span style={{ color: "#e6c9ff" }}>{item.bits}</span> bits!
      </div>
      {item.message && (
        <div
          className="break-words flex flex-wrap items-center gap-0.5"
          style={{ fontSize: big ? 18 : 14, lineHeight: 1.3, marginTop: 4 }}
        >
          {renderText(item.message, item.id)}
        </div>
      )}
    </div>
  );
};

// ── Component ─────────────────────────────────────────────────────────────────
// Boxed style: shows exactly one message at a time — the one Miko is currently
// replying to. It fades in when a new message starts being processed, and
// disappears the moment Miko finishes speaking (or is cleared early because
// the user got banned). If more messages are waiting, a small counter shows.

export const TwitchOverlay = ({
  activeMessage,
  queuedCount,
  isConnected,
  captionStyle = DEFAULT_CAPTION_STYLE,
}: Props) => {
  const [displayed, setDisplayed] = useState<TwitchMessage | null>(null);
  const [visible, setVisible] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [bitsFeed, setBitsFeed] = useState<BitsFeedItem[]>([]);
  useEffect(() => bitsFeedStore.subscribe(setBitsFeed), []);

  useEffect(() => {
    if (activeMessage) {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      setDisplayed(activeMessage);
      // Next tick so the enter animation actually plays
      requestAnimationFrame(() => setVisible(true));
    } else {
      setVisible(false);
      // Keep rendering the box during the fade-out, then unmount
      hideTimer.current = setTimeout(() => setDisplayed(null), 200);
    }
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [activeMessage]);

  if ((!isConnected && bitsFeed.length === 0) || (!displayed && bitsFeed.length === 0)) return null;

  const m = displayed;

  return (
    <div
      className="absolute left-16 bottom-80 z-20 pointer-events-none select-none flex flex-col gap-8"
      style={{ maxWidth: 360 }}
    >
      {bitsFeed.length > 0 && (
        <div className="flex flex-col gap-6">
          {bitsFeed.map((b) => (
            <BitsCard key={b.id} item={b} captionStyle={captionStyle} />
          ))}
        </div>
      )}
      {m && (
      <div
        className="px-16 py-12 rounded-16 shadow-lg"
        style={{
          ...captionFontStyle(captionStyle),
          background: "rgba(20, 12, 30, 0.78)",
          border: `3px solid ${accentColor(m)}`,
          opacity: visible ? 1 : 0,
          transform: visible ? "translateY(0)" : "translateY(6px)",
          transition: "opacity 200ms ease, transform 200ms ease",
        }}
      >
        {/* Line 1: badges + USERNAME: */}
        <div className="flex flex-wrap gap-x-4 gap-y-2 items-center" style={{ fontSize: 15, lineHeight: 1.25 }}>
          {m.badgeImages?.map((badge) => (
            <Badge key={badge.name} badge={badge} />
          ))}
          <span className="whitespace-nowrap" style={{ color: m.color || "#9146FF" }}>
            {m.username}:
          </span>
        </div>

        {/* Line 2+: the chat message */}
        <div
          className="text-white break-words flex flex-wrap items-center gap-0.5"
          style={{ fontSize: 16, lineHeight: 1.3, marginTop: 4 }}
        >
          {renderMessageWithEmotes(m.message, m.emotesTag)}
        </div>
        {!!m.bits && (
          <div style={{ marginTop: 4, fontSize: 12, fontWeight: 800, color: "#e6c9ff" }}>💎 {m.bits} bits</div>
        )}
      </div>
      )}

      {m && queuedCount > 0 && (
        <div className="px-8 py-2 bg-black/50 rounded-8 text-[10px] text-white/70 inline-block self-start">
          +{queuedCount} more waiting
        </div>
      )}
    </div>
  );
};
