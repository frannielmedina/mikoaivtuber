import { CSSProperties, ReactNode, useEffect, useRef, useState } from "react";
import { Clip, projectorStore } from "@/features/projector/projectorStore";
import { MediaSrc } from "@/features/projector/mediaSource";
import { quadToMatrix3d } from "@/features/projector/homography";

// The video / stream / clip shown on the cafe's projector screen.
//
// The 3D scene only draws a blank screen; the real content is a DOM element (so it can be a
// Twitch / YouTube / VDO.Ninja embed, which can't be a WebGL texture) that is pinned onto the
// screen every frame with a CSS perspective transform computed from the screen's 4 corners
// as seen by the 3D camera. Nothing is shown unless the director reports the screen as
// visible, so it disappears with the cafe (gaming mode, other backgrounds).

const FADE_MS = 600;
const BASE_W = 1280;
const BASE_H = 720;

export const Video = ({ media, muted, loop, paused, onEnded, onError }: { media: MediaSrc; muted: boolean; loop: boolean; paused?: boolean; onEnded?: () => void; onError?: () => void }) => {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    let hls: { destroy: () => void } | null = null;
    let cancelled = false;
    const start = () => v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });

    if (media.kind === "hls" && !v.canPlayType("application/vnd.apple.mpegurl")) {
      import("hls.js").then(({ default: Hls }) => {
        if (cancelled) return;
        if (Hls.isSupported()) {
          const h = new Hls();
          h.loadSource(media.src);
          h.attachMedia(v);
          hls = h;
          start();
        }
      });
    } else {
      v.src = media.src;
      start();
    }
    return () => {
      cancelled = true;
      hls?.destroy();
    };
  }, [media.src, media.kind]);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (paused) v.pause();
    else if (v.paused && v.src) v.play().catch(() => {});
  }, [paused]);

  return (
    <video
      ref={ref}
      muted={muted}
      loop={loop}
      playsInline
      autoPlay
      onEnded={onEnded}
      onError={onError}
      style={{ width: "100%", height: "100%", objectFit: "contain", background: "#000" }}
    />
  );
};

export const ProjectorOverlay = ({ sourceAudio }: { sourceAudio: boolean }) => {
  const host = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const [, bump] = useState(0);

  useEffect(() => projectorStore.subscribe(() => bump((n) => n + 1)), []);

  // Pin the surface onto the 3D screen (no React re-render per frame).
  useEffect(
    () =>
      projectorStore.onQuad((q) => {
        const h = host.current;
        const s = surface.current;
        if (!h || !s) return;
        if (!q) {
          s.style.display = "none";
          return;
        }
        const W = h.clientWidth;
        const H = h.clientHeight;
        s.style.display = "block";
        s.style.transform = quadToMatrix3d(BASE_W, BASE_H, q.map((p) => ({ x: p.x * W, y: p.y * H })));
      }),
    []
  );

  const [failedClip, setFailedClip] = useState<string | null>(null);

  const st = projectorStore.state;
  const playing = st.phase === "playing" ? st.clip : null;

  // Keep the last clip mounted while it fades to black, then bring the video back.
  const [shown, setShown] = useState<Clip | null>(null);
  useEffect(() => {
    if (playing) {
      setShown(playing);
      return;
    }
    const id = setTimeout(() => setShown(null), FADE_MS);
    return () => clearTimeout(id);
  }, [playing]);

  const clip = playing ?? shown;
  const holdSource = !!clip || st.paused;

  // YouTube and <video> can pause and resume. Other embeds (Twitch, ...) can't,
  // so they are removed once faded out and reloaded afterwards.
  const source = st.source;
  const isYouTube = !!source && source.src.startsWith("https://www.youtube.com/embed/");
  const canPause = !!source && (source.kind !== "iframe" || isYouTube);
  const [unload, setUnload] = useState(false);
  useEffect(() => {
    if (!holdSource) {
      setUnload(false);
      return;
    }
    const id = setTimeout(() => setUnload(true), FADE_MS);
    return () => clearTimeout(id);
  }, [holdSource]);

  const sourceFrame = useRef<HTMLIFrameElement>(null);
  const controlYouTube = () => {
    if (!isYouTube) return;
    sourceFrame.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func: holdSource ? "pauseVideo" : "playVideo", args: [] }),
      "https://www.youtube.com"
    );
  };
  useEffect(controlYouTube, [holdSource, isYouTube]);

  // If a clip's direct video file can't be played, switch to the Twitch embed for that clip.
  const clipMedia = clip ? (clip.fallback && failedClip === clip.id ? clip.fallback : clip.media) : null;

  const layer = (visible: boolean, delayMs = 0) => ({
    position: "absolute" as const,
    inset: 0,
    opacity: visible ? 1 : 0,
    transition: `opacity ${FADE_MS}ms ease ${delayMs}ms`,
  });
  const frame = { width: "100%", height: "100%", border: 0 };
  const allow = "autoplay *; encrypted-media *; fullscreen; picture-in-picture";

  return (
    <div ref={host} style={{ position: "absolute", inset: 0, zIndex: 1, pointerEvents: "none", overflow: "hidden" }}>
      <div
        ref={surface}
        style={{ position: "absolute", left: 0, top: 0, width: BASE_W, height: BASE_H, transformOrigin: "0 0", display: "none", background: "#000", overflow: "hidden" }}
      >
        {source && (canPause || !unload) && (
          <div style={layer(!holdSource)}>
            {source.kind === "iframe" ? (
              <iframe ref={sourceFrame} key={source.src} src={source.src} onLoad={controlYouTube} allow={allow} allowFullScreen style={frame} />
            ) : (
              <Video key={source.src} media={source} muted={!sourceAudio} loop paused={holdSource} />
            )}
          </div>
        )}
        {clip && clipMedia && (
          // fades in after the video has faded out
          <ClipLayer key={clip.id} style={layer(!!playing, playing && source ? FADE_MS : 0)}>
            {clipMedia.kind === "iframe" ? (
              <iframe key={clipMedia.src} src={clipMedia.src} allow={allow} allowFullScreen style={frame} />
            ) : (
              <Video
                key={clipMedia.src}
                media={clipMedia}
                muted={false}
                loop={false}
                onEnded={() => projectorStore.finishClip()}
                onError={() => (clip.fallback ? setFailedClip(clip.id) : projectorStore.finishClip())}
              />
            )}
          </ClipLayer>
        )}
      </div>
    </div>
  );
};

// Starts transparent for one frame so the CSS fade-in actually runs.
const ClipLayer = ({ style, children }: { style: CSSProperties; children: ReactNode }) => {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return <div style={{ ...style, opacity: ready ? style.opacity : 0 }}>{children}</div>;
};
