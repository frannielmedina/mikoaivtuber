import React, { useEffect, useState } from "react";
import { topCaptionStore, TopCaption } from "@/features/alerts/topCaptionStore";
import { CaptionStyle, DEFAULT_CAPTION_STYLE, captionFontStyle } from "./captionSettings";

// Big banner captions across the top of the stage, e.g. "WELCOME RAIDERS~!" and
// "CHECK OUT NAME~!". They are shown / hidden through topCaptionStore.
const CSS = `
@keyframes topCapIn{0%{transform:translateY(-40px) scale(.7);opacity:0}60%{transform:translateY(4px) scale(1.06);opacity:1}100%{transform:translateY(0) scale(1);opacity:1}}
@keyframes topCapWave{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
`;

export const TopCaptionOverlay = ({ captionStyle = DEFAULT_CAPTION_STYLE }: { captionStyle?: CaptionStyle }) => {
  const [items, setItems] = useState<TopCaption[]>([]);
  useEffect(() => topCaptionStore.subscribe(setItems), []);
  if (items.length === 0) return null;

  return (
    <div
      className="absolute left-0 right-0 top-8 z-[60] flex flex-col items-center gap-4 pointer-events-none select-none"
      style={{ padding: "0 16px" }}
    >
      <style>{CSS}</style>
      {items.map((c) => (
        <div
          key={c.id}
          style={{
            ...captionFontStyle(captionStyle),
            fontWeight: 900,
            maxWidth: "96%",
            textAlign: "center",
            textTransform: "uppercase",
            letterSpacing: 1.5,
            fontSize: 42,
            lineHeight: 1.1,
            color: "#fff",
            WebkitTextStroke: "8px #7a3d8f",
            paintOrder: "stroke fill",
            textShadow: "0 5px 0 rgba(60,20,80,.55), 0 8px 18px rgba(0,0,0,.45)",
            animation: "topCapIn 520ms cubic-bezier(.34,1.4,.64,1) both, topCapWave 2.4s ease-in-out 600ms infinite",
            wordBreak: "break-word",
          }}
        >
          {c.text}
        </div>
      ))}
    </div>
  );
};
