import React, { useEffect, useRef, useState } from "react";
import { alertQueue, AlertItem } from "@/features/alerts/alertQueue";
import { playAlertSound } from "@/features/alerts/alertSound";
import { pollPredictionStore, ActivePollPrediction } from "@/features/pollPrediction/pollPredictionStore";

// ── Per-kind accent colour + icon ────────────────────────────────────────────
// Add a line here whenever a new AlertKind is introduced.
const KIND_STYLES: Record<string, { color: string; icon: string }> = {
  test: { color: "#b48cff", icon: "🔔" },
  ad_countdown: { color: "#9146FF", icon: "📺" },
  follow: { color: "#ff7ab8", icon: "💜" },
  raid: { color: "#ff8a3d", icon: "⚔️" },
  sub: { color: "#37e6c6", icon: "⭐" },
  gift_sub: { color: "#ff6fd8", icon: "🎁" },
  resub: { color: "#37e6c6", icon: "🔁" },
  bits: { color: "#b36bff", icon: "💎" },
  streak: { color: "#ffa34d", icon: "🔥" },
  poll: { color: "#b48cff", icon: "📊" },
  prediction: { color: "#b48cff", icon: "🔮" },
};

// Kinds that are rendered by their own component rather than as a centred event alert.
const isEventAlert = (a: AlertItem) => a.kind !== "ad_countdown";

const CSS = `
@keyframes slPop{0%{transform:scale(.2) translateY(-40px);opacity:0}50%{transform:scale(1.14) translateY(4px);opacity:1}72%{transform:scale(.95)}100%{transform:scale(1) translateY(0);opacity:1}}
@keyframes slOut{0%{transform:scale(1);opacity:1}100%{transform:scale(1.08) translateY(-26px);opacity:0}}
@keyframes slBounce{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-14px) rotate(4deg)}}
@keyframes slGlow{0%,100%{filter:drop-shadow(0 0 12px var(--a))}50%{filter:drop-shadow(0 0 32px var(--a))}}
@keyframes slRing{0%{transform:scale(.5);opacity:.85}100%{transform:scale(2.3);opacity:0}}
@keyframes slShine{0%{background-position:-200% 0}100%{background-position:200% 0}}
@keyframes adIn{0%{transform:translateX(120%);opacity:0}100%{transform:translateX(0);opacity:1}}
@keyframes adPulse{0%,100%{box-shadow:0 0 0 0 rgba(255,97,127,0)}50%{box-shadow:0 0 0 6px rgba(255,97,127,.45)}}
`;

const FONT = "'Hachi Maru Pop', 'Baloo 2', 'Arial Black', 'Segoe UI', sans-serif";

const outline = (px: number) => ({
  WebkitTextStroke: `${px}px #1b1024`,
  paintOrder: "stroke fill" as const,
  textShadow: "0 5px 14px rgba(0,0,0,.55)",
});

