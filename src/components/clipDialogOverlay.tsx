import { useEffect, useState } from "react";
import { clipDialogStore, ClipDialog } from "@/features/projector/clipDialogStore";
import { Video } from "@/components/projectorOverlay";
import { CornerPosition } from "@/features/screenShare/screenShare";

/** Clip pop-up with "CHECK OUT NAME" on top, placed away from the character box. */
export const ClipDialogOverlay = ({ characterSide }: { characterSide: CornerPosition }) => {
  const [dialog, setDialog] = useState<ClipDialog>(clipDialogStore.state);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => clipDialogStore.subscribe(() => {
    setDialog(clipDialogStore.state);
    if (!clipDialogStore.state) setFailed(null);
  }), []);
  if (!dialog) return null;

  const { clip, label } = dialog;
  const media = failed === clip.id && clip.fallback ? clip.fallback : clip.media;
  const side =
    characterSide === "right" ? { left: "4%" }
    : characterSide === "left" ? { right: "4%" }
    : { left: "20%" };

  return (
    <div
      className="absolute z-40 pointer-events-none"
      style={{
        ...side, top: "50%", transform: "translateY(-50%)", width: "60%",
        borderRadius: 18, overflow: "hidden", border: "4px solid #856292",
        background: "#000", boxShadow: "0 16px 48px rgba(0,0,0,0.55)",
      }}
    >
      <div style={{ background: "#856292", color: "#fff", textAlign: "center", textTransform: "uppercase", fontWeight: 900, fontSize: 28, padding: "8px 12px" }}>
        {label}
      </div>
      <div style={{ aspectRatio: "16 / 9" }}>
        {media.kind === "iframe" ? (
          <iframe src={media.src} title={label} allow="autoplay *; encrypted-media *" style={{ width: "100%", height: "100%", border: 0 }} />
        ) : (
          <Video
            key={media.src}
            media={media}
            muted={false}
            loop={false}
            onEnded={() => clipDialogStore.close()}
            onError={() => (clip.fallback ? setFailed(clip.id) : clipDialogStore.close())}
          />
        )}
      </div>
    </div>
  );
};
