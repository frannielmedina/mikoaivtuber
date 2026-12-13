import type { TimeOfDay } from "@/features/cafe/cafeConfig";

export const DEFAULT_TIME_ZONE = "America/Chicago"; // GMT-6 (GMT-5 during daylight saving)

export const TIME_ZONES = [
  "America/Chicago", "America/New_York", "America/Denver", "America/Los_Angeles",
  "America/Mexico_City", "America/Santo_Domingo", "Europe/Madrid", "Asia/Tokyo", "UTC",
];

/** 6:00 AM -> day, 1:00 PM -> sunset (afternoon light), 7:00 PM -> night. */
export function timeOfDayAt(date: Date, timeZone: string): TimeOfDay {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(date)
  );
  if (hour >= 6 && hour < 13) return "day";
  if (hour >= 13 && hour < 19) return "sunset";
  return "night";
}
