import { useContext, useEffect, useRef, useState } from "react";
import { buildUrl } from "@/utils/buildUrl";
import { ViewerContext } from "@/features/vrmViewer/viewerContext";
import { DOORS_MS } from "@/features/transition/cafeTransition";
import { CafeDoors } from "@/components/cafeDoors";

type Props = {
  /** Called when the creator splash is gone: the app can start loading the model now. */
  onStartLoading: () => void;
  /** Called when the doors have opened and the overlay can be removed. */
  onComplete: () => void;
};

// Loading sequence:
//  1. splash_creator.png
//  2. fades out to black
//  3. Café Mochi doors + "Welcome to... Café Mochi!" and the 3D cafe fades in (seen through the glass)
//  4. while the program loads the bar fills; when it is ready the doors open and Miko walks in from
//     the main entrance and greets with the "wave" .vrma (see CafeDirector.playEntrance)

// How long the creator splash stays on screen
const CREATOR_DURATION_MS = 5000;
// Creator splash → black
const FADE_TO_BLACK_MS = 900;
// The doors stay shut at least this long after they appear, so the welcome sign can be read
const MIN_DOORS_MS = 3800;
// Give up waiting for the model after this long and open the doors anyway
const LOAD_TIMEOUT_MS = 30000;

export const LoadingScreen = ({ onStartLoading, onComplete }: Props) => {
  const { viewer } = useContext(ViewerContext);
  const [showCreator, setShowCreator] = useState(true);
  const [doors, setDoors] = useState<{ visible: boolean; open: boolean; shade: number; message: string | null }>({
    visible: false,
    open: false,
    shade: 1, // starts black: the 3D cafe is faded in later
    message: null,
  });
  const [progress, setProgress] = useState(0);

  // Keep the latest callbacks without restarting the sequence on every parent render
  const startRef = useRef(onStartLoading);
  const doneRef = useRef(onComplete);
  useEffect(() => {
    startRef.current = onStartLoading;
    doneRef.current = onComplete;
  }, [onStartLoading, onComplete]);

  const creatorSrc = buildUrl("/splash_creator.png");

  useEffect(() => {
    let cancelled = false;
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

    (async () => {
      // Miko stays out of the cafe until the doors open.
      viewer.cafe.setAway(true);

      // 1. creator splash
      await wait(CREATOR_DURATION_MS);
      if (cancelled) return;

      // 2. → black, and start loading the model
      setShowCreator(false);
      const startedAt = performance.now();
      startRef.current();
      await wait(FADE_TO_BLACK_MS + 200);
      if (cancelled) return;

      // 3. doors + welcome sign, then the 3D cafe fades in behind the glass
      setDoors((d) => ({ ...d, visible: true, message: "Welcome to...\nCafé Mochi!" }));
      await wait(800);
      if (cancelled) return;
      setDoors((d) => ({ ...d, shade: 0 }));
      const doorsAt = performance.now();

      // 4. wait for the program: model loaded + cafe running (cafe check is skipped for other backgrounds)
      let p = 0;
      while (!cancelled) {
        const t = performance.now();
        const loaded = viewer.lastVrmLoadedAt > startedAt;
        const cafeOk = viewer.cafe.active || t - doorsAt > 6000;
        if ((loaded && cafeOk && t - doorsAt >= MIN_DOORS_MS) || t - startedAt > LOAD_TIMEOUT_MS) break;
        const target = loaded ? 100 : viewer.cafe.active ? 70 : 35;
        p += (target - p) * 0.1;
        setProgress(Math.min(99, Math.round(p)));
        await wait(100);
      }
      if (cancelled) return;
      setProgress(100);
      await wait(350);
      if (cancelled) return;

      // 5. the doors open, Miko comes in and greets
      setDoors((d) => ({ ...d, open: true, message: null }));
      void viewer.cafe.playEntrance({ greet: true });
      await wait(DOORS_MS + 300);
      if (cancelled) return;
      doneRef.current();
    })();

    return () => {
      cancelled = true;
    };
  }, [viewer]);

  return (
    <div className="fixed inset-0 z-[9999] overflow-hidden" style={{ pointerEvents: "auto" }}>
      <CafeDoors
        visible={doors.visible}
        open={doors.open}
        shade={doors.shade}
        shadeMs={1600}
        message={doors.message}
        progress={doors.message ? progress : null}
      />
      {/* Creator splash: fades out to the black layer underneath */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={creatorSrc}
        alt=""
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          opacity: showCreator ? 1 : 0,
          transition: `opacity ${FADE_TO_BLACK_MS}ms ease-in-out`,
          pointerEvents: "none",
        }}
      />
    </div>
  );
};
