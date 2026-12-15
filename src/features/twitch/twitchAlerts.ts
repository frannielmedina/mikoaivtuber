import { alertQueue } from "@/features/alerts/alertQueue";
import { bitsFeedStore, LARGE_BITS_THRESHOLD } from "@/features/alerts/bitsFeedStore";
import { spawnAlertEmoteWall, spawnBitsWall } from "@/features/emoteWall/emoteWallQueue";
import { effectsBus } from "@/features/effects/effectsBus";
import { bitTier, cheermoteUrl, stripCheermotes } from "@/features/twitch/cheermotes";

const ALERT_DURATION_MS = 8000;
const LARGE_ALERT_DURATION_MS = 12000;

type SendPrompt = (text: string) => void;

// The Settings "Test" buttons live far from the chat pipeline, so index.tsx registers the sender here.
let registeredSender: SendPrompt = () => {};
export function registerAlertPromptSender(fn: SendPrompt) {
  registeredSender = fn;
}
export const getAlertPromptSender = () => registeredSender;

// One failing side effect (emote wall, confetti/spin, the AI prompt) must never stop the alert card itself,
// and must never stop the other effects either.
const safely = (label: string, fn: () => void) => {
  try {
    fn();
  } catch (e) {
    console.error(`[alerts] ${label} failed`, e);
  }
};

const tierLabel = (tier: string) =>
  tier === "prime" || tier === "Prime" ? "Prime" : tier === "2000" ? "Tier 2" : tier === "3000" ? "Tier 3" : "Tier 1";

// Every kind of subscription: 60 s of confetti on Cafe Mochi (it settles on the floor and sinks
// away when the animation ends) and five spins.
export function celebrateSub() {
  effectsBus.emit({ type: "confetti", seconds: 60 });
  effectsBus.emit({ type: "spin", times: 5 });
}

export function fireFollowAlert(displayName: string, sendPrompt: SendPrompt = registeredSender) {
  alertQueue.push({
    kind: "follow",
    title: "New Follower!",
    name: displayName,
    action: "just followed!",
    durationMs: ALERT_DURATION_MS,
  });
  spawnAlertEmoteWall();
  sendPrompt(`[Twitch Follow] ${displayName} just followed the channel! React briefly and thank them by name.`);
}

// The alert card + emote wall only. The spoken welcome / shoutout sequence is orchestrated in
// index.tsx (see raidSequence) so it can wait for Miko to finish talking before the clip.
export function fireRaidAlert(fromDisplayName: string, viewers: number, sendPrompt?: SendPrompt) {
  alertQueue.push({
    kind: "raid",
    title: "Raid!",
    name: fromDisplayName,
    action: `is raiding with ${viewers} ${viewers === 1 ? "viewer" : "viewers"}!`,
    size: "large",
    durationMs: LARGE_ALERT_DURATION_MS,
  });
  spawnAlertEmoteWall(22);
  sendPrompt?.(
    `[Twitch Raid] ${fromDisplayName} just raided the channel with ${viewers} viewers! Give them an enthusiastic welcome by name.`
  );
}

export function fireSubAlert(displayName: string, tier: string, sendPrompt: SendPrompt = registeredSender) {
  alertQueue.push({
    kind: "sub",
    title: "New Subscriber!",
    name: displayName,
    action: "just subscribed!",
    message: `${tierLabel(tier)} subscription`,
    durationMs: ALERT_DURATION_MS,
  });
  spawnAlertEmoteWall();
  celebrateSub();
  sendPrompt(
    `[Twitch Sub] ${displayName} just subscribed to the channel! You are celebrating with confetti and spinning around. Thank them briefly by name.`
  );
}

export function fireGiftSubAlert(
  gifterName: string,
  total: number,
  tier: string,
  sendPrompt: SendPrompt = registeredSender
) {
  const n = Math.max(1, total);
  alertQueue.push({
    kind: "gift_sub",
    title: "Gift Subs!",
    name: gifterName,
    action: `gifted ${n} ${n === 1 ? "sub" : "subs"}!`,
    message: `${tierLabel(tier)} gift${n === 1 ? "" : "s"}`,
    size: n >= 5 ? "large" : "normal",
    durationMs: n >= 5 ? LARGE_ALERT_DURATION_MS : ALERT_DURATION_MS,
  });
  spawnAlertEmoteWall();
  celebrateSub();
  sendPrompt(
    `[Twitch Gift Sub] ${gifterName} just gifted ${n} ${n === 1 ? "sub" : "subs"} to the community! You are celebrating with confetti and spinning around. Thank them warmly by name.`
  );
}

export function fireResubAlert(
  displayName: string,
  cumulativeMonths: number,
  sendPrompt: SendPrompt = registeredSender,
  message?: string
) {
  const text = message?.trim();
  alertQueue.push({
    kind: "resub",
    title: "Resubscribed!",
    name: displayName,
    action: `resubscribed for ${cumulativeMonths} months!`,
    message: text ? text.slice(0, 200) : undefined,
    durationMs: ALERT_DURATION_MS,
  });
  safely("emote wall", () => spawnAlertEmoteWall());
  safely("celebration", () => celebrateSub());
  safely("prompt", () =>
    sendPrompt(
      `[Twitch Resub] ${displayName} just resubscribed for a total of ${cumulativeMonths} months! You are celebrating with confetti and spinning around. Thank them briefly by name.`
    )
  );
}

// Fires instead of fireResubAlert when the subscriber chose to share their
// consecutive-months streak.
export function fireStreakAlert(
  displayName: string,
  streakMonths: number,
  sendPrompt: SendPrompt = registeredSender,
  message?: string
) {
  const months = Math.max(1, Math.round(Number(streakMonths) || 1));
  const text = message?.trim();
  // Alert card first: it is the one thing that must always show.
  alertQueue.push({
    kind: "streak",
    title: "Sub Streak!",
    name: displayName,
    action: `is on a ${months}-month streak!`,
    message: text ? text.slice(0, 200) : undefined,
    durationMs: ALERT_DURATION_MS,
  });
  safely("emote wall", () => spawnAlertEmoteWall());
  safely("celebration", () => celebrateSub());
  safely("prompt", () =>
    sendPrompt(
      `[Twitch Streak] ${displayName} just shared a ${months}-month sub streak! You are celebrating with confetti and spinning around. Congratulate them by name.`
    )
  );
}

export function fireBitsAlert(
  displayName: string,
  bits: number,
  message: string,
  sendPrompt: SendPrompt = registeredSender
) {
  const large = bits > LARGE_BITS_THRESHOLD;
  const plain = stripCheermotes(message);
  alertQueue.push({
    kind: "bits",
    title: `${bits} Bits!`,
    name: displayName,
    action: `cheered ${bits} ${bits === 1 ? "bit" : "bits"}!`,
    message: plain || undefined,
    imageUrl: cheermoteUrl("cheer", bits, "4"),
    size: large ? "large" : "normal",
    durationMs: large ? LARGE_ALERT_DURATION_MS : ALERT_DURATION_MS,
    data: { bits, tier: bitTier(bits) },
  });
  // Bits rain over Cafe Mochi (falls back to the DOM emote wall when the cafe isn't the background).
  if (!effectsBus.emit({ type: "bitsRain", bits })) spawnBitsWall(bits);
  // Chat overlay: bits + cheermotes for 60 seconds.
  bitsFeedStore.push(displayName, bits, message);
  const withMessage = plain ? ` They said: "${plain}"` : "";
  sendPrompt(`[Twitch Bits] ${displayName} just cheered ${bits} bits!${withMessage} Thank them briefly by name.`);
}
