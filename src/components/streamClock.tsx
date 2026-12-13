import { useEffect, useState } from "react";

/** Time and date in the bottom-left corner of the stage. */
export const StreamClock = ({ timeZone }: { timeZone: string }) => {
  // null until mounted, so the server render and the browser never disagree
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!now) return null;

  return (
    <div
      className="absolute z-30 pointer-events-none select-none"
      style={{
        left: 16, bottom: 16, padding: "6px 14px", borderRadius: 12, lineHeight: 1.15,
        background: "rgba(40,24,56,0.65)", color: "#fff",
      }}
    >
      <div style={{ fontSize: 22, fontWeight: 800 }}>
        {now.toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" })}
      </div>
      <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85 }}>
        {now.toLocaleDateString("en-US", { timeZone, weekday: "short", month: "short", day: "numeric", year: "numeric" })}
      </div>
    </div>
  );
};
