import { effectsBus } from "@/features/effects/effectsBus";
import { spawnBitsWall } from "@/features/emoteWall/emoteWallQueue";
import { topCaptionStore } from "@/features/alerts/topCaptionStore";
import { bitsFeedStore } from "@/features/alerts/bitsFeedStore";
import { fireBitsAlert, fireGiftSubAlert, celebrateSub } from "@/features/twitch/twitchAlerts";

// Test buttons for Settings. Things that need app state (the full raid sequence, a !so clip)
// are registered by index.tsx; the rest work on their own.
type Runners = { raid?: () => void; clip?: () => void };
let runners: Runners = {};
export function registerTestRunners(r: Runners) {
  runners = { ...runners, ...r };
}

export const alertTests = {
  bitsSmall: () => fireBitsAlert("TestCheerer", 50, "Cheer50 just a little cheer!"),
  bitsLarge: () => fireBitsAlert("TestCheerer", 500, "Cheer500 Great stream, Miko!"),
  bitsHuge: () => fireBitsAlert("TestWhale", 5000, "Cheer5000 take all my bits!"),
  giftSub: () => fireGiftSubAlert("TestGifter", 5, "1000"),
  confetti: () => celebrateSub(), // 60 s confetti + 5 spins, exactly like a real sub
  bitsRain: () => {
    if (!effectsBus.emit({ type: "bitsRain", bits: 1000 })) spawnBitsWall(1000);
  },
  spin: () => effectsBus.emit({ type: "spin", times: 5 }),
  welcomeCaption: () => topCaptionStore.show("raid-welcome", "WELCOME RAIDERS~!", 30000),
  shoutoutCaption: () => topCaptionStore.show("raid-shoutout", "CHECK OUT TESTCHANNEL~!", 8000),
  clearBitsFeed: () => bitsFeedStore.clear(),
  raid: () => runners.raid?.(),
  clip: () => runners.clip?.(),
};
