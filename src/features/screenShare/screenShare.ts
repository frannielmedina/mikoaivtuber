export type ScreenShareMode = "chrome" | "vdoninja";

// Which bottom corner the character's "facecam" box snaps to while screen
// share / gaming mode is active.
export type CornerPosition = "left" | "center" | "right";

export type ScreenShareConfig = {
  mode: ScreenShareMode;
  vdoninjaRoomId?: string;
  active: boolean;
  cornerPosition: CornerPosition;
  // When true, the corner/facecam camera auto-fits the character's whole
  // body (measured from the actual loaded model, so it works regardless of
  // hair, ears, or accessories) instead of a fixed close-in shot that could
  // crop the top of the head.
  fullBodyView: boolean;
  // ── Character box layout (while sharing) ──────────────────────────────────
  boxWidth: number;      // px, width of the character box
  boxHeightPct: number;  // % of the stage height
  offsetX: number;       // px gap from the left/right edge (ignored when centered)
  offsetY: number;       // px gap from the bottom edge
  zoom: number;          // 1 = auto-fit, >1 = closer, <1 = further
  shiftY: number;        // camera height nudge in metres (+ shows more above the head)
  /** Also capture + play the shared surface's audio (so game sound ends up in the stream). */
  shareAudio: boolean;
  /** Saved layouts older than this get the current default framing once. */
  layoutVersion: number;
};

export const DEFAULT_SCREEN_SHARE_CONFIG: ScreenShareConfig = {
  mode: "chrome",
  vdoninjaRoomId: "",
  active: false,
  cornerPosition: "right",
  fullBodyView: false, // close-up (waist-up) shot in the corner box
  boxWidth: 576, // px on a 1920-wide stage = 30% of the width at any size
  boxHeightPct: 95,
  offsetX: 16,
  offsetY: 0,
  zoom: 1,
  shiftY: 0,
  shareAudio: false,
  layoutVersion: 4,
};

/** Merge saved settings with the defaults. A share is never auto-resumed. */
export function restoreScreenShareConfig(saved: Partial<ScreenShareConfig>): ScreenShareConfig {
  const d = DEFAULT_SCREEN_SHARE_CONFIG;
  const upgrade =
    saved.layoutVersion === d.layoutVersion
      ? {}
      : saved.layoutVersion === 2 || saved.layoutVersion === 3
      ? // v4: the corner box now defaults to a close-up shot (box size is kept)
        { fullBodyView: d.fullBodyView, zoom: d.zoom, shiftY: d.shiftY, layoutVersion: d.layoutVersion }
      : {
          fullBodyView: d.fullBodyView,
          boxWidth: d.boxWidth,
          boxHeightPct: d.boxHeightPct,
          zoom: d.zoom,
          shiftY: d.shiftY,
          layoutVersion: d.layoutVersion,
        };
  return { ...d, ...saved, ...upgrade, active: false };
}

let _screenStream: MediaStream | null = null;
let _videoElement: HTMLVideoElement | null = null;

// `devices` lets the streamer's pop-out control window start the picker from
// ITS OWN click (browsers require a click in the window that asks for capture).
export async function startScreenShare(
  shareAudio = false,
  devices: MediaDevices = navigator.mediaDevices
): Promise<MediaStream> {
  const stream = await (devices as any).getDisplayMedia({
    video: true, // no forced frame rate or resolution
    audio: shareAudio,
  });
  _screenStream = stream;
  return stream;
}

export function stopScreenShare() {
  if (_screenStream) {
    _screenStream.getTracks().forEach((t) => t.stop());
    _screenStream = null;
  }
  if (_videoElement) {
    _videoElement.srcObject = null;
    _videoElement = null;
  }
}

export function getScreenStream() {
  return _screenStream;
}

export function buildVdoNinjaUrl(roomId: string): string {
  const room = encodeURIComponent(roomId);
  return `https://vdo.ninja/?view=${room}&cleanoutput&transparent`;
}
