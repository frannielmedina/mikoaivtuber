import { useEffect, useRef, useState } from "react";
import { buildUrl } from "@/utils/buildUrl";

type Props = {
  onComplete: () => void;
};

type Phase = "creator" | "loading" | "fading";

// How long the creator splash stays on screen before switching to Miko's splash
const CREATOR_DURATION_MS = 5000;
// Duration of the crossfade between the two splash images
const CROSSFADE_MS = 700;
// Duration of the final fade-out
const FADE_OUT_MS = 600;

export const LoadingScreen = ({ onComplete }: Props) => {
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<Phase>("creator");

  // Keep the latest onComplete without restarting the timers on every parent render
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const creatorSrc = buildUrl("/splash_creator.png");
  const mikoSrc = buildUrl("/splash_miko.png");

  // Preload the Miko splash so the switch is instant
  useEffect(() => {
    const img = new Image();
    img.src = mikoSrc;
  }, [mikoSrc]);

  // Phase 1: creator splash for 5 seconds, then switch to Miko splash + loading bar
  useEffect(() => {
    const t = setTimeout(() => setPhase("loading"), CREATOR_DURATION_MS);
    return () => clearTimeout(t);
  }, []);

  // Phase 2: animate the loading bar, then fade out and finish
  useEffect(() => {
    if (phase !== "loading") return;

    const stages = [
      { target: 30, delay: 200 },
      { target: 60, delay: 600 },
      { target: 85, delay: 400 },
      { target: 100, delay: 500 },
    ];

    const timers: ReturnType<typeof setTimeout>[] = [];
    let current = 0;
    let elapsed = 0;

    stages.forEach(({ target, delay }) => {
      elapsed += delay;
      timers.push(
        setTimeout(() => {
          const start = current;
          const duration = 300;
          const startTime = performance.now();
          const animate = (now: number) => {
            const pct = Math.min((now - startTime) / duration, 1);
            setProgress(Math.round(start + (target - start) * pct));
            if (pct < 1) requestAnimationFrame(animate);
            else current = target;
          };
          requestAnimationFrame(animate);
        }, elapsed)
      );
    });

    timers.push(
      setTimeout(() => {
        setPhase("fading");
        timers.push(setTimeout(() => onCompleteRef.current(), FADE_OUT_MS));
      }, elapsed + 400)
    );

    return () => timers.forEach(clearTimeout);
  }, [phase]);

  const showMiko = phase !== "creator";

  const imageStyle = (visible: boolean): React.CSSProperties => ({
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    objectFit: "cover",
    opacity: visible ? 1 : 0,
    transition: `opacity ${CROSSFADE_MS}ms ease-in-out`,
  });

  return (
    <div
      className="fixed inset-0 z-[9999] overflow-hidden"
      style={{
        background: "#000",
        opacity: phase === "fading" ? 0 : 1,
        pointerEvents: phase === "fading" ? "none" : "auto",
        transition: `opacity ${FADE_OUT_MS}ms ease-in-out`,
      }}
    >
      {/* Splash images (crossfade) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={creatorSrc} alt="" style={imageStyle(!showMiko)} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={mikoSrc} alt="" style={imageStyle(showMiko)} />

      {/* Loading bar (only on Miko splash) */}
      <div
        className="absolute left-1/2 bottom-12 w-64 max-w-[80%] -translate-x-1/2"
        style={{
          opacity: showMiko ? 1 : 0,
          transition: `opacity ${CROSSFADE_MS}ms ease-in-out`,
        }}
      >
        <div
          className="w-full rounded-full overflow-hidden"
          style={{ height: 4, background: "rgba(255,255,255,0.25)" }}
        >
          <div
            className="h-full rounded-full transition-all duration-200"
            style={{
              width: `${progress}%`,
              background: "linear-gradient(90deg, #856292, #FF617F)",
              boxShadow: "0 0 8px rgba(255, 97, 127, 0.6)",
            }}
          />
        </div>
        <div
          className="mt-2 text-right text-xs font-bold"
          style={{ color: "rgba(255,255,255,0.8)", textShadow: "0 1px 4px rgba(0,0,0,0.7)" }}
        >
          {progress}%
        </div>
      </div>
    </div>
  );
};
