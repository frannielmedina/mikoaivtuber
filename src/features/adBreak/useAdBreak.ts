import { useCallback, useEffect, useRef } from "react";
import { alertQueue } from "@/features/alerts/alertQueue";
import { helix } from "@/features/projector/clipProvider";
import { AdBreakConfig } from "./adBreakConfig";

// ── Ad break card ─────────────────────────────────────────────────────────────
// Follows the ad schedule set in the Twitch dashboard (Creator Dashboard → Settings → Stream →
// Ads / Ads Manager):
//   • GET /helix/channels/ads (scope channel:read:ads) is polled while connected. It returns the
//     real `next_ad_at` and the `duration` of the upcoming break, so the corner card counts down
//     to the exact time and then shows "ads running" for exactly as long as the break lasts.
//     Snoozing an ad moves the countdown automatically.
//   • EventSub channel.ad_break.begin (same scope) fires the moment a break actually starts,
//     including breaks you run by hand, and carries the real length.
//   • Without the scope (or with "Follow Twitch ad schedule" off) the manual !ad command and the
//     Test button still work using the values in Settings.

const POLL_MS = 15_000;

function formatMMSS(totalSeconds: number): string {
  const t = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

type Phase = "idle" | "upcoming" | "running";

type Run = {
  phase: Phase;
  id: string | null;
  startAt: number; // ms: when the break starts
  endAt: number; // ms: when the break ends
  leadMs: number; // length of the countdown window (for the progress bar)
  breakMs: number;
  manual: boolean; // started by !ad / the Test button (ignore schedule polls)
};

type Auth = { clientId: string; token: string; broadcasterId: string } | null;

type Params = {
  config: AdBreakConfig;
  // Whether Twitch is actually connected right now — the "subscribe" and "we're back" lines only
  // make sense to say if Twitch is configured and live. The visual card still runs either way
  // so the Test button works without a live connection.
  isTwitchActive: () => boolean;
  getAuth: () => Auth;
  sendPrompt: (text: string) => Promise<void>;
};

export function useAdBreak({ config, isTwitchActive, getAuth, sendPrompt }: Params) {
  const run = useRef<Run>({ phase: "idle", id: null, startAt: 0, endAt: 0, leadMs: 0, breakMs: 0, manual: false });
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const warnedFor = useRef(0); // next_ad_at (ms) we've already warned about
  const scopeWarned = useRef(false);

  // keep the latest values reachable from timers
  const cfg = useRef(config);
  cfg.current = config;
  const active = useRef(isTwitchActive);
  active.current = isTwitchActive;
  const send = useRef(sendPrompt);
  send.current = sendPrompt;
  const auth = useRef(getAuth);
  auth.current = getAuth;

  const stopTick = () => {
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
  };

  const clearCard = () => {
    if (run.current.id) alertQueue.remove(run.current.id);
    run.current.id = null;
  };

  const render = () => {
    const r = run.current;
    const now = Date.now();
    if (r.phase === "upcoming") {
      const left = (r.startAt - now) / 1000;
      if (left <= 0) {
        // the break starts now
        enterRunning(r.startAt, r.startAt + r.breakMs);
        return;
      }
      const data = { phase: "upcoming", remainingSec: left, progress: 1 - left / Math.max(1, r.leadMs / 1000) };
      if (!r.id) r.id = alertQueue.push({ kind: "ad_countdown", title: "AD BREAK IN", subtitle: formatMMSS(left), data });
      else alertQueue.update(r.id, { title: "AD BREAK IN", subtitle: formatMMSS(left), data });
    } else if (r.phase === "running") {
      const left = (r.endAt - now) / 1000;
      if (left <= 0) {
        finish();
        return;
      }
      const data = { phase: "running", remainingSec: left, progress: 1 - left / Math.max(1, r.breakMs / 1000) };
      const message = "Miko will be right back ♡";
      if (!r.id) r.id = alertQueue.push({ kind: "ad_countdown", title: "ADS RUNNING · BACK IN", subtitle: formatMMSS(left), message, data });
      else alertQueue.update(r.id, { title: "ADS RUNNING · BACK IN", subtitle: formatMMSS(left), message, data });
    }
  };

  const startTick = () => {
    stopTick();
    render();
    tickRef.current = setInterval(render, 1000);
  };

  function enterRunning(startAt: number, endAt: number) {
    const r = run.current;
    if (r.phase !== "running") {
      // restyle the same card in place (no re-animation) when it already exists
      r.phase = "running";
    }
    r.startAt = startAt;
    r.endAt = endAt;
    r.breakMs = Math.max(1000, endAt - startAt);
    startTick();
  }

  function finish() {
    const wasRunning = run.current.phase === "running";
    stopTick();
    clearCard();
    run.current = { phase: "idle", id: null, startAt: 0, endAt: 0, leadMs: 0, breakMs: 0, manual: false };
    if (wasRunning && active.current()) {
      send
        .current("[Ad Break] The ad break just ended and we're back live. Welcome viewers back in your own words.")
        .catch((e) => console.error("[AdBreak] welcome-back line failed", e));
    }
  }

  function beginCountdown(startAt: number, breakSeconds: number, leadSeconds: number, manual: boolean) {
    const r = run.current;
    const fresh = r.phase === "idle";
    r.phase = "upcoming";
    r.startAt = startAt;
    r.breakMs = Math.max(1, breakSeconds) * 1000;
    r.endAt = startAt + r.breakMs;
    r.leadMs = Math.max(1, leadSeconds) * 1000;
    r.manual = manual;
    if (fresh && active.current()) {
      send
        .current(
          `[Ad Break] We're going to a short ad break in about ${Math.round(leadSeconds)} seconds. Give viewers a quick, friendly reminder to subscribe to the channel before we go.`
        )
        .catch((e) => console.error("[AdBreak] subscribe line failed", e));
    }
    startTick();
  }

  /** Manual trigger: the `!ad` command and the Test button. */
  const startAdCountdown = useCallback((opts?: { leadSeconds?: number; breakSeconds?: number }) => {
    const c = cfg.current;
    if (!c.enabled || run.current.phase !== "idle") return;
    const lead = opts?.leadSeconds ?? c.durationSeconds;
    const brk = opts?.breakSeconds ?? c.fallbackBreakSeconds;
    beginCountdown(Date.now() + lead * 1000, brk, lead, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** EventSub channel.ad_break.begin: a real ad break has just started. */
  const handleAdBreakBegin = useCallback((durationSeconds: number, startedAtMs?: number) => {
    if (!cfg.current.enabled) return;
    const start = startedAtMs && Math.abs(startedAtMs - Date.now()) < 120_000 ? startedAtMs : Date.now();
    run.current.manual = false;
    if (run.current.phase === "idle") {
      run.current.phase = "running";
      if (active.current()) {
        send
          .current(
            `[Ad Break] An ad break of about ${Math.round(durationSeconds)} seconds is starting right now. Tell viewers you'll be right back and remind them to subscribe.`
          )
          .catch(() => {});
      }
    }
    enterRunning(start, start + durationSeconds * 1000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll the dashboard schedule while connected.
  useEffect(() => {
    if (!config.enabled || !config.useTwitchSchedule) return;
    let cancelled = false;

    const poll = async () => {
      const a = auth.current();
      if (!a || !active.current()) return;
      try {
        const res = await helix(`/channels/ads?broadcaster_id=${encodeURIComponent(a.broadcasterId)}`, a.clientId, a.token);
        if (cancelled) return;
        const d = res?.data?.[0];
        const nextAt = d?.next_ad_at ? Number(d.next_ad_at) * 1000 : 0;
        const duration = Number(d?.duration) || cfg.current.fallbackBreakSeconds;
        const r = run.current;
        if (r.manual || r.phase === "running") return;

        const leadMs = cfg.current.durationSeconds * 1000;
        const until = nextAt - Date.now();
        if (nextAt > 0 && until > 0 && until <= leadMs) {
          if (r.phase === "upcoming") {
            // schedule moved (snoozed)? follow it
            if (Math.abs(r.startAt - nextAt) > 2000) {
              r.startAt = nextAt;
              r.endAt = nextAt + duration * 1000;
              r.breakMs = duration * 1000;
              render();
            }
          } else if (warnedFor.current !== nextAt) {
            warnedFor.current = nextAt;
            beginCountdown(nextAt, duration, Math.min(leadMs, until + 1000) / 1000, false);
          }
        } else if (r.phase === "upcoming" && !r.manual) {
          // the ad was snoozed past the warning window (or cancelled): hide the card
          stopTick();
          clearCard();
          run.current = { ...run.current, phase: "idle", manual: false };
        }
      } catch (e: any) {
        if (!scopeWarned.current) {
          scopeWarned.current = true;
          console.warn(
            "[AdBreak] couldn't read the Twitch ad schedule (" + (e?.message ?? e) + "). Log out and log in to Twitch again in Settings to grant the 'channel:read:ads' permission."
          );
        }
      }
    };

    poll();
    const id = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.enabled, config.useTwitchSchedule, config.durationSeconds]);

  // tidy up on unmount
  useEffect(
    () => () => {
      stopTick();
      clearCard();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  return { startAdCountdown, handleAdBreakBegin };
}