// ── Streamlabs-style event alert ─────────────────────────────────────────────
// Big animated icon on top, then "NAME just did a thing!" with the name in the accent colour,
// then the viewer's message. No box: it pops onto the stream and pops off again.
const EventAlert = ({ alert, onDone }: { alert: AlertItem; onDone: (id: string) => void }) => {
  const [leaving, setLeaving] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const style = KIND_STYLES[alert.kind] ?? KIND_STYLES.test;
  const large = alert.size === "large";

  // Sound plays the moment the alert actually appears (queued alerts wait their turn).
  useEffect(() => {
    playAlertSound(alert.kind, large);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alert.id]);

  useEffect(() => {
    const ms = alert.durationMs && alert.durationMs > 0 ? alert.durationMs : 8000;
    timers.current.push(
      setTimeout(() => setLeaving(true), ms),
      setTimeout(() => onDone(alert.id), ms + 450)
    );
    return () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alert.id]);

  const name = alert.name ?? alert.subtitle ?? "";
  const action = alert.action ?? (alert.name ? "" : alert.title);
  const k = large ? 1.4 : 1;
  const stroke = 7 * (large ? 1.2 : 1);

  return (
    <div
      style={{
        fontFamily: FONT,
        textAlign: "center",
        maxWidth: "92%",
        ["--a" as any]: style.color,
        animation: leaving ? "slOut 450ms ease-in forwards" : "slPop 650ms cubic-bezier(.34,1.4,.64,1) both",
      }}
    >
      {/* icon */}
      <div style={{ position: "relative", height: 104 * k, display: "flex", justifyContent: "center", alignItems: "center" }}>
        {large &&
          [0, 1, 2].map((i) => (
            <span
              key={i}
              style={{
                position: "absolute",
                width: 90 * k,
                height: 90 * k,
                borderRadius: "50%",
                border: `4px solid ${style.color}`,
                animation: `slRing 2.2s ease-out ${i * 0.7}s infinite`,
              }}
            />
          ))}
        <div style={{ animation: "slBounce 1.3s ease-in-out infinite, slGlow 1.6s ease-in-out infinite" }}>
          {alert.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={alert.imageUrl}
              alt=""
              style={{ height: 88 * k, width: "auto", objectFit: "contain" }}
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
          ) : (
            <span style={{ fontSize: 76 * k, lineHeight: 1 }}>{style.icon}</span>
          )}
        </div>
      </div>

      {/* NAME just did a thing! */}
      <div
        style={{
          fontSize: 34 * k,
          fontWeight: 900,
          lineHeight: 1.12,
          color: "#fff",
          ...outline(stroke),
          wordBreak: "break-word",
        }}
      >
        {name && <span style={{ color: style.color }}>{name}</span>}
        {name && action ? " " : ""}
        {action}
      </div>

      {/* accent underline (shimmers on big alerts) */}
      <div
        style={{
          margin: `${8 * k}px auto 0`,
          height: 5 * k,
          width: `${60 * k}%`,
          maxWidth: 420,
          borderRadius: 99,
          background: large
            ? `linear-gradient(90deg, transparent, ${style.color}, #fff, ${style.color}, transparent)`
            : style.color,
          backgroundSize: "200% 100%",
          animation: large ? "slShine 2.2s linear infinite" : undefined,
          boxShadow: `0 0 14px ${style.color}`,
        }}
      />

      {/* viewer message */}
      {alert.message && (
        <div
          style={{
            display: "inline-block",
            marginTop: 12 * k,
            padding: `${8 * k}px ${18 * k}px`,
            maxWidth: "100%",
            borderRadius: 18,
            background: "rgba(20,12,30,.72)",
            border: `2px solid ${style.color}`,
            color: "#fff",
            fontSize: 20 * k,
            fontWeight: 700,
            lineHeight: 1.25,
            wordBreak: "break-word",
          }}
        >
          {alert.message}
        </div>
      )}
    </div>
  );
};

