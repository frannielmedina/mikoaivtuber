import { useEffect, useRef } from "react";
import { toVdoViewerUrl } from "@/features/streamCommands/streamCommands";

type Props = {
  stream: MediaStream | null;
  vdoninjaUrl?: string;
  mode: "chrome" | "vdoninja";
  active: boolean;
  /** Play the shared surface's audio (so tab-capture / the stream hears it). */
  playAudio?: boolean;
};

// ── VDO.Ninja viewer URL ──────────────────────────────────────────────────
// Only cleanoutput (hides VDO.Ninja's UI) and noaudio are added. Quality and fps
// are left to VDO.Ninja and whatever the push link asks for.
function buildViewerUrl(input: string, audio: boolean): string {
  const viewer = toVdoViewerUrl(input) || input;
  try {
    const url = new URL(viewer);
    if (!url.searchParams.has("cleanoutput")) url.searchParams.set("cleanoutput", "1");
    if (!audio && !url.searchParams.has("noaudio")) url.searchParams.set("noaudio", "1");
    return url.toString();
  } catch {
    return viewer;
  }
}

// ── Component ──────────────────────────────────────────────────────────────
export const ScreenShareBackground = ({ stream, vdoninjaUrl, mode, active, playAudio = false }: Props) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  // derived during render, so a previous room is never shown when switching codes
  const viewerUrl = mode === "vdoninja" && vdoninjaUrl ? buildViewerUrl(vdoninjaUrl, playAudio) : "";

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  if (!active) return null;

  // ── VDO.Ninja mode ────────────────────────────────────────────────────────
  if (viewerUrl) {
    return (
      <div className="absolute top-0 left-0 w-full h-full -z-20 bg-black">
        <iframe
          src={viewerUrl}
          className="block w-full h-full border-0"
          allow="autoplay;encrypted-media;fullscreen"
          allowFullScreen
          title="VDO.Ninja Screen Share"
        />
      </div>
    );
  }

  // ── Chrome screen share mode ───────────────────────────────────────────────
  if (mode === "chrome" && stream) {
    return (
      <div className="absolute top-0 left-0 w-full h-full -z-20 bg-black">
        <video
          ref={videoRef}
          autoPlay
          muted={!playAudio}
          playsInline
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return null;
};
