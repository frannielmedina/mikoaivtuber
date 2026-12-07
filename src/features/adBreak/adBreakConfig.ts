export type AdBreakConfig = {
  // Whether ad-break countdowns do anything at all (visual + AI lines).
  enabled: boolean;
  // How many seconds BEFORE the ad starts the countdown card appears in the corner.
  durationSeconds: number;
  // Follow the ad schedule configured in the Twitch dashboard (Ads Manager): the countdown runs
  // to the real "next ad" time and the "ads running" card lasts as long as the break you set there.
  useTwitchSchedule: boolean;
  // Length of the "ads running" card when no schedule is available (manual !ad / test).
  fallbackBreakSeconds: number;
};

export const DEFAULT_AD_BREAK_CONFIG: AdBreakConfig = {
  enabled: true,
  durationSeconds: 90,
  useTwitchSchedule: true,
  fallbackBreakSeconds: 60,
};