// ── Ad break card (corner) ───────────────────────────────────────────────────
// Driven by useAdBreak: data.phase = "upcoming" | "running", data.progress = 0..1 filled.
const AdBreakCard = ({ alert }: { alert: AlertItem }) => {
  const phase = (alert.data?.phase as string) ?? "upcoming";
  const progress = Math.min(1, Math.max(0, Number(alert.data?.progress ?? 0)));
  const remaining = Number(alert.data?.remainingSec ?? 99);
  const running = phase === "running";
  const urgent = !running && remaining <= 10;
  return (
    <div
      style={{
        fontFamily: FONT,
        width: 250,
        marginBottom: 8,
        borderRadius: 16,
        overflow: "hidden",
        background: "rgba(24,14,36,.9)",
        border: `2px solid ${running ? "#ff617f" : "#9146FF"}`,
        color: "#fff",
        animation: `adIn 450ms cubic-bezier(.34,1.3,.64,1) both${urgent ? ", adPulse 1s ease-in-out infinite" : ""}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px 8px" }}>
        <span style={{ fontSize: 28, lineHeight: 1 }}>{running ? "🍵" : "📺"}</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 11, letterSpacing: 1.4, fontWeight: 900, color: running ? "#ff9fb2" : "#c9a7ff" }}>
            {alert.title}
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, lineHeight: 1.05, fontVariantNumeric: "tabular-nums" }}>
            {alert.subtitle}
          </div>
        </div>
      </div>
      <div style={{ height: 6, background: "rgba(255,255,255,.12)" }}>
        <div
          style={{
            height: "100%",
            width: `${progress * 100}%`,
            background: running ? "linear-gradient(90deg,#ff617f,#ffa0b3)" : "linear-gradient(90deg,#9146FF,#c9a7ff)",
            transition: "width 1s linear",
          }}
        />
      </div>
      {alert.message && (
        <div style={{ padding: "6px 14px 8px", fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,.75)" }}>
          {alert.message}
        </div>
      )}
    </div>
  );
};

// Poll/prediction card — live option bars, stacked in the top-right corner under the ad card.
const PollPredictionCard = ({ state }: { state: ActivePollPrediction }) => {
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const rows =
    state.kind === "poll"
      ? state.options.map((o) => ({ title: o.title, count: o.votes }))
      : state.outcomes.map((o) => ({ title: o.title, count: o.users }));
  const total = Math.max(1, rows.reduce((s, r) => s + r.count, 0));

  const statusLabel =
    state.status === "active"
      ? state.kind === "poll"
        ? "Voting…"
        : "Predicting…"
      : state.status === "locked"
      ? "Locked"
      : "Final results";

  return (
    <div
      className="pointer-events-auto rounded-12 shadow-2xl px-16 py-12 mb-8 w-[300px]"
      style={{
        background: "rgba(255,255,255,0.97)",
        borderLeft: `6px solid #856292`,
        transform: entered ? "translateX(0)" : "translateX(120%)",
        opacity: entered ? 1 : 0,
        transition: "transform 300ms cubic-bezier(0.34,1.56,0.64,1), opacity 250ms ease",
      }}
    >
      <div className="flex items-center gap-6 mb-6">
        <span>{state.kind === "poll" ? "📊" : "🔮"}</span>
        <span className="font-bold text-sm text-text-primary truncate flex-1">{state.title}</span>
      </div>
      <div className="text-xs text-text-primary/60 mb-8">{statusLabel}</div>
      <div className="space-y-6">
        {rows.map((r, i) => {
          const pct = Math.round((r.count / total) * 100);
          return (
            <div key={i}>
              <div className="flex justify-between text-xs text-text-primary/80 mb-2">
                <span className="truncate">{r.title}</span>
                <span className="flex-shrink-0 ml-8">{pct}%</span>
              </div>
              <div className="h-6 bg-surface3 rounded-4 overflow-hidden">
                <div className="h-full bg-[#856292] transition-all duration-500" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// Mount once near the root (index.tsx). Subscribes to the alertQueue singleton:
//  • event alerts (follow / sub / bits / raid …) appear one at a time, centred near the top
//  • the ad break card and polls live in the top-right corner
export const AlertOverlay = () => {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [poll, setPoll] = useState<ActivePollPrediction | null>(null);

  useEffect(() => alertQueue.subscribe(setAlerts), []);
  useEffect(() => pollPredictionStore.subscribe(setPoll), []);

  const current = alerts.find(isEventAlert);
  const ads = alerts.filter((a) => a.kind === "ad_countdown");

  return (
    <>
      <style>{CSS}</style>

      {/* centred, one at a time (below the raid / welcome captions) */}
      {current && (
        <div
          className="absolute left-0 right-0 z-[60] flex flex-col items-center pointer-events-none"
          style={{ top: 92 }}
        >
          <EventAlert key={current.id} alert={current} onDone={(id) => alertQueue.remove(id)} />
        </div>
      )}

      {/* corner: ad break + poll */}
      {(ads.length > 0 || poll) && (
        <div
          className="absolute top-16 right-16 z-[60] flex flex-col items-end pointer-events-none"
          style={{ maxHeight: "calc(100% - 32px)" }}
        >
          {ads.map((a) => (
            <AdBreakCard key={a.id} alert={a} />
          ))}
          {poll && <PollPredictionCard state={poll} />}
        </div>
      )}
    </>
  );
};
