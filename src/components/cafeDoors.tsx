import { CSSProperties } from "react";
import { DOORS_MS, useCafeTransition } from "@/features/transition/cafeTransition";

// ─────────────────────────────────────────────────────────────────────────────
// Café Mochi front doors, drawn with plain CSS (no image files): two pastel wooden
// doors with glass panes, brass handles and a hanging sign. The panes are see-through,
// so whatever is behind the doors (the 3D cafe) shows through the glass.
// ─────────────────────────────────────────────────────────────────────────────

type Props = {
  /** Doors are drawn (fade in/out). */
  visible: boolean;
  /** Doors swung open. */
  open: boolean;
  /** Black layer under the doors: 0..1. */
  shade: number;
  shadeMs?: number;
  /** Sign text. Use "\n" for a second line. */
  message?: string | null;
  /** Optional loading bar (0..100) under the sign. */
  progress?: number | null;
};

const FONT = '"Hachi Maru Pop", "M PLUS Rounded 1c", "Comic Sans MS", cursive, sans-serif';

const WOOD = "linear-gradient(90deg, #f7d3c3 0%, #f1b9a3 55%, #e9a58e 100%)";
const WOOD_R = "linear-gradient(270deg, #f7d3c3 0%, #f1b9a3 55%, #e9a58e 100%)";

function Door({ side, open }: { side: "left" | "right"; open: boolean }) {
  const left = side === "left";
  const style: CSSProperties = {
    position: "absolute",
    top: 0,
    bottom: 0,
    [left ? "left" : "right"]: 0,
    width: "50%",
    transformOrigin: left ? "left center" : "right center",
    transform: `rotateY(${open ? (left ? -108 : 108) : 0}deg)`,
    transition: `transform ${DOORS_MS}ms cubic-bezier(0.6, 0, 0.2, 1) ${left ? 0 : 90}ms`,
    background: left ? WOOD : WOOD_R,
    boxShadow: open ? "none" : "inset 0 0 60px rgba(120, 60, 50, 0.35)",
    borderRight: left ? "6px solid #c98672" : undefined,
    borderLeft: left ? undefined : "6px solid #c98672",
    backfaceVisibility: "hidden",
  };
  const pane: CSSProperties = {
    position: "absolute",
    left: "12%",
    right: "12%",
    top: "9%",
    height: "52%",
    borderRadius: "999px 999px 14px 14px",
    border: "10px solid #c98672",
    background: "linear-gradient(160deg, rgba(255,246,238,0.30), rgba(255,226,216,0.14))",
    backdropFilter: "blur(1.5px)",
    boxShadow: "inset 0 0 28px rgba(255,255,255,0.25)",
    overflow: "hidden",
  };
  const bar = (css: CSSProperties): CSSProperties => ({ position: "absolute", background: "#c98672", ...css });
  return (
    <div style={style}>
      <div style={pane}>
        <div style={bar({ left: "50%", top: 0, bottom: 0, width: 6, marginLeft: -3 })} />
        <div style={bar({ top: "42%", left: 0, right: 0, height: 6 })} />
      </div>
      {/* lower panel */}
      <div
        style={{
          position: "absolute",
          left: "12%",
          right: "12%",
          top: "67%",
          bottom: "8%",
          borderRadius: 14,
          border: "6px solid #d89983",
          background: "rgba(255, 235, 225, 0.35)",
          boxShadow: "inset 0 4px 14px rgba(150, 80, 65, 0.25)",
        }}
      />
      {/* brass handle */}
      <div
        style={{
          position: "absolute",
          top: "52%",
          [left ? "right" : "left"]: "5%",
          width: 14,
          height: "11%",
          borderRadius: 8,
          background: "linear-gradient(90deg, #f6dd8f, #d7a93a)",
          boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
        }}
      />
    </div>
  );
}

export function CafeDoors({ visible, open, shade, shadeMs = 1000, message, progress }: Props) {
  const lines = (message ?? "").split("\n");
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ pointerEvents: "none" }}>
      {/* black layer: lights off / dark */}
      <div
        className="absolute inset-0"
        style={{ background: "#000", opacity: shade, transition: `opacity ${shadeMs}ms ease-in-out` }}
      />

      {/* doors */}
      <div
        className="absolute inset-0"
        style={{
          perspective: 1600,
          opacity: visible ? 1 : 0,
          transition: "opacity 600ms ease-in-out",
        }}
      >
        <Door side="left" open={open} />
        <Door side="right" open={open} />
      </div>

      {/* sign */}
      <div
        className="absolute left-1/2 flex flex-col items-center"
        style={{
          top: "14%",
          transform: "translateX(-50%)",
          opacity: visible && message ? 1 : 0,
          transition: "opacity 700ms ease-in-out",
          fontFamily: FONT,
          textAlign: "center",
        }}
      >
        <div
          style={{
            padding: "14px 36px 16px",
            borderRadius: 22,
            background: "rgba(255, 244, 236, 0.94)",
            border: "5px solid #c98672",
            boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
            color: "#8a4b44",
            fontSize: "clamp(22px, 4vw, 46px)",
            lineHeight: 1.25,
            whiteSpace: "pre-line",
          }}
        >
          {lines.map((l, i) => (
            <div key={i} style={{ color: i === 0 ? "#8a4b44" : "#e0607e" }}>
              {l}
            </div>
          ))}
        </div>
        {progress != null && (
          <div className="mt-4 w-64 max-w-[70vw]">
            <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.45)", overflow: "hidden" }}>
              <div
                style={{
                  height: "100%",
                  width: `${progress}%`,
                  borderRadius: 999,
                  background: "linear-gradient(90deg, #856292, #FF617F)",
                  transition: "width 200ms ease-out",
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** The scripted overlay used by the !reset sequence (always mounted, invisible while idle). */
export function CafeTransitionOverlay() {
  const t = useCafeTransition();
  return (
    <div
      className="fixed inset-0 z-[9990]"
      style={{ pointerEvents: t.busy ? "auto" : "none" }}
      aria-hidden={!t.busy}
    >
      <CafeDoors visible={t.visible} open={t.open} shade={t.shade} shadeMs={t.shadeMs} message={t.message} />
    </div>
  );
}

